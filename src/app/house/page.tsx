'use client'

import { useEffect, useRef, useState, type SetStateAction } from 'react'
import { C } from '@/lib/shared/theme'
import { SGD, parseMoney } from '@/lib/shared/money'
import { calcSale, calcBSD } from '@/lib/house/calc'
import { resolveJointSharePct } from '@/lib/shared/jointShare'
import { houseSlotForSale } from '@/lib/house/owned'
import OwnHomeCard from '@/components/house/OwnHomeCard'
import { loadSlot, saveHouseNumbers, saveToolInputs, loadToolInputs } from '@/lib/shared/profile'
import { FeeInput } from '@/components/house/ui'
import { MoneyInput, PercentInput, NumberInput, DateInput, Segmented, SectionDivider } from '@/components/shared/inputs'
import SaleResults from '@/components/house/SaleResults'
import NextPurchase from '@/components/house/NextPurchase'
import ShellHeader from '@/components/shared/ShellHeader'
import RatesChecked from '@/components/shared/RatesChecked'
import ToolHero from '@/components/shared/ToolHero'
import ToolDisclaimer from '@/components/shared/ToolDisclaimer'
import FormNote from '@/components/shared/FormNote'
import MoreDetail from '@/components/shared/MoreDetail'
import { hasAmount, differs } from '@/lib/shared/moreDetail'
import CalcButton from '@/components/shared/CalcButton'
import { useRevealResult } from '@/components/shared/useRevealResult'
import { knownBasics } from '@/lib/shared/basics'
import AutosaveIndicator from '@/components/shared/AutosaveIndicator'
import ExploreSection from '@/components/shared/ExploreSection'

const num = parseMoney
// parseMoney strips any leading "-" (it's built for money fields, which are
// never negative), so a share typed as "-20" would come out as +20 instead
// of being caught and clamped to 0% — Number() preserves the sign so the
// warning below and the value handed to calcSale agree with what
// resolveSharePct (house/calc.js) actually clamps.
const numSigned = (v: string) => { const n = Number(v); return Number.isFinite(n) ? n : 0 }

