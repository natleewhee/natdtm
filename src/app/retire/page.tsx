'use client'

import { useEffect, useRef, useState, type SetStateAction } from 'react'
import { C } from '@/lib/shared/theme'
import { SGD, parseMoney } from '@/lib/shared/money'
import { calcRetirement } from '@/lib/retire/calc'
import { monthlyCpfContribution, CPF_OW_CEILING } from '@/lib/retire/cpf'
import { projectSrsBalance, compareSrsWithdrawalPlans, SRS_RETIREMENT_AGE } from '@/lib/retire/srs'
import { needsOwnerCheck } from '@/lib/drive/owned'
import { loadMyNumbers, saveRetireNumbers, saveToolInputs, loadToolInputs } from '@/lib/shared/profile'
import { MoneyInput, PercentInput, NumberInput, SelectInput, SectionDivider, Segmented } from '@/components/shared/inputs'
import RetireResults from '@/components/retire/Results'
import ShellHeader from '@/components/shared/ShellHeader'
import RatesChecked from '@/components/shared/RatesChecked'
import ToolHero from '@/components/shared/ToolHero'
import ToolDisclaimer from '@/components/shared/ToolDisclaimer'
import FormNote from '@/components/shared/FormNote'
import Button from '@/components/shared/Button'
import { knownBasics, orKnown } from '@/lib/shared/basics'
import { DEFAULT_MORTGAGE } from '@/lib/shared/onboarding'
import MoreDetail from '@/components/shared/MoreDetail'
import { hasAmount, differs } from '@/lib/shared/moreDetail'
import CalcButton from '@/components/shared/CalcButton'
import { useRevealResult } from '@/components/shared/useRevealResult'
import AutosaveIndicator from '@/components/shared/AutosaveIndicator'

const num = parseMoney

