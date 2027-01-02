'use client'

// /house/afford — the buy-side companion to HouseMuch: given income, debts,
// cash and CPF, what is the most home the lending rules let you buy?
// Results update as you type. Prefills from the active profile when it has
// numbers. What you change is kept in its own slot, so it never touches the
// sale calculator's inputs or any figure another tool reads.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { C } from '@/lib/shared/theme'
import { SGD, parseMoney } from '@/lib/shared/money'
import { calcAffordability, lendingLimits, AFFORD_DEFAULTS, AFFORD_TDSR_LIMIT, TENURE_LIMITS, type PropertyKind, type LoanSource, type LtvReason } from '@/lib/house/afford'
import { loadMyNumbers, loadToolInputs } from '@/lib/shared/profile'
import { fillKnown } from '@/lib/shared/basics'
import { useKeepForm } from '@/components/shared/useKeepForm'
import FormNote from '@/components/shared/FormNote'
import { calcHdbGrants, type FlatPurchase, type FlatSize, type Proximity } from '@/lib/house/grants'
import { buildBaselineState, calcTDSR } from '@/lib/ledger/calc'
import { MoneyInput, PercentInput, NumberInput, SelectInput, Segmented, SectionDivider } from '@/components/shared/inputs'
import ShellHeader from '@/components/shared/ShellHeader'
import ToolHero from '@/components/shared/ToolHero'
import ToolDisclaimer from '@/components/shared/ToolDisclaimer'
import RatesChecked from '@/components/shared/RatesChecked'
import MoreDetail from '@/components/shared/MoreDetail'
import { differs } from '@/lib/shared/moreDetail'
import SaveResultImage from '@/components/shared/SaveResultImage'

const num = parseMoney
const pct = (v: string, d: number) => { const n = Number(v); return v.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : d }
/** A typed override, or undefined for "follow the rules". */
const opt = (v: string) => { const n = Number(v); return v.trim() !== '' && Number.isFinite(n) && n >= 0 ? n : undefined }

const LTV_COPY: Record<LtvReason, string> = {
  standard: '',
  tenure: 'The loan runs longer than MAS allows at the full limit, so the loan-to-value cap drops and more of the price must be cash.',
  age: 'The loan runs past age 65, so MAS lowers the loan-to-value cap and raises the cash share.',
  'other-loans': 'You already have a housing loan, so MAS lowers the loan-to-value cap and at least 25% of the price must be cash.',
  override: 'Your own loan-to-value figure is used in place of the MAS or HDB limit.',
}

const BINDING_COPY: Record<string, string> = {
  tdsr: 'Your income is the limit: banks cap all debt repayments at 55% of gross income, measured at the stress-test rate.',
  msr: 'The Mortgage Servicing Ratio is the limit: for HDB flats and ECs the home loan alone may not exceed the MSR cap of gross income.',
  funds: 'Your cash and CPF are the limit: the downpayment, stamp duties and fees use up everything you entered.',
  cash: 'The minimum cash share is the limit: a bank loan needs part of the price in cash, not CPF.',
  none: 'No limit reached below S$5 million.',
}