export default function HouseMuchPage() {
  const [propertyType, setPropertyType] = useState('private')

  // Joint loan: what fraction of the property (and its loan) is yours.
  // Off by default (100% — today's behavior, unchanged for a sole owner).
  const [isJointLoan, setIsJointLoan] = useState(false)
  const [yourSharePct, setYourSharePct] = useState('50')
  // Alternate way to arrive at yourSharePct: MAS's actual income-weighted
  // TDSR apportionment (your share = your income ÷ combined income)
  // instead of typing a percentage directly. 'manual' (the default)
  // preserves today's behavior exactly — yourSharePct stays a direct,
  // user-typed value either way; 'income' mode just computes it FOR you.
  const [shareMode, setShareMode] = useState('manual') // 'manual' | 'income'
  const [myIncome, setMyIncome] = useState('')
  const [coBorrowerIncome, setCoBorrowerIncome] = useState('')
  // Person B's own CPF — separate from cpfOutlay (Person A's) below, since
  // CPF is tracked per person and must never be split by share. Blank/0
  // by default so a joint loan with only your own CPF known behaves
  // exactly as before this existed.
  const [personBCpfOutlay, setPersonBCpfOutlay] = useState('')
  const [personBCpfPrincipalOverride, setPersonBCpfPrincipalOverride] = useState('')
  const [personBCpfInterestOverride, setPersonBCpfInterestOverride] = useState('')
  // How to split the CASH proceeds (after CPF's already been refunded to
  // each owner's own CPF account) between the two of you. 'share' (the
  // default) splits by ownership share, same as everything else. 'outlay'
  // splits by how much cash each of you actually put in at purchase —
  // useful when the share on paper doesn't match who fronted the money.
  const [cashProceedsSplitMode, setCashProceedsSplitMode] = useState('share')

  // Purchase
  const [purchasePrice, setPurchasePrice] = useState('')
  const [purchaseDate, setPurchaseDate] = useState('')
  const [cpfOutlay, setCpfOutlay] = useState('')
  const [loanTaken, setLoanTaken] = useState('')
  const [mortgageRate, setMortgageRate] = useState('2.60')
  const [loanTenure, setLoanTenure] = useState('25')
  const [legalFeesAtPurchase, setLegalFeesAtPurchase] = useState('')
  const [agentFeeAtPurchaseMode, setAgentFeeAtPurchaseMode] = useState('manual')
  const [agentFeeAtPurchaseRaw, setAgentFeeAtPurchaseRaw] = useState('')
  const [sunkCost, setSunkCost] = useState('')
  // How much of the instalment is paid from CPF OA each month. It has to be
  // refunded on sale with interest, so it cuts the cash proceeds (never the
  // profit). Also handed to the dashboard's cash-vs-CPF split.
  const [monthlyCpfServicing, setMonthlyCpfServicing] = useState('')
  const [personBMonthlyCpfServicing, setPersonBMonthlyCpfServicing] = useState('')

  // Sale
  const [salePrice, setSalePrice] = useState('')
  const [saleDate, setSaleDate] = useState('')
  const [agentFeeAtSaleMode, setAgentFeeAtSaleMode] = useState('1pct')
  const [agentFeeAtSaleRaw, setAgentFeeAtSaleRaw] = useState('')
  const [legalFeesAtSale, setLegalFeesAtSale] = useState('')

  // Overrides (raw strings; empty = use computed default)
  const [outstandingOverride, setOutstandingOverride] = useState('')
  const [totalInterestOverride, setTotalInterestOverride] = useState('')
  const [cpfPrincipalOverride, setCpfPrincipalOverride] = useState('')
  const [cpfInterestOverride, setCpfInterestOverride] = useState('')
  const [ssdOverride, setSsdOverride] = useState('')

  const [calculated, setCalculated] = useState(false)
  // Results come back with the page, but only a press or an edit counts as a
  // fresh check: re-saving on load would reset "Checked 3 months ago".
  const skipHandoff = useRef(false)
  const [calcTick, setCalcTick] = useState(0)
  const { ref: resultsRef, reveal } = useRevealResult()

  const [restoredFromSave, setRestoredFromSave] = useState(false)
  const [filled, setFilled] = useState(false)
  const [hasRestored, setHasRestored] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  // Increments on every autosave, unlike the justSaved boolean below —
  // a boolean can't tell "saved again while already showing Saved ✓"
  // apart from "no new save happened", since setJustSaved(true) while
  // already true is a no-op that doesn't re-run the timer effect. That
  // let the "Saved ✓" flash time out mid-typing during a fast typing
  // burst, even though saves were still landing. Keying the timer off
  // this ever-changing counter instead re-arms it on every save.
  const [savedTick, setSavedTick] = useState(0)

  // Restore whatever was last autosaved to this profile — scoped
  // per-profile, same as every other tool. Nothing else reads this;
  // it's purely for "here's what I typed last time."
  useEffect(() => {
    const saved = loadToolInputs('house')
    if (saved) {
      setPropertyType(saved.propertyType ?? 'private')
      setIsJointLoan(!!saved.isJointLoan)
      setYourSharePct(saved.yourSharePct ?? '50')
      setShareMode(saved.shareMode === 'income' ? 'income' : 'manual')
      setMyIncome(saved.myIncome ?? '')
      setCoBorrowerIncome(saved.coBorrowerIncome ?? '')
      setPersonBCpfOutlay(saved.personBCpfOutlay ?? '')
      setPersonBCpfPrincipalOverride(saved.personBCpfPrincipalOverride ?? '')
      setPersonBCpfInterestOverride(saved.personBCpfInterestOverride ?? '')
      setCashProceedsSplitMode(saved.cashProceedsSplitMode ?? 'share')
      setPurchasePrice(saved.purchasePrice ?? '')
      setPurchaseDate(saved.purchaseDate ?? '')
      setCpfOutlay(saved.cpfOutlay ?? '')
      setLoanTaken(saved.loanTaken ?? '')
      setMortgageRate(saved.mortgageRate ?? '2.60')
      setLoanTenure(saved.loanTenure ?? '25')
      setLegalFeesAtPurchase(saved.legalFeesAtPurchase ?? '')
      setAgentFeeAtPurchaseMode(saved.agentFeeAtPurchaseMode ?? 'manual')
      setAgentFeeAtPurchaseRaw(saved.agentFeeAtPurchaseRaw ?? '')
      setSunkCost(saved.sunkCost ?? '')
      setMonthlyCpfServicing(saved.monthlyCpfServicing ?? '')
      setPersonBMonthlyCpfServicing(saved.personBMonthlyCpfServicing ?? '')
      setSalePrice(saved.salePrice ?? '')
      setSaleDate(saved.saleDate ?? '')
      setAgentFeeAtSaleMode(saved.agentFeeAtSaleMode ?? '1pct')
      setAgentFeeAtSaleRaw(saved.agentFeeAtSaleRaw ?? '')
      setLegalFeesAtSale(saved.legalFeesAtSale ?? '')
      setOutstandingOverride(saved.outstandingOverride ?? '')
      setTotalInterestOverride(saved.totalInterestOverride ?? '')
      setCpfPrincipalOverride(saved.cpfPrincipalOverride ?? '')
      setCpfInterestOverride(saved.cpfInterestOverride ?? '')
      setSsdOverride(saved.ssdOverride ?? '')
      if (saved.calculated) { skipHandoff.current = true; setCalculated(true) }
      setRestoredFromSave(true)
    }
    // Entered in /start instead: start from it, or calculating would erase it.
    const known = loadSlot('house')?.cpfServicing
    if (!saved?.monthlyCpfServicing && known > 0) setMonthlyCpfServicing(String(Math.round(known)))
    if (!saved) {
      const home = loadSlot('house')
      const kind = knownBasics({ house: home }).propertyType
      if (kind) setPropertyType(kind)
      // What setup says it would sell for is the natural first guess here.
      if (kind && home?.propertyValue > 0) setSalePrice(String(Math.round(home.propertyValue)))
      setFilled(!!kind)
    }
    setHasRestored(true)
  }, [])

  // Autosave every keystroke — same as DriveReady's own persistence, just
  // scoped to whichever profile is active instead of one global browser
  // key. Gated on hasRestored so this can't fire (with blank defaults)
  // before the restore effect above has had a chance to apply.
  useEffect(() => {
    if (!hasRestored) return
    const ok = saveToolInputs('house', {
      propertyType, isJointLoan, yourSharePct, shareMode, myIncome, coBorrowerIncome,
      personBCpfOutlay, personBCpfPrincipalOverride, personBCpfInterestOverride, personBMonthlyCpfServicing, cashProceedsSplitMode,
      purchasePrice, purchaseDate, cpfOutlay, loanTaken, mortgageRate, loanTenure,
      legalFeesAtPurchase, agentFeeAtPurchaseMode, agentFeeAtPurchaseRaw, sunkCost, monthlyCpfServicing,
      salePrice, saleDate, agentFeeAtSaleMode, agentFeeAtSaleRaw, legalFeesAtSale,
      outstandingOverride, totalInterestOverride, cpfPrincipalOverride, cpfInterestOverride, ssdOverride, calculated,
    })
    // Only flash "Saved" when the write actually landed — see tax/page.js.
    if (ok) {
      setSavedTick(t => t + 1)
    }
  }, [
    hasRestored, propertyType, isJointLoan, yourSharePct, shareMode, myIncome, coBorrowerIncome,
    personBCpfOutlay, personBCpfPrincipalOverride, personBCpfInterestOverride, personBMonthlyCpfServicing, cashProceedsSplitMode,
    purchasePrice, purchaseDate, cpfOutlay, loanTaken, mortgageRate, loanTenure,
    legalFeesAtPurchase, agentFeeAtPurchaseMode, agentFeeAtPurchaseRaw, sunkCost, monthlyCpfServicing,
    salePrice, saleDate, agentFeeAtSaleMode, agentFeeAtSaleRaw, legalFeesAtSale,
    outstandingOverride, totalInterestOverride, cpfPrincipalOverride, cpfInterestOverride, ssdOverride, calculated,
  ])

  useEffect(() => {
    if (savedTick === 0) return
    setJustSaved(true)
    const t = setTimeout(() => setJustSaved(false), 1400)
    return () => clearTimeout(t)
  }, [savedTick])

  const missing = [
    ...(num(purchasePrice) > 0 ? [] : [{ id: 'purchase-price', label: 'the price you paid' }]),
    ...(purchaseDate ? [] : [{ id: 'purchase-date', label: 'your purchase date' }]),
    ...(num(salePrice) > 0 ? [] : [{ id: 'sale-price', label: 'your sale price' }]),
    ...(!saleDate ? [{ id: 'sale-date', label: 'your sale date' }] : purchaseDate && saleDate <= purchaseDate ? [{ id: 'sale-date', label: 'a sale date after the day you bought' }] : []),
    ...(num(purchasePrice) > 0 && num(loanTaken) > num(purchasePrice) ? [{ id: 'loan-taken', label: 'a loan no bigger than the price you paid' }] : []),
  ]
  const isReady = missing.length === 0

  const resolveFee = (mode: string, raw: string|number|null|undefined, base: number) => mode === '1pct' ? base * 0.01 : mode === '2pct' ? base * 0.02 : num(raw)
  const agentFeesAtPurchase = resolveFee(agentFeeAtPurchaseMode, agentFeeAtPurchaseRaw, num(purchasePrice))
  const agentCommission = resolveFee(agentFeeAtSaleMode, agentFeeAtSaleRaw, num(salePrice))

  // Live preview, updates as you type — shown before you even hit Calculate,
  // since this is now derived rather than something you enter directly.
  const bsdAtPurchasePreview = calcBSD(num(purchasePrice))
  const cashOutlayPreview = num(purchasePrice) + bsdAtPurchasePreview + num(legalFeesAtPurchase) + agentFeesAtPurchase
    - num(loanTaken) - num(cpfOutlay)

  // When shareMode is 'income', your share is DERIVED from gross incomes
  // (MAS's actual joint-TDSR apportionment) instead of the directly-typed
  // yourSharePct — see resolveJointSharePct. 'manual' mode (the default)
  // is exactly today's behavior: yourSharePct as typed.
  const effectiveSharePct = shareMode === 'income'
    ? resolveJointSharePct('income', numSigned(myIncome), numSigned(coBorrowerIncome), null)
    : numSigned(yourSharePct)

  const result = calculated && isReady ? calcSale({
    propertyType,
    purchasePrice: num(purchasePrice), purchaseDate,
    legalFeesAtPurchase: num(legalFeesAtPurchase), agentFeesAtPurchase,
    cpfOutlay: num(cpfOutlay), monthlyCpfServicing: num(monthlyCpfServicing),
    personBMonthlyCpfServicing: isJointLoan ? num(personBMonthlyCpfServicing) : 0,
    loanTaken: num(loanTaken), mortgageRate: num(mortgageRate), loanTenure: num(loanTenure),
    sunkCost: num(sunkCost),
    salePrice: num(salePrice), saleDate,
    agentCommission, legalFeesAtSale: num(legalFeesAtSale),
    outstandingBalanceOverride: outstandingOverride !== '' ? num(outstandingOverride) : null,
    totalInterestPaidOverride: totalInterestOverride !== '' ? num(totalInterestOverride) : null,
    cpfPrincipalOverride: cpfPrincipalOverride !== '' ? num(cpfPrincipalOverride) : null,
    cpfAccruedInterestOverride: cpfInterestOverride !== '' ? num(cpfInterestOverride) : null,
    ssdOverride: ssdOverride !== '' ? num(ssdOverride) : null,
    yourSharePct: isJointLoan ? effectiveSharePct : 100,
    personBCpfOutlay: isJointLoan ? num(personBCpfOutlay) : 0,
    personBCpfPrincipalOverride: isJointLoan && personBCpfPrincipalOverride !== '' ? num(personBCpfPrincipalOverride) : null,
    personBCpfAccruedInterestOverride: isJointLoan && personBCpfInterestOverride !== '' ? num(personBCpfInterestOverride) : null,
    cashProceedsSplitMode: isJointLoan ? cashProceedsSplitMode : 'share',
  }) : null

  const handleCalc = () => { setCalculated(true); setCalcTick(t => t + 1); reveal() }

  // This sale as a `house` slot: its proceeds, which RetireWell can offer,
  // and the home itself, for MyLedger. houseSlotForSale decides how much of
  // it is saved.
  const saleValues = (() => {
    if (!result) return null
    // For a joint loan, hand off YOUR share — RetireWell/MyLedger need
    // what actually counts against your own finances, not the full
    // household figures. propertyValue is scaled the same way as
    // outstandingBalance so MyLedger's (value − balance) equity math
    // comes out as YOUR share of equity, not your share of the debt
    // against the full household asset. salePrice stays the real,
    // full transaction price — it's describing the sale itself, not
    // your net worth. The CPF refund is your own, not scaled: a co-owner's
    // goes back to their CPF, not yours. Reuses
    // result.yourSharePct (already clamped to [0,100] inside calcSale)
    // rather than re-deriving it from the raw input here — recomputing
    // it separately would disagree with the already-clamped
    // yourOutstandingBalance/yourMonthlyInstalment above whenever the
    // typed share is out of range (e.g. "150").
    const share = result.yourSharePct / 100
    // Short of the full refund, less goes back to CPF; no cash comes out.
    const short = Math.min(0, result.yourCashProceeds)
    return {
      cashProceeds: Math.max(0, result.yourCashProceeds),
      totalCPFRefund: Math.max(0, result.personATotalCPFRefund + short),
      salePrice: result.salePrice,
      saleDate,
      outstandingBalance: result.yourOutstandingBalance,
      rate: num(mortgageRate),
      tenureRemaining: Math.max(0, num(loanTenure) - result.yearsHeld),
      monthlyInstalment: result.yourMonthlyInstalment,
      propertyValue: result.salePrice * share,
      propertyType,
      cpfServicing: monthlyCpfServicing !== '' ? num(monthlyCpfServicing) : null,
    }
  })()

  // Stored locally only, same "no server" guarantee as the rest of this tool.
  useEffect(() => {
    if (!saleValues) return
    if (skipHandoff.current) { skipHandoff.current = false; return }
    saveHouseNumbers(houseSlotForSale(loadSlot('house'), saleValues))
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed off result's own primitive fields, not `saleValues` itself (a new object every render, which would re-save on every keystroke instead of only when these actually change)
  }, [
    result?.yourSharePct, result?.yourCashProceeds, result?.personATotalCPFRefund, result?.salePrice,
    result?.yourOutstandingBalance, result?.yearsHeld, result?.yourMonthlyInstalment,
    saleDate, mortgageRate, loanTenure, propertyType, monthlyCpfServicing, calcTick,
  ])

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: C.fontBody }}>
      <ShellHeader title="HouseMuch" links={[{ href: '/house/afford', label: 'How much can I buy?' }, { href: '/house/the-math', label: 'The Math' }]} />

      <ToolHero
        eyebrow="Singapore Property Profit/Loss Calculator"
        title="What did this house really make you?"
        lede="Sale price minus purchase price is a myth. I'll show you the real number, CPF and all."
        badges={['CPF accrued interest, done right', 'BSD/SSD auto-computed']}
      />

      <ToolDisclaimer>
        Educational tool only · Not financial or legal advice · Not affiliated with HDB, CPF Board, or IRAS · <RatesChecked mathRoute="/house/the-math" />
      </ToolDisclaimer>

      <div className="tool-body">
        <div className="tool-card">

          <FormNote restored={restoredFromSave} filled={filled} />

          <div style={{ marginBottom: 8 }}>
            <div id="property-type-label" style={{ display: 'block', fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 10 }}>Property type</div>
            <Segmented
              labelledBy="property-type-label"
              value={propertyType}
              onChange={(v: SetStateAction<string>) => { setPropertyType(v); setCalculated(false) }}
              options={[{ value: 'hdb', label: 'HDB' }, { value: 'private', label: 'Private' }]}
            />
            <p style={{ marginTop: 8, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
              {propertyType === 'hdb'
                ? 'HDB flats have a 5-year Minimum Occupation Period before you can sell. No Seller\'s Stamp Duty applies. If you received a CPF Housing Grant, fold it into "CPF used at purchase" below. It\'s refunded the same way as any other CPF principal.'
                : 'Private property may owe Seller\'s Stamp Duty if sold within 4 years of purchase (3 years if you bought before 4 Jul 2025).'}
            </p>
          </div>

          <SectionDivider label="The house you're selling" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MoneyInput id="purchase-price" label="Purchase price" value={purchasePrice} onChange={(e: any) => setPurchasePrice(e.target.value)} />
            <DateInput id="purchase-date" label="Purchase date" value={purchaseDate} onChange={(e: any) => setPurchaseDate(e.target.value)} />
            <MoneyInput id="cpf-outlay" label={isJointLoan ? "Person A's CPF used at purchase" : 'CPF used at purchase'} hint="The full amount withdrawn at the time of purchase: down payment plus any fees paid via CPF (stamp duty, legal, valuation). CPF that pays your monthly instalments goes in its own field below" value={cpfOutlay} onChange={(e: any) => setCpfOutlay(e.target.value)} />
            <MoneyInput id="loan-taken" label="Loan taken" value={loanTaken} onChange={(e: any) => setLoanTaken(e.target.value)} />
            <MoneyInput
              id="monthly-cpf-servicing" label={isJointLoan ? "Person A's instalments paid from CPF, per month" : 'Instalments paid from CPF, per month'} hint="The average since you bought. It goes back to your CPF when you sell, with interest, so it lowers the cash you get. Leave blank if you pay in cash."
              value={monthlyCpfServicing} onChange={(e: any) => setMonthlyCpfServicing(e.target.value)}
            />
          </div>

          <div style={{ marginTop: 16 }}>
            <button
              type="button" onClick={() => setIsJointLoan(j => !j)} aria-pressed={isJointLoan}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px',
                background: isJointLoan ? C.accentBg : C.bg, border: `1.5px solid ${isJointLoan ? C.accent : C.border}`,
                borderRadius: 100, cursor: 'pointer', fontSize: C.xs, fontWeight: 700,
                color: isJointLoan ? C.accent : C.muted, fontFamily: C.fontBody,
              }}
            >
              {isJointLoan ? '✓ ' : ''} This is a joint loan
            </button>
            {isJointLoan && (
              <div style={{ marginTop: 12, maxWidth: 320 }}>
                <div id="joint-share-label" style={{ fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 7 }}>Your share</div>
                <Segmented
                  labelledBy="joint-share-label"
                  value={shareMode === 'income' ? 'income' : (yourSharePct === '50' ? '50' : 'custom')}
                  onChange={(v: string) => {
                    if (v === 'income') { setShareMode('income'); return }
                    setShareMode('manual')
                    setYourSharePct(v === '50' ? '50' : (yourSharePct === '50' ? '60' : yourSharePct))
                  }}
                  options={[{ value: '50', label: '50 / 50' }, { value: 'custom', label: 'Custom' }, { value: 'income', label: 'By income' }]}
                />
                {shareMode === 'manual' && yourSharePct !== '50' && (
                  <div style={{ marginTop: 10, maxWidth: 160 }}>
                    <PercentInput id="your-share-pct" label="Your share" value={yourSharePct} onChange={(e: any) => setYourSharePct(e.target.value)} />
                  </div>
                )}
                {shareMode === 'income' && (
                  <div style={{ marginTop: 10 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
                      <MoneyInput id="my-income" label="Your monthly gross income" value={myIncome} onChange={(e: any) => setMyIncome(e.target.value)} />
                      <MoneyInput id="co-borrower-income" label="Co-borrower's monthly gross income" value={coBorrowerIncome} onChange={(e: any) => setCoBorrowerIncome(e.target.value)} />
                    </div>
                    {(numSigned(myIncome) + numSigned(coBorrowerIncome)) > 0 && (
                      <p style={{ marginTop: 8, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
                        Your share: <strong style={{ color: C.accent, fontFamily: C.fontMono }}>{effectiveSharePct.toFixed(1)}%</strong>: your income ÷ combined income, the same apportionment a bank uses on a joint TDSR assessment.
                      </p>
                    )}
                  </div>
                )}
                {shareMode === 'manual' && yourSharePct === '' ? (
                  <p style={{ marginTop: 6, fontSize: C.xs, color: C.redText, lineHeight: 1.5 }}>
                    Empty is treated as a 0% share, so your cash and profit/loss figures below will come out as zero until you enter a number.
                  </p>
                ) : shareMode === 'manual' && (numSigned(yourSharePct) < 0 || numSigned(yourSharePct) > 100) && (
                  <p style={{ marginTop: 6, fontSize: C.xs, color: C.redText, lineHeight: 1.5 }}>
                    A share has to be between 0% and 100%, so this will be treated as {numSigned(yourSharePct) > 100 ? '100%' : '0%'}.
                  </p>
                )}
                <p style={{ marginTop: 8, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
                  Purchase price, loan, and stamp duty above should still be the real, full figures for the property. This only scales the profit/loss and cash figures below down to your share. Each of you tracks your own CPF below; on sale, it&apos;s refunded to each of you first, then what&apos;s left is split (see below).
                </p>
                <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
                  <div style={{ fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 10 }}>Person B&apos;s CPF</div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                    <MoneyInput id="person-b-cpf-outlay" label="Person B's CPF used at purchase" hint="Their own CPF withdrawn at purchase: down payment plus any fees paid via their CPF. Leave blank if only you used CPF." value={personBCpfOutlay} onChange={(e: any) => setPersonBCpfOutlay(e.target.value)} />
                    <MoneyInput id="person-b-cpf-interest-known" label="Person B's CPF accrued interest today" hint="Optional, from their CPF portal's Property panel. Leave blank to estimate." value={personBCpfInterestOverride} onChange={(e: any) => setPersonBCpfInterestOverride(e.target.value)} />
                    <MoneyInput id="person-b-monthly-cpf" label="Person B's instalments paid from CPF, per month" hint="The average since you bought." value={personBMonthlyCpfServicing} onChange={(e: any) => setPersonBMonthlyCpfServicing(e.target.value)} />
                  </div>
                </div>
                <div style={{ marginTop: 18, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
                  <div id="cash-split-label" style={{ fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 7 }}>Split the cash proceeds by</div>
                  <Segmented
                    labelledBy="cash-split-label"
                    value={cashProceedsSplitMode}
                    onChange={setCashProceedsSplitMode}
                    options={[{ value: 'share', label: 'Ownership share' }, { value: 'outlay', label: 'Cash outlay at purchase' }]}
                  />
                  <p style={{ marginTop: 8, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
                    {cashProceedsSplitMode === 'outlay'
                      ? "CPF is refunded to each of you first, then what's left is split by how much cash each of you actually put in at purchase, not your ownership share."
                      : "CPF is refunded to each of you first, then what's left is split by your ownership share above."}
                  </p>
                </div>
              </div>
            )}
          </div>

          {(num(purchasePrice) > 0 && (num(loanTaken) > 0 || num(cpfOutlay) > 0)) && (
            <div style={{ marginTop: 14, padding: '11px 14px', background: C.bg, border: `1px dashed ${C.border}`, borderRadius: C.r, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 6 }}>
              <span style={{ fontSize: C.xs, color: C.muted }}>
                Cash outlay, worked out from the above (incl. auto-computed BSD of {SGD(bsdAtPurchasePreview)})
              </span>
              <span style={{ fontFamily: C.fontMono, fontSize: C.base, fontWeight: 600, color: cashOutlayPreview < 0 ? C.redText : C.text }}>
                {SGD(cashOutlayPreview)}
              </span>
            </div>
          )}
          {num(purchasePrice) > 0 && num(loanTaken) + num(cpfOutlay) > 0 && cashOutlayPreview < 0 && (
            <p style={{ marginTop: 6, fontSize: C.xs, color: C.redText, lineHeight: 1.5 }}>
              That&apos;s negative: your loan + CPF add up to more than the price and fees combined. Double check those figures.
            </p>
          )}

          <SectionDivider label="Selling it" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MoneyInput id="sale-price" label="Sale price" value={salePrice} onChange={(e: any) => setSalePrice(e.target.value)} />
            <DateInput id="sale-date" label="Sale date" hint="Or your expected date" value={saleDate} onChange={(e: any) => setSaleDate(e.target.value)} />
          </div>

          <MoreDetail
            title="Loan terms, fees and renovation"
            fields={[
              { name: 'CPF accrued interest', changed: cpfInterestOverride !== '' },
              { name: 'mortgage rate', changed: differs(mortgageRate, 2.6), assume: 'a 2.6% mortgage' },
              { name: 'loan tenure', changed: differs(loanTenure, 25), assume: 'a 25-year loan' },
              { name: 'selling agent commission', changed: agentFeeAtSaleMode !== '1pct', assume: '1% to your selling agent' },
              { name: 'other fees', changed: hasAmount(legalFeesAtPurchase) || hasAmount(legalFeesAtSale) || agentFeesAtPurchase > 0, assume: 'no legal or buying-agent fees' },
              { name: 'renovation', changed: hasAmount(sunkCost), assume: 'no renovation' },
            ]}
          >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MoneyInput
              id="cpf-interest-known" label={isJointLoan ? "Person A's CPF accrued interest today" : 'CPF accrued interest today'} hint="Optional. Your CPF portal's Property panel shows this live, right now, regardless of when you bought. Leave blank to estimate."
              value={cpfInterestOverride} onChange={(e: any) => setCpfInterestOverride(e.target.value)}
            />
            <PercentInput id="mortgage-rate" label="Mortgage rate (p.a.)" value={mortgageRate} onChange={(e: any) => setMortgageRate(e.target.value)} />
            <NumberInput id="loan-tenure" label="Loan tenure" value={loanTenure} onChange={(e: any) => setLoanTenure(e.target.value)} suffix="years" />
            <MoneyInput id="legal-fees-purchase" label="Legal fees at purchase" value={legalFeesAtPurchase} onChange={(e: any) => setLegalFeesAtPurchase(e.target.value)} />
            <FeeInput
              id="agent-fees-purchase" label="Agent fees at purchase" hint="Often S$0, since buyers don't usually pay an agent in SG"
              base={num(purchasePrice)} mode={agentFeeAtPurchaseMode} onModeChange={setAgentFeeAtPurchaseMode}
              value={agentFeeAtPurchaseRaw} onChange={(e: any) => setAgentFeeAtPurchaseRaw(e.target.value)}
            />
            <MoneyInput id="sunk-cost" label="Renovation / sunk costs" hint="Optional" value={sunkCost} onChange={(e: any) => setSunkCost(e.target.value)} />
            <FeeInput
              id="agent-commission" label="Selling agent commission" hint="Typically 1–2% of sale price"
              base={num(salePrice)} mode={agentFeeAtSaleMode} onModeChange={setAgentFeeAtSaleMode}
              value={agentFeeAtSaleRaw} onChange={(e: any) => setAgentFeeAtSaleRaw(e.target.value)}
            />
            <MoneyInput id="legal-fees-sale" label="Legal fees at sale" value={legalFeesAtSale} onChange={(e: any) => setLegalFeesAtSale(e.target.value)} />
          </div>
          </MoreDetail>

          <div style={{ marginTop: 24 }}>
            <CalcButton missing={missing} onCalc={handleCalc}>Calculate my true profit/loss</CalcButton>
          </div>
          <AutosaveIndicator justSaved={justSaved} C={C} />
        </div>

        <div ref={resultsRef} tabIndex={-1} className="result-anchor" role="region" aria-label="Your answer">
        {result && (
          <>
            <SaleResults
              result={result}
              outstandingOverride={outstandingOverride} onOutstandingOverride={(e: any) => setOutstandingOverride(e.target.value)}
              totalInterestOverride={totalInterestOverride} onTotalInterestOverride={(e: any) => setTotalInterestOverride(e.target.value)}
              cpfPrincipalOverride={cpfPrincipalOverride} onCpfPrincipalOverride={(e: any) => setCpfPrincipalOverride(e.target.value)}
              cpfInterestOverride={cpfInterestOverride} onCpfInterestOverride={(e: any) => setCpfInterestOverride(e.target.value)}
              ssdOverride={ssdOverride} onSsdOverride={(e: any) => setSsdOverride(e.target.value)}
              personBCpfPrincipalOverride={personBCpfPrincipalOverride} onPersonBCpfPrincipalOverride={(e: any) => setPersonBCpfPrincipalOverride(e.target.value)}
              personBCpfInterestOverride={personBCpfInterestOverride} onPersonBCpfInterestOverride={(e: any) => setPersonBCpfInterestOverride(e.target.value)}
            />

            {saleValues && <OwnHomeCard values={saleValues} />}

            <div style={{ marginTop: 32, background: C.surface, border: `1px solid ${C.border}`, borderRadius: C.rXL, padding: '4px 24px', boxShadow: C.shadow }}>
              <ExploreSection title="Already have a next home in mind?" defaultOpen={false}>
                <NextPurchase saleResult={result} />
              </ExploreSection>
            </div>
          </>
        )}
        </div>
      </div>
    </div>
  )
}