export default function RetireWellPage() {
  const [currentAge, setCurrentAge] = useState('')
  const [retirementAge, setRetirementAge] = useState('65')
  const [lifeExpectancy, setLifeExpectancy] = useState('95')
  const [cpfLifeStartAge, setCpfLifeStartAge] = useState('65')

  const [residency, setResidency] = useState('citizen')
  const [salary, setSalary] = useState('')
  const [salaryGrowthRate, setSalaryGrowthRate] = useState('3.0')
  const [annualBonus, setAnnualBonus] = useState('')
  const [startingOA, setStartingOA] = useState('')
  const [startingSA, setStartingSA] = useState('')
  const [startingMA, setStartingMA] = useState('')

  const [hasHousingDraw, setHasHousingDraw] = useState(false)
  const [housingOaMonthly, setHousingOaMonthly] = useState('')
  const [housingOaUntilAge, setHousingOaUntilAge] = useState('')

  const [hasRstu, setHasRstu] = useState(false)
  const [rstuAmount, setRstuAmount] = useState('')
  const [rstuFrequency, setRstuFrequency] = useState('monthly')

  const [investmentStart, setInvestmentStart] = useState('')
  const [investmentMonthly, setInvestmentMonthly] = useState('')
  const [investmentReturn, setInvestmentReturn] = useState('3.0')

  const [hasSrs, setHasSrs] = useState(false)
  const [srsBalance, setSrsBalance] = useState('')
  const [srsMonthly, setSrsMonthly] = useState('')

  const [desiredMonthlyWithdrawal, setDesiredMonthlyWithdrawal] = useState('')
  const [inflationRate, setInflationRate] = useState('2.5')
  const [swr, setSwr] = useState('3')

  const [calculated, setCalculated] = useState(false)
  // Results come back with the page, but only a press or an edit counts as a
  // fresh check: re-saving on load would reset "Checked 3 months ago".
  const skipHandoff = useRef(false)
  const [calcTick, setCalcTick] = useState(0)
  const { ref: resultsRef, reveal } = useRevealResult()

  const [houseNumbers, setHouseNumbers] = useState<any>(null)
  const [driveNumbers, setDriveNumbers] = useState<any>(null)
  // Sale proceeds counted on top of the balances below, as a what-if. Never
  // mixed into the fields: those are what you have, and net worth already
  // counts the home that would be sold.
  const [sale, setSale] = useState<{ cash: number, cpf: number } | null>(null)
  const [houseDismissed, setHouseDismissed] = useState(false)

  // Pull in whatever HouseMuch/DriveReady last saved locally (nothing is
  // sent anywhere) so this page can offer them as an editable starting
  // point instead of asking for the same numbers twice.
  useEffect(() => {
    const { house, drive } = loadMyNumbers()
    // Only a real sale has something to hand over. A home added in setup has
    // no proceeds, and "using" it would wipe the balances below with zeros.
    setHouseNumbers(house && (house.cashProceeds > 0 || house.totalCPFRefund > 0) ? house : null)
    setDriveNumbers(drive?.monthlyInstalment > 0 && !needsOwnerCheck(drive) ? drive : null)
  }, [])

  const applyHouseNumbers = () => {
    if (!houseNumbers) return
    setSale({ cash: Math.round(houseNumbers.cashProceeds), cpf: Math.round(houseNumbers.totalCPFRefund) })
  }

  const [restoredFromSave, setRestoredFromSave] = useState(false)
  const [filled, setFilled] = useState(false)
  // The home loan CPF is already paying, when it was filled in rather than typed.
  const [homeDraw, setHomeDraw] = useState<{ monthly: string, years: number } | null>(null)
  const [spendFromNow, setSpendFromNow] = useState('')
  const [hasRestored, setHasRestored] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  // Increments on every autosave — see the matching comment in
  // src/app/house/page.tsx for why a plain boolean isn't enough to keep
  // "Saved ✓" showing continuously through a fast typing burst.
  const [savedTick, setSavedTick] = useState(0)

  useEffect(() => {
    const saved = loadToolInputs('retire')
    const known = knownBasics(loadMyNumbers())
    setResidency(saved?.residency ?? (known.residency || 'citizen'))
    if (saved) {
      setCurrentAge(saved.currentAge ?? '')
      setRetirementAge(saved.retirementAge ?? '65')
      setLifeExpectancy(saved.lifeExpectancy ?? '95')
      setCpfLifeStartAge(saved.cpfLifeStartAge ?? '65')
      setSalary(saved.salary ?? '')
      setSalaryGrowthRate(saved.salaryGrowthRate ?? '3.0')
      setAnnualBonus(saved.annualBonus ?? '')
      setStartingOA(saved.startingOA ?? '')
      setStartingSA(saved.startingSA ?? '')
      setStartingMA(saved.startingMA ?? '')
      setHasHousingDraw(!!saved.hasHousingDraw)
      setHousingOaMonthly(saved.housingOaMonthly ?? '')
      setHousingOaUntilAge(saved.housingOaUntilAge ?? '')
      setSale(saved.sale ?? null)
      setHasRstu(!!saved.hasRstu)
      setRstuAmount(saved.rstuAmount ?? '')
      setRstuFrequency(saved.rstuFrequency ?? 'monthly')
      setInvestmentStart(saved.investmentStart ?? '')
      setInvestmentMonthly(saved.investmentMonthly ?? '')
      setInvestmentReturn(saved.investmentReturn ?? '3.0')
      setHasSrs(!!saved.hasSrs)
      setSrsBalance(saved.srsBalance ?? '')
      setSrsMonthly(saved.srsMonthly ?? '')
      setDesiredMonthlyWithdrawal(saved.desiredMonthlyWithdrawal ?? '')
      setInflationRate(saved.inflationRate ?? '2.5')
      setSwr(saved.swr ?? '3')
      if (saved.calculated) { skipHandoff.current = true; setCalculated(true) }
      setRestoredFromSave(true)
    }
    // Blanks only: what you typed here always wins.
    setCurrentAge((v) => orKnown(v, known.age))
    setSalary((v) => orKnown(v, known.monthlySalary))
    setAnnualBonus((v) => orKnown(v, known.annualBonus))
    // CPF already paying the home loan can't also pay for retirement. Only when
    // nothing was entered here: an amount with the switch off was your choice.
    if (known.housingCpf && known.residency !== 'foreigner' && !saved?.hasHousingDraw && !saved?.housingOaMonthly) {
      const years = num(known.housingCpfYears) || DEFAULT_MORTGAGE.remainingYears
      const age = num(saved?.currentAge) || num(known.age)
      setHasHousingDraw(true)
      setHousingOaMonthly(known.housingCpf)
      if (age > 0) setHousingOaUntilAge(String(age + years))
      else setHomeDraw({ monthly: known.housingCpf, years })
    }
    // A retirement budget from MyLedger's planner beats today's spending.
    setDesiredMonthlyWithdrawal((v) => orKnown(v, known.retirementSpend || known.monthlySpend))
    setSpendFromNow(known.retirementSpend ? '' : known.monthlySpend)
    // MyLedger's retirement age and plan-until age, when RetireWell has none saved.
    if (!saved?.retirementAge && known.retirementAge) setRetirementAge(known.retirementAge)
    if (!saved?.lifeExpectancy && known.planUntilAge) setLifeExpectancy(known.planUntilAge)
    setFilled((!saved?.currentAge && !!known.age) || (!saved?.salary && !!known.monthlySalary))
    setHasRestored(true)
  }, [])

  // Autosave every keystroke, same as DriveReady's own persistence, just
  // scoped to whichever profile is active.
  useEffect(() => {
    if (!hasRestored) return
    const ok = saveToolInputs('retire', {
      currentAge, retirementAge, lifeExpectancy, cpfLifeStartAge, residency,
      salary, salaryGrowthRate, annualBonus, startingOA, startingSA, startingMA,
      hasHousingDraw, housingOaMonthly, housingOaUntilAge,
      hasRstu, rstuAmount, rstuFrequency,
      investmentStart, investmentMonthly, investmentReturn,
      hasSrs, srsBalance, srsMonthly,
      // Filled in from today's spending, not a plan: saved blank so it follows
      // that figure, and so MyLedger doesn't take it for a retirement budget.
      desiredMonthlyWithdrawal: spendFromNow !== '' && desiredMonthlyWithdrawal === spendFromNow ? '' : desiredMonthlyWithdrawal,
      inflationRate, swr, calculated, sale,
    })
    // Only flash "Saved" when the write actually landed — see tax/page.js.
    if (ok) {
      setSavedTick(t => t + 1)
    }
  }, [
    hasRestored, currentAge, retirementAge, lifeExpectancy, cpfLifeStartAge, residency,
    salary, salaryGrowthRate, annualBonus, startingOA, startingSA, startingMA,
    hasHousingDraw, housingOaMonthly, housingOaUntilAge,
    hasRstu, rstuAmount, rstuFrequency,
    investmentStart, investmentMonthly, investmentReturn,
    hasSrs, srsBalance, srsMonthly,
    desiredMonthlyWithdrawal, spendFromNow, inflationRate, swr, calculated, sale,
  ])

  useEffect(() => {
    if (savedTick === 0) return
    setJustSaved(true)
    const t = setTimeout(() => setJustSaved(false), 1400)
    return () => clearTimeout(t)
  }, [savedTick])

  // Before Jan 2027 the sale replaced these two fields, so a form saved then already holds it.
  const saleTypedIn = !!houseNumbers && num(investmentStart) > 0 && num(investmentStart) === Math.round(houseNumbers.cashProceeds) && num(startingOA) === Math.round(houseNumbers.totalCPFRefund)

  const missing = [
    ...(num(currentAge) > 0 ? [] : [{ id: 'current-age', label: 'your age' }]),
    ...(num(retirementAge) > num(currentAge) ? [] : [{ id: 'retirement-age', label: 'a later retirement age' }]),
    ...(num(desiredMonthlyWithdrawal) > 0 ? [] : [{ id: 'desired-withdrawal', label: 'what you want to spend a month' }]),
  ]
  const isReady = missing.length === 0

  // Live preview of this month's CPF split, shown as soon as age + salary
  // are entered — no need to hit Calculate first.
  const isForeigner = residency === 'foreigner'
  const cpfPreview = !isForeigner && num(currentAge) > 0 && num(salary) > 0 ? monthlyCpfContribution(num(salary), num(currentAge)) : null
  const salaryIsCapped = num(salary) > CPF_OW_CEILING

  const result = calculated && isReady ? calcRetirement({
    currentAge: num(currentAge), retirementAge: num(retirementAge), lifeExpectancy: num(lifeExpectancy) || 95, cpfLifeStartAge: num(cpfLifeStartAge) || 65, isForeigner,
    salary: num(salary), salaryGrowthRate: num(salaryGrowthRate), annualBonus: num(annualBonus),
    startingOA: num(startingOA) + (sale?.cpf ?? 0), startingSA: num(startingSA), startingMA: num(startingMA),
    // A sold home has no instalment left for CPF to pay.
    housingOaMonthly: hasHousingDraw && !sale ? num(housingOaMonthly) : 0,
    housingOaUntilAge: !hasHousingDraw ? null : housingOaUntilAge !== '' ? num(housingOaUntilAge)
      : homeDraw?.monthly === housingOaMonthly ? num(currentAge) + homeDraw.years : null,
    rstuAmount: hasRstu ? num(rstuAmount) : 0, rstuFrequency,
    investmentStart: num(investmentStart) + (sale?.cash ?? 0), investmentMonthly: num(investmentMonthly), investmentReturn: num(investmentReturn),
    desiredMonthlyWithdrawal: num(desiredMonthlyWithdrawal), inflationRate: num(inflationRate), swr: num(swr),
  }) : null

  // SRS withdrawal-side modeling — additive to the main accumulation/
  // depletion engine above, not folded into it, since SRS has its own
  // withdrawal rules entirely distinct from the money-market investment
  // balance that engine already tracks. Years to retirement here uses
  // SRS_RETIREMENT_AGE (the statutory age that unlocks penalty-free
  // withdrawal), not your chosen retirementAge above — those two ages
  // can differ (e.g. retiring at 55 doesn't unlock SRS at 55).
  const srsResult = calculated && isReady && hasSrs ? (() => {
    const yearsToSrsAge = Math.max(0, SRS_RETIREMENT_AGE - num(currentAge))
    const balanceAtRetirement = projectSrsBalance({
      startBalance: num(srsBalance), monthlyContribution: num(srsMonthly),
      annualReturnPct: num(investmentReturn), yearsToRetirement: yearsToSrsAge,
    })
    // CPF LIFE payouts are not taxable in Singapore, so they're never
    // stacked into otherTaxableIncome here — only genuinely taxable
    // retirement income (rental, part-time work, etc.) would belong,
    // and this tool doesn't currently collect that, so it defaults to 0.
    const plans = compareSrsWithdrawalPlans(balanceAtRetirement, 0, [1, 5, 10])
    return { balanceAtRetirement, plans, yearsToSrsAge }
  })() : null

  const handleCalc = () => { setCalculated(true); setCalcTick(t => t + 1); reveal() }

  // Hand off this month's CPF balances/investments/salary so MyLedger can
  // use them as a baseline module — stored locally only. See
  // src/lib/shared/profile.ts.
  useEffect(() => {
    if (!result) return
    if (skipHandoff.current) { skipHandoff.current = false; return }
    saveRetireNumbers({
      salary: num(salary),
      oaBalance: num(startingOA), saBalance: num(startingSA), maBalance: num(startingMA),
      investmentBalance: num(investmentStart),
      monthlyContribution: num(investmentMonthly),
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed off `calculated` (whether result exists at all), not `result` itself (a new object every render, which would re-save on every keystroke); nothing else in the body reads a result field
  }, [calculated, salary, startingOA, startingSA, startingMA, investmentStart, investmentMonthly, calcTick])

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: C.fontBody }}>
      <ShellHeader title="RetireWell" links={[{ href: '/retire/the-math', label: 'The Math' }]} />

      <ToolHero
        eyebrow="Singapore Retirement Readiness Calculator"
        title="Will you actually have enough?"
        lede="CPF projected properly, your investments stress-tested. Not a rule of thumb."
        badges={['CPF contribution rates modeled', 'Depletion-tested, not just the 3% rule']}
      />

      <ToolDisclaimer>
        Educational tool only · Not financial advice · Not affiliated with CPF Board or MAS · <RatesChecked mathRoute="/retire/the-math" />
      </ToolDisclaimer>

      <div className="tool-body">
        {houseNumbers && !sale && !houseDismissed && !saleTypedIn && (
          <div style={{ background: C.accentBg, border: `1px solid ${C.accent}55`, borderRadius: C.rL, padding: '14px 18px', marginBottom: 20, display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontSize: C.sm, fontWeight: 700, color: C.accent }}>
                Found numbers from your HouseMuch sale{houseNumbers.saleDate ? ` on ${houseNumbers.saleDate}` : ''}
              </div>
              <div style={{ fontSize: C.xs, color: C.muted, marginTop: 3, lineHeight: 1.5 }}>
                See retirement as if you had sold: {SGD(houseNumbers.cashProceeds)} cash is added to your portfolio and {SGD(houseNumbers.totalCPFRefund)} CPF refund to your Ordinary Account. You can undo it.
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', minWidth: 0 }}>
              <Button variant="accent" onClick={applyHouseNumbers}>Use these numbers</Button>
              <Button variant="outline" onClick={() => setHouseDismissed(true)}>Dismiss</Button>
            </div>
          </div>
        )}
        {sale && (
          <div style={{ fontSize: C.xs, color: C.muted, marginBottom: 12 }}>
            As if you had sold: your answer also counts {SGD(sale.cash)} cash and {SGD(sale.cpf)} CPF from your HouseMuch sale, and no CPF going to that home loan. The fields below and your net worth stay as they are. <button type="button" onClick={() => setSale(null)} style={{ background: 'none', border: 'none', padding: 0, color: C.accent, fontWeight: 600, cursor: 'pointer', fontSize: C.xs, fontFamily: C.fontBody }}>Take the sale out</button>
          </div>
        )}

        <div className="tool-card">

          <FormNote restored={restoredFromSave} filled={filled} />

          <SectionDivider label="You" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <NumberInput id="current-age" label="Current age" value={currentAge} onChange={(e: any) => setCurrentAge(e.target.value)} />
            <NumberInput id="retirement-age" label="Envisioned retirement age" value={retirementAge} onChange={(e: any) => setRetirementAge(e.target.value)} />
            <MoneyInput id="salary" label="Monthly salary" value={salary} onChange={(e: any) => setSalary(e.target.value)} />
            <MoneyInput id="desired-withdrawal" label="Desired monthly withdrawal" hint={spendFromNow !== '' && desiredMonthlyWithdrawal === spendFromNow ? 'What you spend now, excluding loans. In today\'s dollars; I\'ll add inflation' : 'In today\'s dollars. I\'ll add inflation'} value={desiredMonthlyWithdrawal} onChange={(e: any) => setDesiredMonthlyWithdrawal(e.target.value)} />
          </div>

          {cpfPreview && (
            <div style={{ marginTop: 14, padding: '11px 14px', background: C.bg, border: `1px dashed ${C.border}`, borderRadius: C.r }}>
              <div style={{ fontSize: C.xs, color: C.muted, marginBottom: 6 }}>
                At age {currentAge} on this salary{salaryIsCapped ? ` (capped at ${SGD(CPF_OW_CEILING)} for CPF)` : ''}, your monthly CPF contribution is:
              </div>
              <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', fontFamily: C.fontMono, fontSize: C.sm }}>
                <span style={{ color: C.text, fontWeight: 700 }}>{SGD(cpfPreview.total)} total</span>
                <span style={{ color: C.muted }}>OA {SGD(cpfPreview.oa)}</span>
                <span style={{ color: C.muted }}>SA {SGD(cpfPreview.sa)}</span>
                <span style={{ color: C.muted }}>MA {SGD(cpfPreview.ma)}</span>
              </div>
            </div>
          )}

          <SectionDivider label="What you have so far" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MoneyInput id="starting-oa" label="Current CPF Ordinary Account" value={startingOA} onChange={(e: any) => setStartingOA(e.target.value)} />
            <MoneyInput id="starting-sa" label="Current CPF Special Account" value={startingSA} onChange={(e: any) => setStartingSA(e.target.value)} />
            <MoneyInput id="investment-start" label="Current portfolio value" hint="Money you have invested outside CPF" value={investmentStart} onChange={(e: any) => setInvestmentStart(e.target.value)} />
            <MoneyInput id="investment-monthly" label="Monthly contribution" hint="What you invest each month" value={investmentMonthly} onChange={(e: any) => setInvestmentMonthly(e.target.value)} />
          </div>
          <p style={{ marginTop: 10, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
            Leave a box blank if you have none. Blank counts as S$0. Your plan is checked against investments plus CPF Ordinary and Special Account; MediSave is left out because it&apos;s for healthcare.
          </p>

          {driveNumbers && (
            <p style={{ marginTop: 10, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
              From your car{driveNumbers.carLabel ? `, the ${driveNumbers.carLabel}` : ''}: you&apos;re committing {SGD(driveNumbers.monthlyInstalment)}/month to a car loan.
              {num(investmentMonthly) > 0 && ` That's ${(driveNumbers.monthlyInstalment / (num(investmentMonthly) || 1)).toFixed(1)}× your planned monthly investment, which is worth weighing against each other.`}
            </p>
          )}

          <MoreDetail
            title="Fine-tune the plan"
            fields={[
              { name: 'foreigner status', changed: isForeigner, assume: "you're a citizen or PR" },
              { name: 'annual bonus', changed: hasAmount(annualBonus), assume: 'no bonus' },
              { name: 'MediSave balance', changed: hasAmount(startingMA) },
              { name: 'OA used for a mortgage', changed: hasHousingDraw && hasAmount(housingOaMonthly), assume: 'no CPF going to a mortgage' },
              { name: 'Special Account top-ups', changed: hasRstu && hasAmount(rstuAmount) },
              { name: 'SRS account', changed: hasSrs && (hasAmount(srsBalance) || hasAmount(srsMonthly)) },
              { name: 'plan-until age', changed: differs(lifeExpectancy, 95), assume: 'money that has to last to age 95' },
              ...(isForeigner ? [] : [{ name: 'CPF LIFE start age', changed: differs(cpfLifeStartAge, 65), assume: 'CPF LIFE payouts from 65' }]),
              { name: 'salary growth', changed: differs(salaryGrowthRate, 3) },
              { name: 'investment return', changed: differs(investmentReturn, 3), assume: '3% investment returns' },
              { name: 'inflation rate', changed: differs(inflationRate, 2.5), assume: '2.5% inflation' },
              { name: 'safe withdrawal rate', changed: differs(swr, 3) },
            ]}
          >
          <SectionDivider label="Income & CPF" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <PercentInput id="salary-growth" label="Annual salary growth" hint="Long-run SG wage growth is roughly 3%" value={salaryGrowthRate} onChange={(e: any) => setSalaryGrowthRate(e.target.value)} />
            <MoneyInput id="annual-bonus" label="Annual bonus / AWS" hint="Optional, capped by the CPF annual wage ceiling" value={annualBonus} onChange={(e: any) => setAnnualBonus(e.target.value)} />
            <MoneyInput id="starting-ma" label="Current CPF MediSave Account" value={startingMA} onChange={(e: any) => setStartingMA(e.target.value)} />
          </div>
          <div style={{ marginTop: 16 }}>
            <span id="retire-residency-label" style={{ display: 'block', fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 10 }}>Residency</span>
            <Segmented
              labelledBy="retire-residency-label" value={residency} onChange={setResidency}
              options={[{ value: 'citizen', label: 'Citizen / PR' }, { value: 'foreigner', label: 'Foreigner' }]}
            />
            {isForeigner && (
              <p style={{ marginTop: 8, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
                CPF contributions are only made for citizens and PRs, so none are added to this projection.
              </p>
            )}
          </div>

          <div style={{ marginTop: 16 }}>
            <button
              type="button" onClick={() => setHasHousingDraw(h => !h)} aria-pressed={hasHousingDraw}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px',
                background: hasHousingDraw ? C.accentBg : C.bg, border: `1.5px solid ${hasHousingDraw ? C.accent : C.border}`,
                borderRadius: 100, cursor: 'pointer', fontSize: C.xs, fontWeight: 700,
                color: hasHousingDraw ? C.accent : C.muted, fontFamily: C.fontBody,
              }}
            >
              {hasHousingDraw ? '✓ ' : ''} I&apos;m drawing CPF OA to service a mortgage
            </button>
            {hasHousingDraw && (
              <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                <MoneyInput id="housing-oa-monthly" label="Monthly OA drawn for housing" value={housingOaMonthly} onChange={(e: any) => setHousingOaMonthly(e.target.value)} />
                <NumberInput id="housing-oa-until" label="Until age" hint="Loan payoff age. Leave blank if it runs to retirement" value={housingOaUntilAge} onChange={(e: any) => setHousingOaUntilAge(e.target.value)} />
              </div>
            )}
          </div>

          <div style={{ marginTop: 12 }}>
            <button
              type="button" onClick={() => setHasRstu(h => !h)} aria-pressed={hasRstu}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px',
                background: hasRstu ? C.accentBg : C.bg, border: `1.5px solid ${hasRstu ? C.accent : C.border}`,
                borderRadius: 100, cursor: 'pointer', fontSize: C.xs, fontWeight: 700,
                color: hasRstu ? C.accent : C.muted, fontFamily: C.fontBody,
              }}
            >
              {hasRstu ? '✓ ' : ''} I&apos;m topping up my Special Account (RSTU)
            </button>
            {hasRstu && (
              <div style={{ marginTop: 12, maxWidth: 320 }}>
                <div style={{ marginBottom: 10 }}>
                  <Segmented
                    ariaLabel="RSTU top-up frequency"
                    value={rstuFrequency} onChange={setRstuFrequency}
                    options={[{ value: 'monthly', label: 'Monthly' }, { value: 'annual', label: 'Annual' }]}
                  />
                </div>
                <MoneyInput
                  id="rstu-amount" label={rstuFrequency === 'annual' ? 'Annual RSTU top-up' : 'Monthly RSTU top-up'}
                  hint="Capped at the year's Full Retirement Sum, or twice that from 55 (see the math)"
                  value={rstuAmount} onChange={(e: any) => setRstuAmount(e.target.value)}
                />
              </div>
            )}
          </div>

          <div style={{ marginTop: 20 }}>
            <button
              type="button" onClick={() => setHasSrs(h => !h)} aria-pressed={hasSrs}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px',
                background: hasSrs ? C.accentBg : C.bg, border: `1.5px solid ${hasSrs ? C.accent : C.border}`,
                borderRadius: 100, cursor: 'pointer', fontSize: C.xs, fontWeight: 700,
                color: hasSrs ? C.accent : C.muted, fontFamily: C.fontBody,
              }}
            >
              {hasSrs ? '✓ ' : ''} I have an SRS (Supplementary Retirement Scheme) account
            </button>
            {hasSrs && (
              <div style={{ marginTop: 12, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
                <MoneyInput id="srs-balance" label="Current SRS balance" value={srsBalance} onChange={(e: any) => setSrsBalance(e.target.value)} />
                <MoneyInput id="srs-monthly" label="Monthly SRS contribution" hint={`Tax relief. See TaxWise for exactly how much this saves you now`} value={srsMonthly} onChange={(e: any) => setSrsMonthly(e.target.value)} />
              </div>
            )}
            {hasSrs && (
              <p style={{ marginTop: 8, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
                Grown at the same {investmentReturn || 0}% return assumed for your investments above, to age {SRS_RETIREMENT_AGE}, the statutory retirement age that unlocks penalty-free withdrawal.
              </p>
            )}
          </div>

          <SectionDivider label="Assumptions" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <NumberInput id="life-expectancy" label="Plan until age" hint="For the depletion stress-test. Life expectancy is a median, not a ceiling, so this defaults conservatively higher" value={lifeExpectancy} onChange={(e: any) => setLifeExpectancy(e.target.value)} />
            {!isForeigner && (
              <SelectInput id="cpf-life-start" label="Start CPF LIFE at" hint="Any age from 65 to 70. Each year you wait raises the payout by about 6%" value={cpfLifeStartAge} onChange={(e: any) => setCpfLifeStartAge(e.target.value)}
                options={[65, 66, 67, 68, 69, 70].map((a) => ({ value: String(a), label: `Age ${a}` }))} />
            )}
            <PercentInput id="investment-return" label="Assumed annual return" hint="Money market funds typically track short-term rates" value={investmentReturn} onChange={(e: any) => setInvestmentReturn(e.target.value)} />
            <PercentInput id="inflation-rate" label="Inflation assumption" value={inflationRate} onChange={(e: any) => setInflationRate(e.target.value)} />
            <PercentInput id="swr" label="Safe withdrawal rate" hint="3% is a conservative default (see the math)" value={swr} onChange={(e: any) => setSwr(e.target.value)} />
          </div>
          </MoreDetail>

          <div style={{ marginTop: 24 }}>
            <CalcButton missing={missing} onCalc={handleCalc}>Check my retirement readiness</CalcButton>
          </div>
          <AutosaveIndicator justSaved={justSaved} C={C} />
        </div>

        <div ref={resultsRef} tabIndex={-1} className="result-anchor" role="region" aria-label="Your answer">
          {result && <RetireResults result={result} srs={srsResult} />}
        </div>
      </div>
    </div>
  )
}