export default function AffordPage() {
  const [kind, setKind] = useState<PropertyKind>('private')
  const [loanSource, setLoanSource] = useState<LoanSource>('bank')
  const [income, setIncome] = useState('')
  const [debt, setDebt] = useState('')
  const [cash, setCash] = useState('')
  const [cpf, setCpf] = useState('')
  const [rate, setRate] = useState('3.50')
  const [tenure, setTenure] = useState('25')
  const [absd, setAbsd] = useState('0')
  const [age, setAge] = useState('')
  const [otherLoans, setOtherLoans] = useState('0')
  // HDB grants: off until the buyer says they are first-timers or will live near family.
  const [grantWho, setGrantWho] = useState<'none' | 'first' | 'single' | 'second'>('none')
  const [lease, setLease] = useState('')
  const [purchase, setPurchase] = useState<FlatPurchase>('resale')
  const [flatSize, setFlatSize] = useState<FlatSize>('upTo4Room')
  const [proximity, setProximity] = useState<Proximity>('none')
  const [msr, setMsr] = useState(String(AFFORD_DEFAULTS.msrPct))
  const [stress, setStress] = useState(String(AFFORD_DEFAULTS.bankStressPct))
  // Blank means "follow the MAS or HDB limit for this loan"; a typed value overrides it.
  const [ltv, setLtv] = useState('')
  const [minCash, setMinCash] = useState('')
  const [prefilled, setPrefilled] = useState(false)
  const [restored, setRestored] = useState(false)
  const [filledFrom, setFilledFrom] = useState<Record<string, string>>({})
  const [ready, setReady] = useState(false)
  const [fromALink, setFromALink] = useState(false)
  useKeepForm('afford', ready, {
    kind, loanSource, income, debt, cash, cpf, rate, tenure, absd, age, otherLoans,
    grantWho, lease, purchase, flatSize, proximity, msr, stress, ltv, minCash, filledFrom,
  }, fromALink)

  const onKind = (k: PropertyKind) => {
    setKind(k)
    if (k !== 'hdb' && loanSource === 'hdb') onSource('bank')
  }
  // Each loan has its own stress floor (bank 4%, HDB 3%), so switching resets it.
  const onSource = (s: LoanSource) => {
    setLoanSource(s)
    setRate(s === 'hdb' ? '2.60' : '3.50')
    setStress(String(s === 'hdb' ? AFFORD_DEFAULTS.hdbStressPct : AFFORD_DEFAULTS.bankStressPct))
  }

  // Start from what was typed here last time, then fill the blanks from the
  // active profile: salary, the CPF OA balance, savings and the loans already
  // being serviced. A figure you typed yourself stays; one that was filled in
  // follows your numbers. Everything stays editable.
  useEffect(() => {
    const data = loadMyNumbers()
    const s = buildBaselineState(data)
    const t = calcTDSR(s)
    const whole = (n: unknown) => (Number(n) > 0 ? String(Math.round(Number(n))) : '')
    const savedAge = Number(data.tax?.age)
    const known = {
      income: whole(s.salary), cpf: whole(s.cpf.oa), debt: whole(t.obligations),
      cash: whole(data.flow?.liquidSavings), age: savedAge >= 18 && savedAge < 100 ? whole(savedAge) : '',
    }
    const saved = loadToolInputs('afford')
    const set: Record<string, (v: any) => void> = {
      kind: setKind, loanSource: setLoanSource, income: setIncome, debt: setDebt, cash: setCash, cpf: setCpf,
      rate: setRate, tenure: setTenure, absd: setAbsd, age: setAge, otherLoans: setOtherLoans, grantWho: setGrantWho,
      lease: setLease, purchase: setPurchase, flatSize: setFlatSize, proximity: setProximity, msr: setMsr,
      stress: setStress, ltv: setLtv, minCash: setMinCash,
    }
    const start = fillKnown({ income: '', cpf: '', debt: '', cash: '', age: '', ...saved }, known, saved?.filledFrom)
    for (const [k, v] of Object.entries(start.form)) if (typeof v === 'string') set[k]?.(v)
    setFilledFrom(known)
    setRestored(!!saved)
    let filled = start.filled
    let fromUrl = false
    // A link from the sale calculator carries the proceeds to reinvest; those win
    // over the saved profile. Values are digits only, so anything else is ignored.
    const q = new URLSearchParams(window.location.search)
    const fromLink = (key: string, set: (v: string) => void) => {
      const v = q.get(key)
      if (v && /^\d{1,9}(\.\d{1,2})?$/.test(v)) { set(v); filled = true; fromUrl = true }
    }
    fromLink('cash', setCash)
    fromLink('cpf', setCpf)
    fromLink('income', setIncome)
    fromLink('debt', setDebt)
    fromLink('absd', setAbsd)
    const kindParam = q.get('kind')
    if (kindParam === 'hdb' || kindParam === 'ec' || kindParam === 'private') {
      setKind(kindParam)
      if (kindParam !== 'hdb' && saved?.loanSource === 'hdb') onSource('bank')
    }
    setPrefilled(filled)
    setFromALink(fromUrl)
    setReady(true)
  }, [])

  // The link's figures are saved by now. Left in the address, a refresh would
  // put them back over whatever you changed since.
  useEffect(() => {
    if (ready && window.location.search) window.history.replaceState(null, '', window.location.pathname)
  }, [ready])

  const grants = useMemo(() => (kind === 'hdb' && grantWho !== 'none')
    ? calcHdbGrants({ firstTimers: grantWho === 'first' || grantWho === 'single', household: grantWho === 'single' ? 'single' as const : 'family' as const, monthlyIncome: num(income), purchase, size: flatSize, proximity })
    : { ehg: 0, family: 0, proximity: 0, total: 0 }, [kind, grantWho, income, purchase, flatSize, proximity])

  const grantParts = [
    grants.ehg > 0 && `Enhanced CPF Housing Grant ${SGD(grants.ehg)}`,
    grants.family > 0 && `Family grant ${SGD(grants.family)}`,
    grants.proximity > 0 && `Proximity grant ${SGD(grants.proximity)}`,
  ].filter(Boolean) as string[]

  const result = useMemo(() => calcAffordability({
    grossMonthlyIncome: num(income), existingMonthlyDebt: num(debt), cash: num(cash), cpfOA: num(cpf),
    propertyKind: kind, loanSource,
    ratePct: pct(rate, 0), tenureYears: Math.min(35, pct(tenure, 0)),
    absdPct: pct(absd, 0), msrPct: pct(msr, AFFORD_DEFAULTS.msrPct),
    age: opt(age), otherHomeLoans: loanSource === 'bank' ? Number(otherLoans) : 0, hdbGrant: grants.total, household: grantWho === 'single' ? 'single' as const : 'family' as const,
    remainingLease: kind === 'hdb' ? opt(lease) : undefined,
    bankStressPct: loanSource === 'bank' ? pct(stress, AFFORD_DEFAULTS.bankStressPct) : undefined,
    hdbStressPct: loanSource === 'hdb' ? pct(stress, AFFORD_DEFAULTS.hdbStressPct) : undefined,
    ltvPct: opt(ltv), minCashPct: loanSource === 'bank' ? opt(minCash) : undefined,
  }), [income, debt, cash, cpf, kind, loanSource, rate, tenure, absd, msr, stress, ltv, minCash, age, otherLoans, grants.total, lease, grantWho])

  // The limits the rules set for this loan, shown as the placeholder in the override fields.
  const rules = lendingLimits({ propertyKind: kind, loanSource, tenureYears: Math.min(35, pct(tenure, 0)), age: opt(age), otherHomeLoans: loanSource === 'bank' ? Number(otherLoans) : 0, remainingLease: kind === 'hdb' ? opt(lease) : undefined })
  const maxTenure = loanSource === 'hdb' ? TENURE_LIMITS.hdbLoanMax : kind === 'hdb' ? TENURE_LIMITS.bankHdbMax : TENURE_LIMITS.bankOtherMax

  // How the ceiling moves with the two levers people actually choose: tenure and rate.
  const sensitivity = useMemo(() => {
    const common = {
      grossMonthlyIncome: num(income), existingMonthlyDebt: num(debt), cash: num(cash), cpfOA: num(cpf),
      propertyKind: kind, loanSource, absdPct: pct(absd, 0), msrPct: pct(msr, AFFORD_DEFAULTS.msrPct),
      age: opt(age), otherHomeLoans: loanSource === 'bank' ? Number(otherLoans) : 0, hdbGrant: grants.total, household: grantWho === 'single' ? 'single' as const : 'family' as const,
      remainingLease: kind === 'hdb' ? opt(lease) : undefined,
      bankStressPct: loanSource === 'bank' ? pct(stress, AFFORD_DEFAULTS.bankStressPct) : undefined,
      hdbStressPct: loanSource === 'hdb' ? pct(stress, AFFORD_DEFAULTS.hdbStressPct) : undefined,
      ltvPct: opt(ltv), minCashPct: loanSource === 'bank' ? opt(minCash) : undefined,
    }
    const r0 = pct(rate, 0), t0 = Math.min(35, pct(tenure, 0))
    return {
      // Only tenures this loan allows; a longer one would just repeat the cap.
      tenures: [15, 20, 25, 30, 35].filter((t) => t <= maxTenure).map((t) => ({ t, ...calcAffordability({ ...common, ratePct: r0, tenureYears: t }) })),
      rates: [-1, 0, 1, 2].map((d) => { const r = Math.max(0, r0 + d); return { d, r, ...calcAffordability({ ...common, ratePct: r, tenureYears: t0 }) } }),
    }
  }, [income, debt, cash, cpf, kind, loanSource, rate, tenure, absd, msr, stress, ltv, minCash, age, otherLoans, maxTenure, grants.total, lease, grantWho])

  const hasInputs = num(income) > 0 && (num(cash) > 0 || num(cpf) > 0 || grants.total > 0)
  const u = result.upfront

  const card = { background: C.surface, border: `1px solid ${C.border}`, borderRadius: C.rXL, padding: '28px 24px', boxShadow: C.shadow } as const
  const row = { display: 'flex', justifyContent: 'space-between', gap: 16, padding: '9px 0', borderBottom: `1px solid ${C.border}`, fontSize: C.sm } as const

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: C.fontBody }}>
      <ShellHeader title="HouseMuch" links={[{ href: '/house', label: 'Selling a home?' }, { href: '/house/the-math', label: 'The Math' }]} />
      <ToolHero
        eyebrow="Singapore Home Affordability"
        title="How much home can I buy?"
        lede="Income, debts, cash and CPF in; the most the lending rules allow out, with the stamp duties and the number that stops you."
        badges={['TDSR and MSR at the stress rate', 'BSD and ABSD included']}
      />
      <ToolDisclaimer>
        Educational tool only · Not financial or legal advice · Not affiliated with MAS, HDB or IRAS · <RatesChecked mathRoute="/house/the-math" />
      </ToolDisclaimer>

      <div className="tool-body">
        <div className="tool-card">
          {!prefilled && <FormNote restored={restored} />}
          {prefilled && (
            <p role="status" style={{ margin: '0 0 16px', padding: '10px 14px', background: C.accentBg, border: `1px solid ${C.accent}55`, borderRadius: C.r, fontSize: C.xs, color: C.accentText, fontWeight: 600 }}>
              Prefilled from your saved numbers or the link you followed. Edit anything.
            </p>
          )}

          <div id="afford-kind" style={{ fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 10 }}>What are you buying?</div>
          <Segmented
            labelledBy="afford-kind" value={kind} onChange={onKind}
            options={[{ value: 'hdb', label: 'HDB flat' }, { value: 'ec', label: 'EC' }, { value: 'private', label: 'Private' }]}
          />
          {kind === 'hdb' && (
            <div style={{ marginTop: 16 }}>
              <div id="afford-loan" style={{ fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 10 }}>Which loan?</div>
              <Segmented
                labelledBy="afford-loan" value={loanSource} onChange={onSource}
                options={[{ value: 'hdb', label: 'HDB loan' }, { value: 'bank', label: 'Bank loan' }]}
              />
            </div>
          )}

          <SectionDivider label="You" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MoneyInput id="aff-income" label="Gross monthly income (household)" hint="Fixed income; banks haircut bonuses and variable pay" value={income} onChange={(e: any) => setIncome(e.target.value)} />
            <MoneyInput id="aff-debt" label="Monthly loan repayments today" hint="Car, personal, education and other loans" value={debt} onChange={(e: any) => setDebt(e.target.value)} />
            <MoneyInput id="aff-cash" label="Cash you can put in" value={cash} onChange={(e: any) => setCash(e.target.value)} />
            <MoneyInput id="aff-cpf" label="CPF Ordinary Account you can use" hint="Combined, for joint buyers" value={cpf} onChange={(e: any) => setCpf(e.target.value)} />
            <PercentInput id="aff-absd" label="Additional Buyer’s Stamp Duty (ABSD)" hint="0% for a citizen’s first home; see the table under The Math" value={absd} onChange={(e: any) => setAbsd(e.target.value)} />
          </div>

          {hasInputs && result.maxPrice > 0 && (
            <p data-testid="afford-quick" style={{ margin: '18px 0 0', padding: '12px 14px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: C.r, fontSize: C.sm, color: C.muted, lineHeight: 1.6 }}>
              You could buy up to <strong style={{ color: C.primary, fontFamily: C.fontMono }}>{SGD(result.maxPrice)}</strong>. <a href="#afford-result" style={{ color: C.accentText }}>See what limits it</a>
            </p>
          )}

          <MoreDetail
            title="Loan terms and lending rules"
            fields={[
              { name: 'interest rate', changed: differs(rate, loanSource === 'hdb' ? 2.6 : 3.5), assume: `a ${loanSource === 'hdb' ? '2.6' : '3.5'}% interest rate` },
              { name: 'loan tenure', changed: differs(tenure, 25), assume: 'a 25-year loan' },
              { name: 'your age', changed: age.trim() !== '', assume: 'the loan ends before you turn 65' },
              ...(loanSource === 'bank' ? [{ name: 'other home loans', changed: otherLoans !== '0', assume: 'no other home loan' }] : []),
              ...(kind === 'hdb' ? [{ name: 'lease left', changed: lease.trim() !== '', assume: 'a long lease left' }] : []),
              { name: 'lending limits', changed: differs(stress, loanSource === 'hdb' ? AFFORD_DEFAULTS.hdbStressPct : AFFORD_DEFAULTS.bankStressPct) || ltv.trim() !== '' || (kind !== 'private' && differs(msr, AFFORD_DEFAULTS.msrPct)) || (loanSource === 'bank' && minCash.trim() !== ''), assume: 'the MAS and HDB lending limits' },
            ]}
          >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 18 }}>
            <PercentInput id="aff-rate" label="Interest rate you expect (p.a.)" hint={loanSource === 'hdb' ? 'HDB loan: 0.1% above the CPF OA rate' : 'Your bank’s package rate'} value={rate} onChange={(e: any) => setRate(e.target.value)} />
            <NumberInput id="aff-tenure" label="Loan tenure" suffix="years" hint={loanSource === 'hdb' ? 'HDB loan: up to 25 years, and no later than age 65' : kind === 'hdb' ? 'Bank loan on an HDB flat: up to 30 years; over 25 lowers the loan cap' : 'Bank loan: up to 35 years; over 30 lowers the loan cap'} value={tenure} onChange={(e: any) => setTenure(e.target.value)} />
            <NumberInput id="aff-age" label="Your age" suffix="years" hint="Joint buyers: the income-weighted average age. Sets the age-65 limit" value={age} onChange={(e: any) => setAge(e.target.value)} />
            {kind === 'hdb' && (
              <NumberInput id="aff-lease" label="Lease left on the flat" suffix="years" hint={loanSource === 'hdb' ? 'An HDB loan must end 20 years before the lease does' : 'Banks may lend less on a short lease'} value={lease} onChange={(e: any) => setLease(e.target.value)} />
            )}
            {loanSource === 'bank' && (
              <SelectInput id="aff-otherloans" label="Other home loans you still have" hint="Counts loans not yet repaid, yours or a co-borrower’s" value={otherLoans} onChange={(e: any) => setOtherLoans(e.target.value)}
                options={[{ value: '0', label: 'None' }, { value: '1', label: 'One' }, { value: '2', label: 'Two or more' }]} />
            )}
              </div>
              <p style={{ margin: '0 0 14px', fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>
                These follow MAS and HDB’s published rules, checked on 1 Jan 2027. Leave the loan cap and cash share blank to use the limit for your loan; type a figure only if your lender quotes a stricter one.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                <PercentInput id="aff-stress" label="Stress-test rate (p.a.)" hint={loanSource === 'hdb' ? 'HDB loan sizing floor' : 'Banks size loans at no less than this'} value={stress} onChange={(e: any) => setStress(e.target.value)} />
                <PercentInput id="aff-ltv" label="Loan-to-value cap" placeholder={String(rules.ltvPct)} hint={`Share of the price the loan can cover. Blank uses ${rules.ltvPct}% for this loan`} value={ltv} onChange={(e: any) => setLtv(e.target.value)} />
                {(kind === 'hdb' || kind === 'ec') && <PercentInput id="aff-msr" label="MSR cap" hint="Home loan as % of gross income" value={msr} onChange={(e: any) => setMsr(e.target.value)} />}
                {loanSource === 'bank' && <PercentInput id="aff-mincash" label="Minimum cash share" placeholder={String(rules.minCashPct)} hint={`Part of the price that must be cash, not CPF. Blank uses ${rules.minCashPct}%`} value={minCash} onChange={(e: any) => setMinCash(e.target.value)} />}
              </div>
          </MoreDetail>

          {kind === 'hdb' && (
            <MoreDetail
              title="HDB grants"
              fields={[{ name: 'HDB grants', changed: grantWho !== 'none', assume: 'no HDB grants' }]}
            >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                <SelectInput id="aff-grantwho" label="Who is buying" hint="First-timers: neither of you has had a flat or grant from HDB before" value={grantWho} onChange={(e: any) => setGrantWho(e.target.value)}
                  options={[{ value: 'none', label: 'Don’t count grants' }, { value: 'first', label: 'First-timer couple or family' }, { value: 'single', label: 'First-timer single, 35 or older' }, { value: 'second', label: 'Second-timers' }]} />
                {grantWho !== 'none' && (
                  <SelectInput id="aff-purchase" label="New or resale flat" value={purchase} onChange={(e: any) => setPurchase(e.target.value)}
                    options={[{ value: 'resale', label: 'Resale flat' }, { value: 'bto', label: 'New flat (BTO)' }]} />
                )}
                {grantWho !== 'none' && purchase === 'resale' && (
                  <>
                    {(grantWho === 'first' || grantWho === 'single') && (
                      <SelectInput id="aff-flatsize" label="Flat size" value={flatSize} onChange={(e: any) => setFlatSize(e.target.value)}
                        options={[{ value: 'upTo4Room', label: '2- to 4-room' }, { value: 'fiveRoomPlus', label: '5-room or bigger' }]} />
                    )}
                    <SelectInput id="aff-proximity" label="Near your parents or child?" value={proximity} onChange={(e: any) => setProximity(e.target.value)}
                      options={[{ value: 'none', label: 'No' }, { value: 'near', label: 'Within 4 km' }, { value: 'together', label: 'Living together' }]} />
                  </>
                )}
              </div>
              {grantWho !== 'none' && (
                <p data-testid="afford-grants" style={{ margin: '14px 0 0', fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>
                  {grants.total > 0
                    ? <>Grants counted: <strong style={{ color: C.primary }}>{SGD(grants.total)}</strong> ({grantParts.join(', ')}). </>
                    : <>No grant at these numbers. </>}
                  {grantWho === 'single'
                    ? 'The Enhanced grant follows your income above (S$4,500 a month at most) and needs you in work for the last 12 months.'
                    : 'The Enhanced grant follows the household income above (S$9,000 a month at most) and needs one of you in work for the last 12 months.'} HDB pays grants into CPF for the flat’s price. Check your exact amount with HDB.
                </p>
              )}
            </MoreDetail>
          )}
        </div>

        <section aria-labelledby="afford-result" style={{ ...card, marginTop: 24 }}>
          <h2 id="afford-result" style={{ margin: 0, fontSize: C.xs, fontFamily: C.fontMono, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.muted }}>Most you can buy</h2>
          {hasInputs && result.hdbLoanIncome && !result.hdbLoanIncome.ok && (
            <p role="note" data-testid="afford-hdb-income" style={{ margin: '12px 0 0', fontSize: C.sm, color: C.redText, lineHeight: 1.6 }}>
              HDB lends only to {grantWho === 'single' ? 'singles earning' : 'households earning'} up to {SGD(result.hdbLoanIncome.ceiling)} a month, so at this income you would need a bank loan. The figures below show what the HDB loan would allow.
            </p>
          )}
          {!hasInputs ? (
            <p style={{ margin: '12px 0 0', fontSize: C.sm, color: C.muted }}>Enter an income and some cash or CPF above.</p>
          ) : result.maxPrice === 0 ? (
            <p role="status" style={{ margin: '12px 0 0', fontSize: C.sm, color: C.redText, fontWeight: 600 }}>
              At these numbers no price passes the tests: {result.incomeBudgetPerMonth <= 0 ? 'existing repayments already use up the allowed share of income.'
                : result.noPrice === 'cash' ? `a bank loan needs at least ${result.minCashPct}% of the price in cash, which CPF cannot pay. Enter more cash${kind === 'hdb' ? ', or choose an HDB loan, which has no cash minimum' : ''}.`
                : `the cash and CPF entered cannot cover even a small downpayment and about ${SGD(u.legalFees)} of legal and other fees.`}
            </p>
          ) : (
            <>
              <p data-testid="afford-max" style={{ margin: '8px 0 4px', fontFamily: C.fontMono, fontSize: 40, fontWeight: 600, color: C.primary, lineHeight: 1.1 }}>{SGD(result.maxPrice)}</p>
              <p style={{ margin: '0 0 16px', fontSize: C.sm, color: C.muted }}>
                Loan {SGD(result.maxLoan)} · about {SGD(result.monthlyPayment)}/month at {pct(rate, 0)}% over {result.tenureYears} years
              </p>
              {(result.tenureCap || LTV_COPY[result.ltvReason]) && (
                <p role="note" data-testid="afford-limits" style={{ margin: '0 0 14px', fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>
                  {result.tenureCap && <>{result.tenureCap.reason === 'age'
                    ? `The loan must end by age ${TENURE_LIMITS.ageLimit}, so it runs ${result.tenureCap.years} years, not ${pct(tenure, 0)}. `
                    : result.tenureCap.reason === 'lease'
                    ? `An HDB loan must end ${TENURE_LIMITS.hdbLeaseBuffer} years before the lease does, so it runs ${result.tenureCap.years} years, not ${pct(tenure, 0)}. `
                    : `This loan runs at most ${result.tenureCap.years} years, so that is what is used. `}</>}
                  {LTV_COPY[result.ltvReason] && <>{LTV_COPY[result.ltvReason]} Loan cap {result.ltvPct}%{loanSource === 'bank' ? `, cash at least ${result.minCashPct}% of the price` : ''}.</>}
                </p>
              )}
              <p style={{ margin: '0 0 18px', padding: '10px 14px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: C.r, fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>
                <strong style={{ color: C.primary }}>What stops it going higher.</strong> {BINDING_COPY[result.binding]}
              </p>
              <div style={row}><span>Allowed repayment each month ({result.incomeTest === 'msr' ? 'MSR' : `TDSR ${Math.round(AFFORD_TDSR_LIMIT * 100)}%`}, after existing loans)</span><strong>{SGD(result.incomeBudgetPerMonth)}</strong></div>
              <div style={row}><span>Loan sized at the stress rate of</span><strong>{result.stressPct}%</strong></div>
              <div style={row}><span>Downpayment</span><strong>{SGD(u.downpayment)}</strong></div>
              {u.grant > 0 && <div style={row}><span>Of that, paid by HDB grants</span><strong>{SGD(u.grant)}</strong></div>}
              <div style={row}><span>Buyer’s Stamp Duty</span><strong>{SGD(u.bsd)}</strong></div>
              {u.absd > 0 && <div style={row}><span>Additional Buyer’s Stamp Duty</span><strong>{SGD(u.absd)}</strong></div>}
              <div style={row}><span>Legal and other fees</span><strong>{SGD(u.legalFees)}</strong></div>
              <div style={{ ...row, color: C.primary, fontWeight: 600 }}><span>Total to pay upfront</span><strong>{SGD(u.total)}</strong></div>
              <div style={{ ...row, borderBottom: 'none' }}><span>Of that, in cash (the rest can come from {u.grant > 0 ? 'grants and CPF' : 'CPF'})</span><strong>{SGD(u.cashNeeded)}</strong></div>
              {num(cpf) > 0 && (
                <p style={{ margin: '4px 0 14px', fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>CPF can pay stamp duties and legal fees too. For a completed home you usually pay the stamp duty in cash first and claim it back from CPF, so keep {SGD(u.bsd + u.absd)} within reach.</p>
              )}
              <SaveResultImage card={{
                tool: 'HouseMuch',
                title: 'The most you could buy',
                headline: { label: 'Most you can buy', value: SGD(result.maxPrice) },
                sentence: `Loan ${SGD(result.maxLoan)}, about ${SGD(result.monthlyPayment)} a month at ${pct(rate, 0)}% over ${result.tenureYears} years. ${BINDING_COPY[result.binding]}`,
                rows: [
                  { label: 'Loan', value: SGD(result.maxLoan) },
                  { label: 'Monthly repayment', value: SGD(result.monthlyPayment) },
                  { label: 'Allowed repayment each month', value: SGD(result.incomeBudgetPerMonth) },
                  { label: 'Downpayment', value: SGD(u.downpayment) },
                  { label: 'Stamp duty', value: SGD(u.bsd + u.absd) },
                  { label: 'Cash needed upfront', value: SGD(u.cashNeeded) },
                ],
              }} />
            </>
          )}
        </section>

        {hasInputs && result.maxPrice > 0 && (
          <section aria-labelledby="afford-sens" style={{ ...card, marginTop: 24 }}>
            <h2 id="afford-sens" style={{ margin: '0 0 4px', fontSize: C.xs, fontFamily: C.fontMono, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.muted }}>How the ceiling moves</h2>
            <p style={{ margin: '0 0 14px', fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>A longer tenure or a lower rate lifts the income-based loan, but cash and CPF still cap the price. Other inputs stay as above.</p>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: C.sm }}>
              <caption style={{ textAlign: 'left', fontWeight: 600, color: C.primary, paddingBottom: 6 }}>Loan tenure</caption>
              <thead><tr><th scope="col" style={{ textAlign: 'left', padding: '6px 0', color: C.muted, fontWeight: 600 }}>Years</th><th scope="col" style={{ textAlign: 'right', color: C.muted, fontWeight: 600 }}>Most you can buy</th><th scope="col" style={{ textAlign: 'right', color: C.muted, fontWeight: 600 }}>Per month</th></tr></thead>
              <tbody>
                {sensitivity.tenures.map((x) => (
                  <tr key={x.t} style={{ borderTop: `1px solid ${C.border}` }}>
                    <th scope="row" style={{ textAlign: 'left', padding: '8px 0', fontWeight: x.t === Math.round(result.tenureYears) ? 700 : 400 }}>{x.t}{x.ltvPct !== 75 && loanSource === 'bank' ? ` (${x.ltvPct}% loan cap)` : ''}</th>
                    <td style={{ textAlign: 'right', fontFamily: C.fontMono }}>{x.maxPrice > 0 ? SGD(x.maxPrice) : 'None'}</td>
                    <td style={{ textAlign: 'right', fontFamily: C.fontMono }}>{x.maxPrice > 0 ? SGD(x.monthlyPayment) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: C.sm, marginTop: 18 }}>
              <caption style={{ textAlign: 'left', fontWeight: 600, color: C.primary, paddingBottom: 6 }}>Interest rate</caption>
              <thead><tr><th scope="col" style={{ textAlign: 'left', padding: '6px 0', color: C.muted, fontWeight: 600 }}>Rate</th><th scope="col" style={{ textAlign: 'right', color: C.muted, fontWeight: 600 }}>Most you can buy</th><th scope="col" style={{ textAlign: 'right', color: C.muted, fontWeight: 600 }}>Per month</th></tr></thead>
              <tbody>
                {sensitivity.rates.map((x) => (
                  <tr key={x.d} style={{ borderTop: `1px solid ${C.border}` }}>
                    <th scope="row" style={{ textAlign: 'left', padding: '8px 0', fontWeight: x.d === 0 ? 700 : 400 }}>{x.r.toFixed(2)}%{x.d === 0 ? ' (yours)' : ''}</th>
                    <td style={{ textAlign: 'right', fontFamily: C.fontMono }}>{x.maxPrice > 0 ? SGD(x.maxPrice) : 'None'}</td>
                    <td style={{ textAlign: 'right', fontFamily: C.fontMono }}>{x.maxPrice > 0 ? SGD(x.monthlyPayment) : '–'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p style={{ margin: '12px 0 0', fontSize: C.xs, color: C.faint, lineHeight: 1.5 }}>Sizing never uses a rate below the stress-test rate, so rates under it change your monthly payment but not the loan the rules allow.</p>
          </section>
        )}

        <p style={{ marginTop: 20, fontSize: C.xs, color: C.faint, lineHeight: 1.6 }}>
          This is a ceiling from the rules, not a recommendation to borrow it. Lenders also look at your credit record and the property’s valuation, haircut variable income, and may cap the loan by the lease left. HDB grants count only when you add them above. <Link href="/house" style={{ color: 'inherit' }}>Selling a home instead? Work out the true profit.</Link>
        </p>
      </div>
    </div>
  )
}
