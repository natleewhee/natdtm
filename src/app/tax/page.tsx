'use client'

import { useEffect, useRef, useState, type SetStateAction } from 'react'
import { C } from '@/lib/shared/theme'
import { SGD, parseMoney } from '@/lib/shared/money'
import { calcTax, taxYearLabel, incomeYearOptions, defaultIncomeYear, NSMAN_RELIEF, PARENT_RELIEF_LIVING_WITH, PARENT_RELIEF_NOT_LIVING_WITH, HANDICAPPED_PARENT_RELIEF_LIVING_WITH, HANDICAPPED_PARENT_RELIEF_NOT_LIVING_WITH, PARENT_RELIEF_MAX_DEPENDANTS, PARENT_RELIEF_INCOME_LIMIT, SRS_CAP_CITIZEN_PR, SRS_CAP_FOREIGNER, RSTU_RELIEF_CAP_SELF, RSTU_RELIEF_CAP_FAMILY } from '@/lib/tax/calc'
import { loadMyNumbers, saveTaxNumbers, saveToolInputs, loadToolInputs } from '@/lib/shared/profile'
import { MoneyInput, NumberInput, SectionDivider, Segmented } from '@/components/shared/inputs'
import TaxResults from '@/components/tax/Results'
import ReliefsOptimiser from '@/components/tax/ReliefsOptimiser'
import ShellHeader from '@/components/shared/ShellHeader'
import RatesChecked from '@/components/shared/RatesChecked'
import ToolHero from '@/components/shared/ToolHero'
import CalcButton from '@/components/shared/CalcButton'
import { useRevealResult } from '@/components/shared/useRevealResult'
import AutosaveIndicator from '@/components/shared/AutosaveIndicator'
import { buildShareUrl, parseShare, shareOrCopy } from '@/lib/shared/share'

const num = parseMoney

// Keep a remembered or shared income year only while it is still offered.
const pickIncomeYear = (v: unknown): number => {
  const y = Number(v)
  return v != null && v !== '' && incomeYearOptions().includes(y) ? y : defaultIncomeYear()
}

