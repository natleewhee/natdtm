'use client'

// /house/afford — the buy-side companion to HouseMuch: given income, debts,
// cash and CPF, what is the most home the lending rules let you buy?
// Results update as you type. Prefills from the active profile when it has
// numbers; nothing is saved from this page, so it never overwrites the sale
// calculator's saved inputs.

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { C } from '@/lib/shared/theme'
import { SGD, parseMoney } from '@/lib/shared/money'
import { calcAffordability, AFFORD_DEFAULTS, AFFORD_TDSR_LIMIT, type PropertyKind, type LoanSource } from '@/lib/house/afford'
import { loadMyNumbers } from '@/lib/shared/profile'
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
  const [msr, setMsr] = useState(String(AFFORD_DEFAULTS.msrPct))
  const [stress, setStress] = useState(String(AFFORD_DEFAULTS.bankStressPct))
  const [ltv, setLtv] = useState(String(AFFORD_DEFAULTS.ltvPct))
  const [minCash, setMinCash] = useState(String(AFFORD_DEFAULTS.minCashPct))
  const [prefilled, setPrefilled] = useState(false)

  // Prefill once from the active profile: salary, the CPF OA balance and the
  // monthly loans already being serviced. Everything stays editable.
  useEffect(() => {
    const data = loadMyNumbers()
    const s = buildBaselineState(data)
    const t = calcTDSR(s)
    let filled = false
    if (s.salary > 0) { setIncome(String(Math.round(s.salary))); filled = true }
    if (s.cpf.oa > 0) { setCpf(String(Math.round(s.cpf.oa))); filled = true }
    if (t.obligations > 0) { setDebt(String(Math.round(t.obligations))); filled = true }
    if (Number(data.flow?.liquidSavings) > 0) { setCash(String(Math.round(Number(data.flow.liquidSavings)))); filled = true }
    // A link from the sale calculator carries the proceeds to reinvest; those win
    // over the saved profile. Values are digits only, so anything else is ignored.
    const q = new URLSearchParams(window.location.search)
    const fromLink = (key: string, set: (v: string) => void) => {
      const v = q.get(key)
      if (v && /^\d{1,9}(\.\d{1,2})?$/.test(v)) { set(v); filled = true }
    }
    fromLink('cash', setCash)
    fromLink('cpf', setCpf)
    fromLink('income', setIncome)
    fromLink('debt', setDebt)
    fromLink('absd', setAbsd)
    const kindParam = q.get('kind')
    if (kindParam === 'hdb' || kindParam === 'ec' || kindParam === 'private') {
      setKind(kindParam)
      if (kindParam === 'private') { setLoanSource('bank'); setRate('3.50') }
    }
    setPrefilled(filled)
  }, [])

  const onKind = (k: PropertyKind) => {
    setKind(k)
    if (k === 'private') { setLoanSource('bank'); setRate('3.50') }
  }
  const onSource = (s: LoanSource) => {
    setLoanSource(s)
    setRate(s === 'hdb' ? '2.60' : '3.50')
  }

  const result = useMemo(() => calcAffordability({
    grossMonthlyIncome: num(income), existingMonthlyDebt: num(debt), cash: num(cash), cpfOA: num(cpf),
    propertyKind: kind, loanSource,
    ratePct: pct(rate, 0), tenureYears: Math.min(35, pct(tenure, 0)),
    absdPct: pct(absd, 0), msrPct: pct(msr, AFFORD_DEFAULTS.msrPct),
    bankStressPct: loanSource === 'bank' ? pct(stress, AFFORD_DEFAULTS.bankStressPct) : undefined,
    hdbStressPct: loanSource === 'hdb' ? pct(stress, AFFORD_DEFAULTS.hdbStressPct) : undefined,
    ltvPct: pct(ltv, AFFORD_DEFAULTS.ltvPct), minCashPct: pct(minCash, AFFORD_DEFAULTS.minCashPct),
  }), [income, debt, cash, cpf, kind, loanSource, rate, tenure, absd, msr, stress, ltv, minCash])

  // How the ceiling moves with the two levers people actually choose: tenure and rate.
  const sensitivity = useMemo(() => {
    const common = {
      grossMonthlyIncome: num(income), existingMonthlyDebt: num(debt), cash: num(cash), cpfOA: num(cpf),
      propertyKind: kind, loanSource, absdPct: pct(absd, 0), msrPct: pct(msr, AFFORD_DEFAULTS.msrPct),
      bankStressPct: loanSource === 'bank' ? pct(stress, AFFORD_DEFAULTS.bankStressPct) : undefined,
      hdbStressPct: loanSource === 'hdb' ? pct(stress, AFFORD_DEFAULTS.hdbStressPct) : undefined,
      ltvPct: pct(ltv, AFFORD_DEFAULTS.ltvPct), minCashPct: pct(minCash, AFFORD_DEFAULTS.minCashPct),
    }
    const r0 = pct(rate, 0), t0 = Math.min(35, pct(tenure, 0))
    return {
      tenures: [15, 20, 25, 30, 35].map((t) => ({ t, ...calcAffordability({ ...common, ratePct: r0, tenureYears: t }) })),
      rates: [-1, 0, 1, 2].map((d) => { const r = Math.max(0, r0 + d); return { d, r, ...calcAffordability({ ...common, ratePct: r, tenureYears: t0 }) } }),
    }
  }, [income, debt, cash, cpf, kind, loanSource, rate, tenure, absd, msr, stress, ltv, minCash])

  const hasInputs = num(income) > 0 && (num(cash) > 0 || num(cpf) > 0)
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

          <MoreDetail
            title="Loan terms and lending rules"
            fields={[
              { name: 'interest rate', changed: differs(rate, loanSource === 'hdb' ? 2.6 : 3.5), assume: `a ${loanSource === 'hdb' ? '2.6' : '3.5'}% interest rate` },
              { name: 'loan tenure', changed: differs(tenure, 25), assume: 'a 25-year loan' },
              { name: 'lending limits', changed: differs(stress, AFFORD_DEFAULTS.bankStressPct) || differs(ltv, AFFORD_DEFAULTS.ltvPct) || (kind !== 'private' && differs(msr, AFFORD_DEFAULTS.msrPct)) || (loanSource === 'bank' && differs(minCash, AFFORD_DEFAULTS.minCashPct)), assume: 'cautious lending limits' },
            ]}
          >
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16, marginBottom: 18 }}>
            <PercentInput id="aff-rate" label="Interest rate you expect (p.a.)" hint={loanSource === 'hdb' ? 'HDB loan: 0.1% above the CPF OA rate' : 'Your bank’s package rate'} value={rate} onChange={(e: any) => setRate(e.target.value)} />
            <NumberInput id="aff-tenure" label="Loan tenure" suffix="years" hint="Up to 35; banks and HDB set their own caps by age" value={tenure} onChange={(e: any) => setTenure(e.target.value)} />
              </div>
              <p style={{ margin: '0 0 14px', fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>
                The 55% TDSR limit is fixed here. These others are published rules that change, and this tool has not re-checked them against MAS and HDB. Defaults lean cautious: confirm each with your bank or HDB.
              </p>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                <PercentInput id="aff-stress" label="Stress-test rate (p.a.)" hint={loanSource === 'hdb' ? 'HDB loan sizing floor' : 'Banks size loans at no less than this'} value={stress} onChange={(e: any) => setStress(e.target.value)} />
                <PercentInput id="aff-ltv" label="Loan-to-value cap" hint="Share of the price the loan can cover" value={ltv} onChange={(e: any) => setLtv(e.target.value)} />
                {(kind === 'hdb' || kind === 'ec') && <PercentInput id="aff-msr" label="MSR cap" hint="Home loan as % of gross income" value={msr} onChange={(e: any) => setMsr(e.target.value)} />}
                {loanSource === 'bank' && <PercentInput id="aff-mincash" label="Minimum cash share" hint="Part of the price that must be cash, not CPF" value={minCash} onChange={(e: any) => setMinCash(e.target.value)} />}
              </div>
          </MoreDetail>
        </div>

        <section aria-labelledby="afford-result" style={{ ...card, marginTop: 24 }}>
          <h2 id="afford-result" style={{ margin: 0, fontSize: C.xs, fontFamily: C.fontMono, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.muted }}>Most you can buy</h2>
          {!hasInputs ? (
            <p style={{ margin: '12px 0 0', fontSize: C.sm, color: C.muted }}>Enter an income and some cash or CPF above.</p>
          ) : result.maxPrice === 0 ? (
            <p role="status" style={{ margin: '12px 0 0', fontSize: C.sm, color: C.redText, fontWeight: 600 }}>
              At these numbers no price passes the tests: {result.incomeBudgetPerMonth <= 0 ? 'existing repayments already use up the allowed share of income.' : 'the cash and CPF entered cannot cover even a small downpayment and fees.'}
            </p>
          ) : (
            <>
              <p data-testid="afford-max" style={{ margin: '8px 0 4px', fontFamily: C.fontMono, fontSize: 40, fontWeight: 600, color: C.primary, lineHeight: 1.1 }}>{SGD(result.maxPrice)}</p>
              <p style={{ margin: '0 0 16px', fontSize: C.sm, color: C.muted }}>
                Loan {SGD(result.maxLoan)} · about {SGD(result.monthlyPayment)}/month at {pct(rate, 0)}% over {pct(tenure, 0)} years
              </p>
              <p style={{ margin: '0 0 18px', padding: '10px 14px', background: C.bg, border: `1px solid ${C.border}`, borderRadius: C.r, fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>
                <strong style={{ color: C.primary }}>What stops it going higher.</strong> {BINDING_COPY[result.binding]}
              </p>
              <div style={row}><span>Allowed repayment each month ({result.incomeTest === 'msr' ? 'MSR' : `TDSR ${Math.round(AFFORD_TDSR_LIMIT * 100)}%`}, after existing loans)</span><strong>{SGD(result.incomeBudgetPerMonth)}</strong></div>
              <div style={row}><span>Loan sized at the stress rate of</span><strong>{result.stressPct}%</strong></div>
              <div style={row}><span>Downpayment</span><strong>{SGD(u.downpayment)}</strong></div>
              <div style={row}><span>Buyer’s Stamp Duty</span><strong>{SGD(u.bsd)}</strong></div>
              {u.absd > 0 && <div style={row}><span>Additional Buyer’s Stamp Duty</span><strong>{SGD(u.absd)}</strong></div>}
              <div style={row}><span>Legal and other fees</span><strong>{SGD(u.legalFees)}</strong></div>
              <div style={{ ...row, color: C.primary, fontWeight: 600 }}><span>Total to pay upfront</span><strong>{SGD(u.total)}</strong></div>
              <div style={{ ...row, borderBottom: 'none' }}><span>Of that, in cash (the rest can come from CPF)</span><strong>{SGD(u.cashNeeded)}</strong></div>
              <SaveResultImage card={{
                tool: 'HouseMuch',
                title: 'The most you could buy',
                headline: { label: 'Most you can buy', value: SGD(result.maxPrice) },
                sentence: `Loan ${SGD(result.maxLoan)}, about ${SGD(result.monthlyPayment)} a month at ${pct(rate, 0)}% over ${pct(tenure, 0)} years. ${BINDING_COPY[result.binding]}`,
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
                    <th scope="row" style={{ textAlign: 'left', padding: '8px 0', fontWeight: x.t === Math.round(pct(tenure, 0)) ? 700 : 400 }}>{x.t}</th>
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
          This is a ceiling from the rules, not a recommendation to borrow it. Banks also look at your age, credit record and property valuation, and HDB grants are not counted. <Link href="/house" style={{ color: 'inherit' }}>Selling a home instead? Work out the true profit.</Link>
        </p>
      </div>
    </div>
  )
}