export default function TaxWisePage() {
  const [age, setAge] = useState('')
  const [residency, setResidency] = useState('citizen')
  const [monthlySalary, setMonthlySalary] = useState('')
  const [annualBonus, setAnnualBonus] = useState('')
  const [otherIncome, setOtherIncome] = useState('')

  const [srsContribution, setSrsContribution] = useState('')
  const [rstuSelf, setRstuSelf] = useState('')
  const [rstuFamily, setRstuFamily] = useState('')
  const [nsmanStatus, setNsmanStatus] = useState('none')
  const [childCount, setChildCount] = useState('')
  const [parentLivingWith, setParentLivingWith] = useState('')
  const [parentNotLivingWith, setParentNotLivingWith] = useState('')
  const [handicappedLivingWith, setHandicappedLivingWith] = useState('')
  const [handicappedNotLivingWith, setHandicappedNotLivingWith] = useState('')
  const [parentSharePct, setParentSharePct] = useState('')
  const [otherReliefs, setOtherReliefs] = useState('')
  // The income year being worked out. Null until the first load has chosen
  // one, so the server-rendered page never commits to a date.
  const [incomeYear, setIncomeYear] = useState<number | null>(null)

  const [showMoreReliefs, setShowMoreReliefs] = useState(false)
  const [calculated, setCalculated] = useState(false)
  const [prefilled, setPrefilled] = useState(false)
  // Results come back with the page, but only a press or an edit counts as a
  // fresh check: re-saving on load would reset "Checked 3 months ago".
  const skipHandoff = useRef(false)
  const [calcTick, setCalcTick] = useState(0)
  const { ref: resultsRef, reveal } = useRevealResult()

  // Opened from a share link: the form shows someone's shared inputs and
  // nothing is saved to this visitor's profile until they keep them.
  const [fromShare, setFromShare] = useState(false)
  const [shareState, setShareState] = useState<any>(null)
  const [restoredFromSave, setRestoredFromSave] = useState(false)
  const [hasRestored, setHasRestored] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  // Increments on every autosave — see the matching comment in
  // src/app/house/page.tsx for why a plain boolean isn't enough to keep
  // "Saved ✓" showing continuously through a fast typing burst.
  const [savedTick, setSavedTick] = useState(0)

  // Restored inputs (an earlier autosave) take priority over the
  // cross-tool salary prefill below — if this form has been filled in
  // here before, that's a stronger signal than a salary borrowed from
  // another tool.
  useEffect(() => {
    const shared = parseShare('tax', new URLSearchParams(window.location.search))
    if (shared && Object.keys(shared).length > 0) {
      const setters: Record<string, any> = {
        age: setAge, residency: setResidency, monthlySalary: setMonthlySalary, annualBonus: setAnnualBonus,
        otherIncome: setOtherIncome, srsContribution: setSrsContribution, rstuSelf: setRstuSelf,
        rstuFamily: setRstuFamily, nsmanStatus: setNsmanStatus,
        childCount: setChildCount, parentLivingWith: setParentLivingWith,
        parentNotLivingWith: setParentNotLivingWith, otherReliefs: setOtherReliefs,
        handicappedParentLivingWith: setHandicappedLivingWith, handicappedParentNotLivingWith: setHandicappedNotLivingWith,
        parentSharePct: setParentSharePct,
      }
      for (const [k, v] of Object.entries(shared)) setters[k]?.(v)
      // A shared year only counts if it is one of the years offered today.
      setIncomeYear(pickIncomeYear(shared.incomeYear))
      if (['srsContribution', 'rstuSelf', 'rstuFamily', 'childCount', 'parentLivingWith', 'parentNotLivingWith', 'handicappedParentLivingWith', 'handicappedParentNotLivingWith', 'parentSharePct', 'otherReliefs'].some((k) => shared[k])) setShowMoreReliefs(true)
      setFromShare(true)
      setCalculated(true)
      setHasRestored(true)
      return
    }
    const saved = loadToolInputs('tax')
    if (saved) {
      setAge(saved.age ?? '')
      setResidency(saved.residency ?? 'citizen')
      setMonthlySalary(saved.monthlySalary ?? '')
      setAnnualBonus(saved.annualBonus ?? '')
      setOtherIncome(saved.otherIncome ?? '')
      setSrsContribution(saved.srsContribution ?? '')
      setRstuSelf(saved.rstuSelf ?? '')
      setRstuFamily(saved.rstuFamily ?? '')
      setNsmanStatus(saved.nsmanStatus ?? 'none')
      setChildCount(saved.childCount ?? '')
      setParentLivingWith(saved.parentLivingWith ?? '')
      setParentNotLivingWith(saved.parentNotLivingWith ?? '')
      setHandicappedLivingWith(saved.handicappedParentLivingWith ?? '')
      setHandicappedNotLivingWith(saved.handicappedParentNotLivingWith ?? '')
      setParentSharePct(saved.parentSharePct ?? '')
      setOtherReliefs(saved.otherReliefs ?? '')
      setIncomeYear(pickIncomeYear(saved.incomeYear))
      setShowMoreReliefs(!!saved.showMoreReliefs)
      if (saved.calculated) { skipHandoff.current = true; setCalculated(true) }
      setRestoredFromSave(true)
    } else {
      setIncomeYear(defaultIncomeYear())
      // Salary is already known if you've used RetireWell or DriveReady —
      // no reason to ask a third time. Nothing is sent anywhere; see
      // src/lib/shared/profile.ts.
      const { retire, drive } = loadMyNumbers()
      const knownSalary = retire?.salary || drive?.salary || 0
      if (knownSalary > 0) {
        setMonthlySalary(String(Math.round(knownSalary)))
        setPrefilled(true)
      }
    }
    setHasRestored(true)
  }, [])

  // Autosave every keystroke, same as DriveReady's own persistence, just
  // scoped to whichever profile is active.
  useEffect(() => {
    if (!hasRestored || fromShare) return
    const ok = saveToolInputs('tax', {
      age, residency, monthlySalary, annualBonus, otherIncome,
      srsContribution, rstuSelf, rstuFamily, nsmanStatus,
      childCount, parentLivingWith, parentNotLivingWith, otherReliefs, showMoreReliefs,
      handicappedParentLivingWith: handicappedLivingWith, handicappedParentNotLivingWith: handicappedNotLivingWith, parentSharePct,
      incomeYear: incomeYear == null ? '' : String(incomeYear),
      calculated,
    })
    // Only flash "Saved" when the write actually landed — saveToolInputs
    // returns false on a silently-swallowed quota/private-browsing failure,
    // and claiming success there would mislead the user into thinking their
    // inputs will be there next time when they won't be.
    if (ok) {
      setSavedTick(t => t + 1)
    }
  }, [
    hasRestored, fromShare, age, residency, monthlySalary, annualBonus, otherIncome,
    srsContribution, rstuSelf, rstuFamily, nsmanStatus,
    childCount, parentLivingWith, parentNotLivingWith, otherReliefs, showMoreReliefs,
    handicappedLivingWith, handicappedNotLivingWith, parentSharePct, incomeYear, calculated,
  ])

  useEffect(() => {
    if (savedTick === 0) return
    setJustSaved(true)
    const t = setTimeout(() => setJustSaved(false), 1400)
    return () => clearTimeout(t)
  }, [savedTick])

  const missing = [
    ...(num(age) > 0 ? [] : [{ id: 'tax-age', label: 'your age' }]),
    ...(num(monthlySalary) > 0 ? [] : [{ id: 'tax-salary', label: 'your salary' }]),
  ]
  const isReady = missing.length === 0

  const inputs = {
    age: num(age), isForeigner: residency === 'foreigner',
    monthlySalary: num(monthlySalary), annualBonus: num(annualBonus), otherIncome: num(otherIncome),
    srsContribution: num(srsContribution), rstuSelf: num(rstuSelf), rstuFamily: num(rstuFamily),
    nsmanStatus,
    childCount: num(childCount),
    parentReliefLivingWith: num(parentLivingWith), parentReliefNotLivingWith: num(parentNotLivingWith),
    handicappedParentLivingWith: num(handicappedLivingWith), handicappedParentNotLivingWith: num(handicappedNotLivingWith),
    parentReliefSharePct: parentSharePct.trim() === '' ? 100 : num(parentSharePct),
    incomeYear: incomeYear ?? undefined,
    otherReliefs: num(otherReliefs),
  }

  const result = calculated && isReady ? calcTax(inputs) : null

  // Hand the exact after-tax, age-correct take-home to MyLedger, which
  // otherwise falls back to a flat 80%-of-gross approximation. Depend on
  // the primitive figures, not `result` itself — calcTax returns a new
  // object every render (inputs is rebuilt each render too), so keying
  // off the object reference would re-save to localStorage every render.
  useEffect(() => {
    if (!result || fromShare) return
    if (skipHandoff.current) { skipHandoff.current = false; return }
    saveTaxNumbers({
      monthlyTakeHome: result.monthlyTakeHome,
      annualTax: result.tax,
      marginalRate: result.marginal,
      age: num(age),
      ya: result.ya,
    })
    // eslint-disable-next-line react-hooks/exhaustive-deps -- intentionally keyed off primitives, not `result` itself (a new object every render)
  }, [result?.monthlyTakeHome, result?.tax, result?.marginal, result?.ya, age, fromShare, calcTick])

  const share = async () => {
    const url = buildShareUrl('tax', {
      age, residency, monthlySalary, annualBonus, otherIncome, srsContribution, rstuSelf, rstuFamily,
      nsmanStatus, childCount, parentLivingWith, parentNotLivingWith, otherReliefs,
      handicappedParentLivingWith: handicappedLivingWith, handicappedParentNotLivingWith: handicappedNotLivingWith, parentSharePct,
      incomeYear: incomeYear ?? '',
    }, window.location.origin)
    setShareState(await shareOrCopy(url, 'My TaxWise result'))
  }

  const keepShared = () => {
    setFromShare(false)
    window.history.replaceState(null, '', '/tax')
  }

  // Re-read each render so the options follow the (injectable) clock.
  const yearOptions = incomeYearOptions()

  const srsCap = residency === 'foreigner' ? SRS_CAP_FOREIGNER : SRS_CAP_CITIZEN_PR

  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: C.fontBody }}>
      <ShellHeader title="TaxWise" links={[{ href: '/tax/the-math', label: 'The Math' }]} />

      <ToolHero
        layout="left"
        eyebrow="Singapore Income Tax & Relief Calculator"
        title="What do you actually owe IRAS?"
        lede="And what every relief is really worth, in dollars saved, not percentages."
        badges={['Every relief cap modeled', 'Shows what the next $1k saves']}
      />

      {fromShare && (
        <div className="share-banner" role="status">
          <span>You&apos;re viewing numbers someone shared. They aren&apos;t saved to your profile.</span>
          <button type="button" className="share-banner-btn" onClick={keepShared}>Keep these as mine</button>
        </div>
      )}

      {/* Compliance line */}
      <div style={{ background: C.surface, borderBottom: `1px solid ${C.border}`, padding: '8px 24px', textAlign: 'center' }}>
        <p style={{ fontSize: 11, color: C.faint, margin: 0 }}>
          Educational tool only · Not tax advice · Not affiliated with IRAS or CPF Board · <RatesChecked mathRoute="/tax/the-math" />
        </p>
      </div>

      <div style={{ maxWidth: 720, margin: '0 auto', padding: '40px 20px 80px' }}>
        <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: C.rXL, padding: '28px 24px', boxShadow: C.shadow }}>

          {restoredFromSave && (
            <div style={{ marginBottom: 16, padding: '10px 14px', background: C.accentBg, border: `1px solid ${C.accent}55`, borderRadius: C.r, fontSize: C.xs, color: C.accent, fontWeight: 600 }}>
              Restored what you last saved to this profile. Edit freely.
            </div>
          )}

          {yearOptions.length > 1 && incomeYear != null ? (
            <div data-testid="tax-year" style={{ margin: '0 0 12px' }}>
              <span id="tax-year-label" style={{ display: 'block', fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 10 }}>Tax year</span>
              <Segmented
                labelledBy="tax-year-label"
                value={incomeYear} onChange={setIncomeYear}
                options={yearOptions.map(y => ({ value: y, label: taxYearLabel(undefined, y) }))}
              />
            </div>
          ) : (
            <p data-testid="tax-year" style={{ margin: '0 0 12px', fontSize: C.xs, color: C.muted, fontWeight: 600 }}>{taxYearLabel(undefined, incomeYear ?? undefined)}</p>
          )}
          <SectionDivider label="You" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <NumberInput id="tax-age" label="Age" hint="Your age on 31 Dec of the income year" value={age} onChange={(e: any) => setAge(e.target.value)} />
            <div>
              <label id="tax-residency-label" style={{ display: 'block', fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 10 }}>Residency</label>
              <Segmented
                labelledBy="tax-residency-label"
                value={residency} onChange={setResidency}
                options={[{ value: 'citizen', label: 'Citizen / PR' }, { value: 'foreigner', label: 'Foreigner' }]}
              />
              <p style={{ marginTop: 8, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
                Affects your SRS cap ({SGD(srsCap)}). Foreigners pay no CPF, so the CPF deduction and CPF top-up relief are left out. This tool assumes you&apos;re a tax resident either way.
              </p>
            </div>
          </div>

          <SectionDivider label="Income" />
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MoneyInput id="tax-salary" label="Monthly salary" value={monthlySalary} onChange={(e: any) => { setMonthlySalary(e.target.value); setPrefilled(false) }} />
            <MoneyInput id="tax-bonus" label="Annual bonus / AWS" hint="Optional" value={annualBonus} onChange={(e: any) => setAnnualBonus(e.target.value)} />
            <MoneyInput id="tax-other" label="Other taxable income" hint="Rental, freelance, director's fees" value={otherIncome} onChange={(e: any) => setOtherIncome(e.target.value)} />
          </div>
          {prefilled && (
            <p style={{ marginTop: 10, fontSize: C.xs, color: C.faint }}>
              Salary prefilled from another ndtm tool on this browser. Edit it freely.
            </p>
          )}

          <SectionDivider label="Reliefs worth optimising" />
          <p style={{ marginTop: -8, marginBottom: 16, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
            Your own CPF contributions and Earned Income Relief are added automatically, so there is no need to enter them. These are the ones you actively choose.
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 16 }}>
            <MoneyInput id="tax-srs" label="SRS contributions this year" hint={`Capped at ${SGD(srsCap)}`} value={srsContribution} onChange={(e: any) => setSrsContribution(e.target.value)} />
            {residency !== 'foreigner' && (
              <MoneyInput id="tax-rstu-self" label="CPF top-up: your own account" hint={`Capped at ${SGD(RSTU_RELIEF_CAP_SELF)}`} value={rstuSelf} onChange={(e: any) => setRstuSelf(e.target.value)} />
            )}
            {residency !== 'foreigner' && (
              <MoneyInput id="tax-rstu-family" label="CPF top-up: family" hint={`Capped at ${SGD(RSTU_RELIEF_CAP_FAMILY)}, separate from your own`} value={rstuFamily} onChange={(e: any) => setRstuFamily(e.target.value)} />
            )}
          </div>
          {residency === 'foreigner' && (
            <p style={{ marginTop: 10, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
              Foreigners have no CPF account, so CPF cash top-up relief doesn&apos;t apply.
            </p>
          )}

          <div style={{ marginTop: 16 }}>
            <button
              type="button" onClick={() => setShowMoreReliefs(s => !s)} aria-pressed={showMoreReliefs}
              style={{
                display: 'flex', alignItems: 'center', gap: 8, padding: '9px 14px',
                background: showMoreReliefs ? C.accentBg : C.bg, border: `1.5px solid ${showMoreReliefs ? C.accent : C.border}`,
                borderRadius: 100, cursor: 'pointer', fontSize: C.xs, fontWeight: 700,
                color: showMoreReliefs ? C.accent : C.muted, fontFamily: C.fontBody,
              }}
            >
              {showMoreReliefs ? '− ' : '+ '} Other reliefs (NSman, children, parents)
            </button>
            {showMoreReliefs && (
              <div style={{ marginTop: 14 }}>
                <div style={{ marginBottom: 14 }}>
                  <label id="tax-nsman-label" style={{ display: 'block', fontSize: C.sm, fontWeight: 600, color: C.primary, marginBottom: 10 }}>NSman status</label>
                  <div role="group" aria-labelledby="tax-nsman-label" style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    {[
                      { value: 'none', label: 'Not applicable' },
                      { value: 'nonKeyInactive', label: `No activity (${SGD(NSMAN_RELIEF.nonKeyInactive)})` },
                      { value: 'nonKeyActive', label: `Performed NS (${SGD(NSMAN_RELIEF.nonKeyActive)})` },
                      { value: 'keyInactive', label: `Key appt, no activity (${SGD(NSMAN_RELIEF.keyInactive)})` },
                      { value: 'keyActive', label: `Key appt, performed NS (${SGD(NSMAN_RELIEF.keyActive)})` },
                    ].map(opt => (
                      <button
                        key={opt.value} type="button" onClick={() => setNsmanStatus(opt.value)}
                        aria-pressed={nsmanStatus === opt.value}
                        style={{
                          padding: '7px 13px', fontSize: C.xs, fontWeight: 600, cursor: 'pointer',
                          borderRadius: 100, fontFamily: C.fontBody,
                          background: nsmanStatus === opt.value ? C.accentBg : C.bg,
                          border: `1.5px solid ${nsmanStatus === opt.value ? C.accent : C.border}`,
                          color: nsmanStatus === opt.value ? C.accent : C.muted,
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 14 }}>
                  <NumberInput id="tax-children" label="Qualifying children" hint="$4,000 each" value={childCount} onChange={(e: any) => setChildCount(e.target.value)} />
                  <NumberInput id="tax-parent-with" label="Parents living with you" hint={`${SGD(PARENT_RELIEF_LIVING_WITH)} each`} value={parentLivingWith} onChange={(e: any) => setParentLivingWith(e.target.value)} />
                  <NumberInput id="tax-parent-without" label="Parents not living with you" hint={`${SGD(PARENT_RELIEF_NOT_LIVING_WITH)} each`} value={parentNotLivingWith} onChange={(e: any) => setParentNotLivingWith(e.target.value)} />
                  <NumberInput id="tax-parent-dis-with" label="Parents with a disability, living with you" hint={`${SGD(HANDICAPPED_PARENT_RELIEF_LIVING_WITH)} each, instead of the normal parent relief`} value={handicappedLivingWith} onChange={(e: any) => setHandicappedLivingWith(e.target.value)} />
                  <NumberInput id="tax-parent-dis-without" label="Parents with a disability, not living with you" hint={`${SGD(HANDICAPPED_PARENT_RELIEF_NOT_LIVING_WITH)} each, instead of the normal parent relief`} value={handicappedNotLivingWith} onChange={(e: any) => setHandicappedNotLivingWith(e.target.value)} />
                  <NumberInput id="tax-parent-share" label="Your share of parent relief" suffix="%" hint="100% unless you split it with siblings. Shares for one parent can't add up to more than 100%." value={parentSharePct} onChange={(e: any) => setParentSharePct(e.target.value)} />
                  <MoneyInput id="tax-other-reliefs" label="Any other reliefs" hint="e.g. Working Mother's Child Relief, life insurance relief" value={otherReliefs} onChange={(e: any) => setOtherReliefs(e.target.value)} />
                </div>
                <p style={{ marginTop: 10, fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
                  Parent relief covers up to {PARENT_RELIEF_MAX_DEPENDANTS} dependants, aged 55 or above, whose annual income was no more than {SGD(PARENT_RELIEF_INCOME_LIMIT)}. This tool doesn&apos;t check either condition.
                  {result?.reliefs.parentCountCapped && ` You entered more than ${PARENT_RELIEF_MAX_DEPENDANTS}, so only the ${PARENT_RELIEF_MAX_DEPENDANTS} with the largest relief are counted.`}
                </p>
              </div>
            )}
          </div>

          <div style={{ marginTop: 24 }}>
            <CalcButton missing={missing} onCalc={() => { setCalculated(true); setCalcTick(t => t + 1); reveal() }}>Work out my tax</CalcButton>
          </div>
          <AutosaveIndicator justSaved={justSaved} C={C} />
        </div>

        <div ref={resultsRef} tabIndex={-1} className="result-anchor" role="region" aria-label="Your answer">
        {result && <TaxResults result={result} />}
        {result && <ReliefsOptimiser inputs={inputs} tax={result.tax} />}
        {result && !fromShare && (
          <div className="share-row">
            <button type="button" className="share-btn" onClick={share}>Share this result</button>
            <span className="share-note" role="status">
              {shareState === 'copied' ? 'Link copied.' : shareState === 'failed' ? 'Could not share. Copy the address bar instead.' : 'Shares the inputs only, never your profile.'}
            </span>
          </div>
        )}
        </div>
      </div>
    </div>
  )
}
