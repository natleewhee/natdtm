'use client'

import { Fragment, useState, useEffect, useRef, type ReactPortal, type ReactNode, type ReactElement, type Key, type JSXElementConstructor, type SetStateAction } from 'react'
import { useRouter } from 'next/navigation'
import { BENCHMARKS, RISK_PROFILES, getProfileBenchmarks } from '@/lib/insure/calc'
import { loadMyNumbers, saveToolInputs, loadToolInputs } from '@/lib/shared/profile'
import { fillKnown, knownBasics } from '@/lib/shared/basics'
import MoreDetail from '@/components/shared/MoreDetail'
import { hasAmount, listOf } from '@/lib/shared/moreDetail'
import FormNote from '@/components/shared/FormNote'
import ShellHeader from '@/components/shared/ShellHeader'
import { SGDCompact, parseMoneyOrNull } from '@/lib/shared/money'
import { missingLabel, type MissingField } from '@/lib/shared/missing'

// ─── Shared styles ───────────────────────────────────────────────────────────

const s: Record<string, any> = {
  page: {
    minHeight: '100vh',
    background: 'var(--color-bg)',
    fontFamily: 'var(--font-body)',
    paddingBottom: '48px',
  },
  progressTrack: {
    height: '4px',
    background: 'var(--color-border)',
    borderRadius: '2px',
    overflow: 'hidden',
  },
  progressFill: (pct: any) => ({
    height: '100%',
    width: `${pct}%`,
    background: 'var(--color-accent)',
    borderRadius: '2px',
    transition: 'width 0.35s ease-out',
  }),
  card: {
    background: 'var(--color-surface)',
    borderRadius: 'var(--radius-lg)',
    boxShadow: 'var(--shadow-card)',
    padding: '28px 24px',
    marginTop: '24px',
    maxWidth: '520px',
    marginLeft: 'auto',
    marginRight: 'auto',
  },
  label: {
    display: 'block',
    fontSize: '18px',
    fontWeight: '600',
    color: 'var(--color-primary)',
    marginBottom: '6px',
    lineHeight: 1.4,
    fontFamily: 'var(--font-display)',
  },
  hint: {
    fontSize: '13px',
    color: 'var(--color-faint)',
    marginBottom: '16px',
    lineHeight: 1.5,
  },
  input: {
    width: '100%',
    padding: '13px 16px',
    fontSize: '16px',
    border: '1.5px solid var(--color-border)',
    borderRadius: 'var(--radius-md)',
    outline: 'none',
    boxSizing: 'border-box',
    fontFamily: 'var(--font-body)',
    color: 'var(--color-primary)',
    background: 'var(--color-surface)',
    transition: 'border-color 0.2s',
  },
  inputPrefix: {
    display: 'flex',
    alignItems: 'center',
    border: '1.5px solid var(--color-border)',
    borderRadius: 'var(--radius-md)',
    overflow: 'hidden',
    background: 'var(--color-surface)',
    transition: 'border-color 0.2s',
  },
  prefix: {
    padding: '13px 14px',
    fontSize: '16px',
    color: 'var(--color-faint)',
    background: 'var(--color-surface)',
    borderRight: '1.5px solid var(--color-border)',
    userSelect: 'none',
  },
  prefixInput: {
    flex: 1,
    padding: '13px 16px',
    fontSize: '16px',
    border: 'none',
    outline: 'none',
    fontFamily: 'var(--font-body)',
    color: 'var(--color-primary)',
    background: 'transparent',
    width: '100%',
  },
  optionGrid: {
    display: 'flex',
    flexDirection: 'column',
    gap: '10px',
  },
  option: (selected: any) => ({
    padding: '14px 18px',
    borderRadius: 'var(--radius-md)',
    border: `1.5px solid ${selected ? 'var(--color-accent)' : 'var(--color-border)'}`,
    background: selected ? 'var(--color-accent-bg)' : 'var(--color-surface)',
    color: selected ? 'var(--color-accent)' : 'var(--color-primary)',
    fontSize: '15px',
    fontWeight: selected ? '600' : '400',
    cursor: 'pointer',
    textAlign: 'left',
    transition: 'all 0.15s ease',
    fontFamily: 'var(--font-body)',
  }),
  pillRow: {
    display: 'flex',
    flexWrap: 'wrap',
    gap: '8px',
    marginTop: '8px',
  },
  pill: (selected: any) => ({
    padding: '8px 16px',
    borderRadius: '100px',
    border: `1.5px solid ${selected ? 'var(--color-accent)' : 'var(--color-border)'}`,
    background: selected ? 'var(--color-accent)' : 'var(--color-surface)',
    color: selected ? 'var(--color-primary-text)' : 'var(--color-primary)',
    fontSize: '13px',
    fontWeight: '500',
    cursor: 'pointer',
    transition: 'all 0.15s ease',
    fontFamily: 'var(--font-body)',
  }),
  unknownLink: {
    display: 'block',
    marginTop: '10px',
    fontSize: '13px',
    color: 'var(--color-faint)',
    cursor: 'pointer',
    textDecoration: 'underline',
    textDecorationColor: 'var(--color-border)',
    background: 'none',
    border: 'none',
    padding: 0,
    fontFamily: 'var(--font-body)',
    textAlign: 'left',
  },
  tooltipBox: {
    marginTop: '12px',
    padding: '14px 16px',
    background: 'var(--color-blue-bg)',
    borderRadius: 'var(--radius-md)',
    borderLeft: '3px solid var(--color-blue)',
    fontSize: '13px',
    color: 'var(--color-text)',
    lineHeight: 1.6,
  },
  nextBtn: (waiting: any) => ({
    marginTop: '24px',
    width: '100%',
    padding: '15px',
    background: waiting ? 'var(--color-surface)' : 'var(--color-accent)',
    color: waiting ? 'var(--color-primary)' : 'var(--color-primary-text)',
    border: waiting ? '1.5px dashed var(--color-border-control)' : '1.5px solid transparent',
    borderRadius: 'var(--radius-md)',
    fontSize: '16px',
    fontWeight: '600',
    cursor: 'pointer',
    transition: 'background 0.2s',
    fontFamily: 'var(--font-body)',
  }),
  skipLink: {
    display: 'block',
    textAlign: 'center',
    marginTop: '14px',
    fontSize: '13px',
    color: 'var(--color-faint)',
    cursor: 'pointer',
    background: 'none',
    border: 'none',
    width: '100%',
    fontFamily: 'var(--font-body)',
    textDecoration: 'underline',
    textDecorationColor: 'var(--color-border)',
  },
  privacyNote: {
    textAlign: 'center',
    fontSize: '12px',
    color: 'var(--color-faint)',
    marginTop: '20px',
  },
  divider: {
    border: 'none',
    borderTop: '1px solid var(--color-border)',
    margin: '20px 0',
  },
  sectionLabel: {
    fontSize: '12px',
    fontWeight: '700',
    letterSpacing: '0.08em',
    color: 'var(--color-faint)',
    textTransform: 'uppercase',
    marginBottom: '10px',
  },
  toggle: {
    display: 'flex',
    background: 'var(--color-bg)',
    borderRadius: 'var(--radius-md)',
    padding: '4px',
    marginBottom: '16px',
    gap: '4px',
  },
  toggleBtn: (active: any) => ({
    flex: 1,
    minHeight: 'var(--tap-min)',
    padding: '8px',
    borderRadius: '8px',
    border: 'none',
    background: active ? 'var(--color-surface)' : 'transparent',
    color: active ? 'var(--color-primary)' : 'var(--color-faint)',
    fontWeight: active ? '600' : '400',
    fontSize: '14px',
    cursor: 'pointer',
    fontFamily: 'var(--font-body)',
    boxShadow: active ? '0 1px 3px rgba(0,0,0,0.1)' : 'none',
    transition: 'all 0.15s ease',
  }),
  convertedAmount: {
    fontSize: '13px',
    color: 'var(--color-faint)',
    marginTop: '8px',
  },
}

// ─── Initial form state ───────────────────────────────────────────────────────

const INITIAL = {
  age: '',
  annualIncome: '',
  incomeMode: 'annual',
  hasHosp: null,
  riskProfile: 'balanced',
  hasDependents: null,
  hasCI: null,
  ciAmount: '',
  ciBand: null,
  ciUseBand: false,
  hasECI: null,
  eciAmount: '',
  eciBand: null,
  eciUseBand: false,
  hasLife: null,
  lifeAmount: '',
  lifeBand: null,
  lifeUseBand: false,
  outstandingDebt: '',
  monthlyLoanPayments: '',
  monthlyPremium: '',
  yearlyPremium: '',
  premiumMode: 'monthly',
  hasDI: null,
  diMonthlyBenefit: '',
  primaryConcern: null,
  /** What was filled in from your other numbers, so a later raise can follow. */
  filledFrom: {} as Record<string, string>,
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function parseNum(val: string|number|null|undefined): any {
  if (val === null || val === undefined || val === '') return null
  const n = parseInt(String(val).replace(/[^0-9]/g, ''), 10)
  if (isNaN(n) || n < 0 || n > 100_000_000) return null
  return n
}

const fmtAmount = SGDCompact

// ─── Sub-components ───────────────────────────────────────────────────────────

function AmountInput({ id, labelledBy, value, onChange, onUnknown, placeholder = 'e.g. 200k' }: { id?: string; labelledBy?: string; value?: any; onChange?: any; onUnknown?: any; placeholder?: any; }) {
  const [display, setDisplay] = useState(
    value ? Number(value).toLocaleString('en-SG') : ''
  )

  function handleChange(e: any) {
    setDisplay(e.target.value)
    const parsed = parseMoneyOrNull(e.target.value)
    onChange(parsed)
  }

  function handleBlur() {
    const parsed = parseMoneyOrNull(display)
    if (parsed !== null) {
      setDisplay(parsed.toLocaleString('en-SG'))
      onChange(parsed)
    } else {
      setDisplay('')
      onChange(null)
    }
  }

  return (
    <>
      <div style={s.inputPrefix}>
        <span style={s.prefix}>S$</span>
        <input
          id={id}
          aria-labelledby={labelledBy}
          type="text"
          inputMode="decimal"
          placeholder={placeholder}
          value={display}
          onChange={handleChange}
          onBlur={handleBlur}
          style={s.prefixInput}
        />
      </div>
      {onUnknown && (
        <button style={s.unknownLink} onClick={onUnknown}>
          I don&apos;t know the exact amount
        </button>
      )}
    </>
  )
}

function BandSelector({ options, value, onChange, labelledBy }: { options?: any; value?: any; onChange?: any; labelledBy?: string; }) {
  return (
    <div role="group" aria-labelledby={labelledBy} style={s.pillRow}>
      {options.map((opt: any) => (
        <button
          key={opt.value}
          style={s.pill(value === opt.value)}
          aria-pressed={value === opt.value}
          onClick={() => onChange(opt.value)}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

function ECITooltip() {
  const [open, setOpen] = useState(() => {
    try {
      const seen = sessionStorage.getItem('iga_eci_seen')
      return !seen
    } catch { return true }
  })

  function handleToggle() {
    setOpen(o => !o)
    try { sessionStorage.setItem('iga_eci_seen', '1') } catch {}
  }

  return (
    <div style={{ marginBottom: '12px' }}>
      <button
        style={{
          ...s.unknownLink,
          color: 'var(--color-blue)',
          textDecorationColor: 'var(--color-blue)',
        }}
        onClick={handleToggle}
      >
        {open ? '▾' : '▸'} What is Early Critical Illness (ECI)?
      </button>
      {open && (
        <div style={s.tooltipBox}>
          Standard CI policies pay out at <strong>late-stage</strong> diagnosis:
          confirmed heart failure, late-stage cancer, etc. ECI cover pays out{' '}
          <strong>earlier</strong>, at a minor heart attack, early-stage cancer, or
          initial stroke, when treatment is most intensive and costs are highest.
          Check your policy document for &quot;early stage&quot; or &quot;special benefit&quot; to see
          if you have it.
        </div>
      )}
    </div>
  )
}

// ─── Main page ────────────────────────────────────────────────────────────────

// The score needs five short steps. Loans, premiums and disability cover sharpen
// it, so they are offered after the fifth instead of standing in the way.
const CORE_STEPS = 5
const ALL_STEPS = 8

/** What a step still needs before the next one. Steps 3 and 6 to 8 are optional. */
function missingAt(step: number, form: Record<string, any>): MissingField[] {
  // An amount to type, or a band to pick, once cover is a yes.
  const cover = (has: string, useBand: boolean, band: unknown, amount: unknown, q: string, amt: string, what: string): MissingField[] =>
    has == null ? [{ id: q, label: 'an answer above' }]
      : has === 'yes' && (useBand ? band == null : !(parseNum(amount as any) > 0)) ? [{ id: amt, label: what }] : []
  if (step === 1) {
    const age = Number(form.age)
    const income = parseNum(form.annualIncome)
    return [
      ...(!age ? [{ id: 'ic-age', label: 'your age' }] : age < 16 || age > 100 ? [{ id: 'ic-age', label: 'an age from 16 to 100' }] : []),
      ...(income > 0 ? [] : [{ id: 'ic-income', label: Number(form.annualIncome) > 0 ? 'an income up to S$100 million a year' : 'your income' }]),
    ]
  }
  if (step === 2) return form.hasHosp == null ? [{ id: 'ic-q-hospital', label: 'an answer above' }] : []
  if (step === 4) return cover(form.hasCI, form.ciUseBand, form.ciBand, form.ciAmount, 'ic-q-ci', 'ic-ci-amt', 'your CI sum assured')
  if (step === 5) return cover(form.hasLife, form.lifeUseBand, form.lifeBand, form.lifeAmount, 'ic-q-life', 'ic-life-amt', 'your life or TPD sum assured')
  return []
}

/** The furthest step you can open: the first one still unanswered. */
function firstOpenStep(form: Record<string, any>): number {
  for (let n = 1; n <= ALL_STEPS; n++) if (missingAt(n, form).length > 0) return n
  return ALL_STEPS
}

function stepInUrl(): number {
  const n = Number(new URLSearchParams(window.location.search).get('step'))
  return Number.isInteger(n) && n >= 1 && n <= ALL_STEPS ? n : 1
}

export default function CheckPage() {
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [step, setStep] = useState(1)
  const [form, setForm] = useState(INITIAL)
  const [restoredFromSave, setRestoredFromSave] = useState(false)
  const [filled, setFilled] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  // How many steps back the browser can go without leaving the check.
  const stepsBehind = useRef(0)
  const stepRef = useRef(1)
  const formRef = useRef(form)
  useEffect(() => { formRef.current = form }, [form])

  // Each step is a page in the browser's history, so Back goes to the last
  // question and a refresh stays on this one.
  const showStep = (n: number) => { stepRef.current = n; setStep(n) }
  const goTo = (n: number) => {
    window.history.pushState(null, '', n === 1 ? window.location.pathname : `?step=${n}`)
    stepsBehind.current += 1
    showStep(n)
  }
  useEffect(() => {
    const onPop = () => {
      // Forward must not skip a question you have since gone back and cleared.
      const wanted = stepInUrl()
      const n = Math.min(wanted, firstOpenStep(formRef.current))
      if (n !== wanted) window.history.replaceState(null, '', n === 1 ? window.location.pathname : `?step=${n}`)
      stepsBehind.current = Math.max(0, stepsBehind.current + (n < stepRef.current ? -1 : 1))
      showStep(n)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem('iga_recheck')
      if (saved) {
        const parsed = JSON.parse(saved)
        // Must run post-mount: sessionStorage doesn't exist during SSR, so this
        // can't move into a lazy useState initializer without crashing the server render.
        setForm({
          age: parsed.age ?? '',
          annualIncome: parsed.annualIncome ?? '',
          incomeMode: parsed.incomeMode ?? 'annual',
          hasHosp: parsed.hasHosp ?? null,
          riskProfile: parsed.riskProfile ?? 'balanced',
          hasDependents: parsed.hasDependents ?? null,
          hasCI: parsed.hasCI ?? null,
          ciAmount: parsed.ciAmount ?? '',
          ciBand: parsed.ciBand ?? null,
          ciUseBand: parsed.ciBand !== null,
          hasECI: parsed.hasECI ?? null,
          eciAmount: parsed.eciAmount ?? '',
          eciBand: parsed.eciBand ?? null,
          eciUseBand: parsed.eciBand !== null,
          hasLife: parsed.hasLife ?? null,
          lifeAmount: parsed.lifeAmount ?? '',
          lifeBand: parsed.lifeBand ?? null,
          lifeUseBand: parsed.lifeBand !== null,
          outstandingDebt: parsed.outstandingDebt ?? '',
          monthlyLoanPayments: parsed.monthlyLoanPayments ?? '',
          monthlyPremium: parsed.monthlyPremium ?? '',
          yearlyPremium: parsed.yearlyPremium ?? '',
          premiumMode: parsed.premiumMode ?? 'monthly',
          hasDI: parsed.hasDI ?? null,
          diMonthlyBenefit: parsed.diMonthlyBenefit ?? '',
          primaryConcern: parsed.primaryConcern ?? null,
          filledFrom: loadToolInputs('insure')?.filledFrom ?? {},
        })
        sessionStorage.removeItem('iga_recheck')
      } else {
        // No in-session recheck handoff — fall back to whatever was
        // durably saved (scoped to the active profile) the last time
        // this check was submitted.
        const savedInputs = loadToolInputs('insure')
        const known = knownBasics(loadMyNumbers())
        const filledFrom = {
          age: known.age,
          annualIncome: known.monthlySalary ? String(Number(known.monthlySalary) * 12) : '',
          outstandingDebt: known.outstandingDebt,
          monthlyLoanPayments: known.monthlyLoans,
        }
        const next = fillKnown({ ...INITIAL, ...savedInputs }, filledFrom, savedInputs?.filledFrom)
        setForm({ ...next.form, filledFrom })
        setFilled(next.filled)
        setRestoredFromSave(!!savedInputs)
        // A link to a later step only makes sense once the ones before it are answered.
        const wanted = stepInUrl()
        const open = Math.min(wanted, firstOpenStep(next.form))
        if (open !== wanted) window.history.replaceState(null, '', open === 1 ? window.location.pathname : `?step=${open}`)
        showStep(open)
      }
    } catch {}
    setMounted(true)
  }, [])

  // Autosave every keystroke through the wizard, same as DriveReady's own
  // persistence, just scoped to whichever profile is active. Gated on
  // `mounted` so this can't fire (with blank defaults) before the restore
  // effect above has had a chance to apply.
  useEffect(() => {
    if (!mounted) return
    const ok = saveToolInputs('insure', form)
    // Only flash "Saved" when the write actually landed — see tax/page.js.
    if (!ok) return
    setJustSaved(true)
    const t = setTimeout(() => setJustSaved(false), 1400)
    return () => clearTimeout(t)
  }, [mounted, form])

  if (!mounted) return null

  const set = (key: string, val: string|number|boolean|null) => setForm(f => ({ ...f, [key]: val }))
  const totalSteps = step > CORE_STEPS ? ALL_STEPS : CORE_STEPS
  const progress = (step / totalSteps) * 100
  // Still counted when the extra steps are not opened, so say so.
  const alreadyCounted = [
    hasAmount(form.outstandingDebt) || hasAmount(form.monthlyLoanPayments) ? 'loans' : null,
    hasAmount(form.monthlyPremium) || hasAmount(form.yearlyPremium) ? 'premiums' : null,
    form.hasDI === 'yes' ? 'disability cover' : null,
  ].filter((x): x is string => x !== null)
  const inc = parseNum(form.annualIncome)
  const profileBenchmarks = getProfileBenchmarks(form.riskProfile)

  // Dynamic band options based on income and the selected risk profile
  function ciBands() {
    if (inc && inc > 0) {
      const low  = Math.round(inc * profileBenchmarks.ciPartialMultiple)
      const high = Math.round(inc * profileBenchmarks.ciAdequateMultiple)
      return [
        { value: 'low',     label: `Less than ${fmtAmount(low)}` },
        { value: 'partial', label: `${fmtAmount(low)} – ${fmtAmount(high)}` },
        { value: 'high',    label: `More than ${fmtAmount(high)}` },
      ]
    }
    return [
      { value: 'low',     label: 'Less than S$100k' },
      { value: 'partial', label: 'S$100k – S$300k' },
      { value: 'high',    label: 'More than S$300k' },
    ]
  }

  function eciBands() {
    if (inc && inc > 0) {
      const low = Math.round(inc * BENCHMARKS.ECI_SOME_RATIO)
      const mid = Math.round(inc * BENCHMARKS.ECI_STRONG_RATIO)
      return [
        { value: 'low',  label: `Less than ${fmtAmount(low)}` },
        { value: 'mid',  label: `${fmtAmount(low)} – ${fmtAmount(mid)}` },
        { value: 'high', label: `More than ${fmtAmount(mid)}` },
      ]
    }
    return [
      { value: 'low',  label: 'Less than S$50k' },
      { value: 'mid',  label: 'S$50k – S$100k' },
      { value: 'high', label: 'More than S$100k' },
    ]
  }

  function lifeBands() {
    if (inc && inc > 0) {
      const low  = Math.round(inc * profileBenchmarks.lifePartialMultiple)
      const high = Math.round(inc * profileBenchmarks.lifeAdequateMultiple)
      return [
        { value: 'low',     label: `Less than ${fmtAmount(low)}` },
        { value: 'partial', label: `${fmtAmount(low)} – ${fmtAmount(high)}` },
        { value: 'high',    label: `More than ${fmtAmount(high)}` },
      ]
    }
    return [
      { value: 'low',     label: 'Less than S$450k' },
      { value: 'partial', label: 'S$450k – S$810k' },
      { value: 'high',    label: 'More than S$810k' },
    ]
  }

  function buildInputs() {
    return {
      age: parseInt(form.age) || null,
      annualIncome: parseNum(form.annualIncome),
      incomeMode: form.incomeMode,
      hasHosp: form.hasHosp,
      riskProfile: form.riskProfile ?? 'balanced',
      hasDependents: form.hasDependents,
      hasCI: form.hasCI,
      ciAmount: form.ciUseBand ? null : parseNum(form.ciAmount),
      ciBand: form.ciUseBand ? form.ciBand : null,
      hasECI: form.hasECI ?? 'no',
      eciAmount: form.eciUseBand ? null : parseNum(form.eciAmount),
      eciBand: form.eciUseBand ? form.eciBand : null,
      hasLife: form.hasLife,
      lifeAmount: form.lifeUseBand ? null : parseNum(form.lifeAmount),
      lifeBand: form.lifeUseBand ? form.lifeBand : null,
      outstandingDebt: parseNum(form.outstandingDebt) || 0,
      monthlyLoanPayments: parseNum(form.monthlyLoanPayments) || 0,
      monthlyPremium: parseNum(form.monthlyPremium),
      yearlyPremium: parseNum(form.yearlyPremium),
      premiumMode: form.premiumMode,
      hasDI: form.hasDI,
      diMonthlyBenefit: parseNum(form.diMonthlyBenefit),
      primaryConcern: form.primaryConcern,
    }
  }

  function handleSubmit() {
    const open = firstOpenStep(form)
    if (open <= CORE_STEPS) { goTo(open); return }
    const inputs = buildInputs()
    sessionStorage.setItem('iga_inputs', JSON.stringify(inputs))
    router.push('/insure/loading')
  }

  function next() {
    if (step !== CORE_STEPS && step < ALL_STEPS) goTo(step + 1)
    else handleSubmit()
  }

  function back() {
    if (step > 1 && stepsBehind.current > 0) window.history.back()
    else if (step > 1) {
      window.history.replaceState(null, '', step === 2 ? window.location.pathname : `?step=${step - 1}`)
      showStep(step - 1)
    }
    else router.push('/insure')
  }

  // ── Step renderers ──────────────────────────────────────────────────────────

  function renderStep() {
    switch (step) {

      case 1: return (
        <>
          <label htmlFor="ic-age" style={s.label}>How old are you?</label>
          <p style={s.hint}>Helps us tailor the guidance in your results.</p>
          <input
            id="ic-age"
            type="number"
            inputMode="numeric"
            placeholder="e.g. 28"
            value={form.age}
            onChange={e => set('age', e.target.value)}
            style={{ ...s.input, marginBottom: '20px' }}
            min={16}
            max={100}
          />

          <hr style={s.divider} />

          <label htmlFor="ic-income" style={s.label}>What is your income?</label>
          <p style={s.hint}>
            Your gross salary in SGD. Tip: type <strong>60k</strong> for $60,000
            or <strong>1.2m</strong> for $1,200,000.
          </p>

          {/* Annual / Monthly toggle — annualIncome always stores the annual
              figure; the toggle only changes how it's displayed/entered. */}
          <div role="group" aria-label="Income shown as" style={s.toggle}>
            {[
              { value: 'annual',  label: 'Annual' },
              { value: 'monthly', label: 'Monthly' },
            ].map(tab => (
              <button
                key={tab.value}
                onClick={() => set('incomeMode', tab.value)}
                style={s.toggleBtn((form.incomeMode ?? 'annual') === tab.value)}
                aria-pressed={(form.incomeMode ?? 'annual') === tab.value}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <AmountInput
            id="ic-income"
            key={form.incomeMode ?? 'annual'}
            value={form.incomeMode === 'monthly'
              ? (parseNum(form.annualIncome) ? Math.round(parseNum(form.annualIncome) / 12) : '')
              : form.annualIncome}
            onChange={(v: any) => {
              if (form.incomeMode === 'monthly') {
                set('annualIncome', v ? v * 12 : null)
              } else {
                set('annualIncome', v)
              }
            }}
            placeholder={form.incomeMode === 'monthly' ? 'e.g. 5k' : 'e.g. 60k'}
          />

          {parseNum(form.annualIncome) > 0 && (
            <p style={s.convertedAmount}>
              {form.incomeMode === 'monthly'
                ? `≈ S$${parseNum(form.annualIncome).toLocaleString('en-SG')} / year`
                : `≈ S$${Math.round(parseNum(form.annualIncome) / 12).toLocaleString('en-SG')} / month`
              }
            </p>
          )}

          <p style={{
            fontSize: '12px',
            color: 'var(--color-faint)',
            margin: '8px 0 0',
            display: 'flex',
            alignItems: 'center',
            gap: '4px',
          }}>
            <span style={{ color: 'var(--color-accent)' }}>✓</span>
            Your income stays in this browser and is never sent anywhere.
          </p>
        </>
      )

      case 2: return (
        <>
          <label id="ic-q-hospital" style={s.label}>Do you have hospitalisation insurance?</label>
          <p style={s.hint}>
            This includes MediShield Life top-ups and Integrated Shield Plans
            (AIA, Prudential, NTUC, etc.).
          </p>
          <div role="group" aria-labelledby="ic-q-hospital" style={s.optionGrid}>
            {[
              { value: 'yes',    label: "Yes, I'm covered",     sub: null },
              { value: 'no',     label: "No, I don't have any", sub: null },
              { value: 'unsure', label: 'Not sure',              sub: "All S'pore Citizens & PRs have MediShield Life. Check if you have an Integrated Shield Plan on top." },
            ].map(opt => (
              <button
                key={opt.value}
                style={s.option(form.hasHosp === opt.value)}
                aria-pressed={form.hasHosp === opt.value}
                onClick={() => set('hasHosp', opt.value)}
              >
                <span style={{ display: 'block', fontWeight: form.hasHosp === opt.value ? '600' : '400' }}>
                  {opt.label}
                </span>
                {opt.sub && (
                  <span style={{
                    display: 'block',
                    fontSize: '12px',
                    fontWeight: '400',
                    color: form.hasHosp === opt.value ? 'var(--color-accent)' : 'var(--color-faint)',
                    marginTop: '4px',
                    lineHeight: 1.4,
                  }}>
                    {opt.sub}
                  </span>
                )}
              </button>
            ))}
          </div>
        </>
      )

      case 3: return (
        <>
          <label id="ic-q-dependents" style={s.label}>Who depends on your income?</label>
          <p style={s.hint}>
            This changes how much life/TPD cover you actually need: the
            benchmark drops a lot if no one relies on your income.
          </p>
          <div role="group" aria-labelledby="ic-q-dependents" style={s.optionGrid}>
            {[
              { value: 'yes',    label: 'Yes: spouse, children, or parents' },
              { value: 'no',     label: "No one depends on my income" },
              { value: 'unsure', label: "I'm not sure" },
            ].map(opt => (
              <button
                key={opt.value}
                style={s.option(form.hasDependents === opt.value)}
                aria-pressed={form.hasDependents === opt.value}
                onClick={() => set('hasDependents', opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <MoreDetail
            title="How cautious to be"
            fields={[{ name: `${RISK_PROFILES[form.riskProfile as keyof typeof RISK_PROFILES]?.label ?? ''} risk setting`, changed: form.riskProfile !== 'balanced', assume: 'the balanced setting most planners use' }]}
          >
          <label id="ic-q-risk" style={s.label}>How would you describe your risk tolerance?</label>
          <p style={s.hint}>
            This scales the coverage benchmarks up or down. &quot;Balanced&quot; is the
            standard most financial planners use. Change it if you want to
            deviate from that norm.
          </p>
          <div role="group" aria-labelledby="ic-q-risk" style={s.optionGrid}>
            {Object.entries(RISK_PROFILES).map(([key, profile]) => (
              <button
                key={key}
                style={s.option(form.riskProfile === key)}
                aria-pressed={form.riskProfile === key}
                onClick={() => set('riskProfile', key)}
              >
                <span style={{ display: 'block', fontWeight: form.riskProfile === key ? '600' : '400' }}>
                  {profile.label}
                </span>
                <span style={{
                  display: 'block',
                  fontSize: '12px',
                  fontWeight: '400',
                  color: form.riskProfile === key ? 'var(--color-accent)' : 'var(--color-faint)',
                  marginTop: '4px',
                  lineHeight: 1.4,
                }}>
                  {profile.description} (CI {profile.ciMultiple}× · Life {profile.lifeMultiple}× income)
                </span>
              </button>
            ))}
          </div>
          </MoreDetail>
        </>
      )

      case 4: return (
        <>
          <label id="ic-q-ci" style={s.label}>Do you have critical illness (CI) coverage?</label>
          <p style={s.hint}>
            A CI policy pays a lump sum on diagnosis of major illnesses like
            cancer, heart attack, or stroke.
          </p>
          <div role="group" aria-labelledby="ic-q-ci" style={s.optionGrid}>
            {[
              { value: 'yes',    label: 'Yes' },
              { value: 'no',     label: 'No' },
              { value: 'unsure', label: 'Not sure' },
            ].map(opt => (
              <button
                key={opt.value}
                style={s.option(form.hasCI === opt.value)}
                aria-pressed={form.hasCI === opt.value}
                onClick={() => set('hasCI', opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {form.hasCI === 'yes' && (
            <>
              <hr style={s.divider} />
              <p id="ic-ci-amt" style={s.sectionLabel}>CI sum assured</p>
              {!form.ciUseBand ? (
                <AmountInput
                  labelledBy="ic-ci-amt"
                  value={form.ciAmount}
                  onChange={(v: any) => set('ciAmount', v)}
                  placeholder="e.g. 200k"
                  onUnknown={() => set('ciUseBand', true)}
                />
              ) : (
                <>
                  <BandSelector
                    labelledBy="ic-ci-amt"
                    value={form.ciBand}
                    onChange={(v: any) => set('ciBand', v)}
                    options={ciBands()}
                  />
                  <button
                    style={s.unknownLink}
                    onClick={() => { set('ciUseBand', false); set('ciBand', null) }}
                  >
                    I know the exact amount
                  </button>
                </>
              )}

              <hr style={s.divider} />
              <ECITooltip />
              <p id="ic-q-eci" style={s.sectionLabel}>Do you also have early critical illness (ECI)?</p>
              <div role="group" aria-labelledby="ic-q-eci" style={s.optionGrid}>
                {[
                  { value: 'yes', label: 'Yes' },
                  { value: 'no',  label: 'No' },
                ].map(opt => (
                  <button
                    key={opt.value}
                    style={s.option(form.hasECI === opt.value)}
                    aria-pressed={form.hasECI === opt.value}
                    onClick={() => set('hasECI', opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {form.hasECI === 'yes' && (
                <>
                  <p id="ic-eci-amt" style={{ ...s.sectionLabel, marginTop: '16px' }}>ECI sum assured</p>
                  {!form.eciUseBand ? (
                    <AmountInput
                      labelledBy="ic-eci-amt"
                      value={form.eciAmount}
                      onChange={(v: any) => set('eciAmount', v)}
                      placeholder="e.g. 75k"
                      onUnknown={() => set('eciUseBand', true)}
                    />
                  ) : (
                    <>
                      <BandSelector
                        labelledBy="ic-eci-amt"
                        value={form.eciBand}
                        onChange={(v: any) => set('eciBand', v)}
                        options={eciBands()}
                      />
                      <button
                        style={s.unknownLink}
                        onClick={() => { set('eciUseBand', false); set('eciBand', null) }}
                      >
                        I know the exact amount
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </>
      )

      case 5: return (
        <>
          <label id="ic-q-life" style={s.label}>Do you have life or TPD coverage?</label>
          <p style={s.hint}>
            Life insurance pays out on death. Total Permanent Disability (TPD)
            pays if you can no longer work.
          </p>
          <div role="group" aria-labelledby="ic-q-life" style={s.optionGrid}>
            {[
              { value: 'yes',    label: 'Yes' },
              { value: 'no',     label: 'No' },
              { value: 'unsure', label: 'Not sure' },
            ].map(opt => (
              <button
                key={opt.value}
                style={s.option(form.hasLife === opt.value)}
                aria-pressed={form.hasLife === opt.value}
                onClick={() => set('hasLife', opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {form.hasLife === 'yes' && (
            <>
              <hr style={s.divider} />
              <p id="ic-life-amt" style={s.sectionLabel}>Life / TPD sum assured</p>
              {!form.lifeUseBand ? (
                <AmountInput
                  labelledBy="ic-life-amt"
                  value={form.lifeAmount}
                  onChange={(v: any) => set('lifeAmount', v)}
                  placeholder="e.g. 500k"
                  onUnknown={() => set('lifeUseBand', true)}
                />
              ) : (
                <>
                  <BandSelector
                    labelledBy="ic-life-amt"
                    value={form.lifeBand}
                    onChange={(v: any) => set('lifeBand', v)}
                    options={lifeBands()}
                  />
                  <button
                    style={s.unknownLink}
                    onClick={() => { set('lifeUseBand', false); set('lifeBand', null) }}
                  >
                    I know the exact amount
                  </button>
                </>
              )}
            </>
          )}
        </>
      )

      case 6: return (
        <>
          <label htmlFor="ic-debt" style={s.label}>Do you have any outstanding loans?</label>
          <p style={s.hint}>
            Mortgage, car loan, personal loan, education loan: the total you
            still owe. Optional. This raises your Life/TPD benchmark, because
            that cover can clear your debts so no one inherits them.
          </p>
          <AmountInput
            id="ic-debt"
            value={form.outstandingDebt}
            onChange={(v: any) => set('outstandingDebt', v)}
            placeholder="e.g. 300k"
          />

          <label htmlFor="ic-loan-payments" style={{ ...s.label, marginTop: 28 }}>
            What do you pay towards these loans each month?
          </label>
          <p style={s.hint}>
            Add up all your monthly instalments. Optional. A critical illness
            payout doesn&apos;t clear a loan, but it can keep the instalments
            paid while you can&apos;t work, so we add {BENCHMARKS.CI_LOAN_COVER_MONTHS} months
            of them to your CI benchmark.
          </p>
          <AmountInput
            id="ic-loan-payments"
            value={form.monthlyLoanPayments}
            onChange={(v: any) => set('monthlyLoanPayments', v)}
            placeholder="e.g. 2,500"
          />
        </>
      )

      case 7: return (
        <>
          <label htmlFor="ic-premium" style={s.label}>How much do you pay for all policies?</label>
          <p style={s.hint}>
            Add up all your insurance premiums: life, CI, hospitalisation, etc.
            Optional but improves your score accuracy.
          </p>

          <div role="group" aria-label="Premium shown as" style={s.toggle}>
            {[
              { value: 'monthly', label: 'Monthly' },
              { value: 'yearly',  label: 'Yearly' },
            ].map(tab => (
              <button
                key={tab.value}
                onClick={() => {
                  set('premiumMode', tab.value)
                  if (tab.value === 'yearly' && form.monthlyPremium) {
                    set('yearlyPremium', parseNum(form.monthlyPremium) * 12)
                  }
                  if (tab.value === 'monthly' && form.yearlyPremium) {
                    set('monthlyPremium', Math.round(parseNum(form.yearlyPremium) / 12))
                  }
                }}
                style={s.toggleBtn((form.premiumMode ?? 'monthly') === tab.value)}
                aria-pressed={(form.premiumMode ?? 'monthly') === tab.value}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <AmountInput
            id="ic-premium"
            key={form.premiumMode}
            value={form.premiumMode === 'yearly' ? form.yearlyPremium : form.monthlyPremium}
            onChange={(v: any) => {
              if (form.premiumMode === 'yearly') {
                set('yearlyPremium', v)
                set('monthlyPremium', v ? Math.round(v / 12) : null)
              } else {
                set('monthlyPremium', v)
                set('yearlyPremium', v ? v * 12 : null)
              }
            }}
            placeholder={form.premiumMode === 'yearly' ? 'e.g. 4,200' : 'e.g. 350'}
          />

          {(form.premiumMode === 'yearly'
            ? parseNum(form.yearlyPremium)
            : parseNum(form.monthlyPremium)) > 0 && (
            <p style={s.convertedAmount}>
              {form.premiumMode === 'yearly'
                ? `≈ S$${Math.round((parseNum(form.yearlyPremium) ?? 0) / 12).toLocaleString('en-SG')} / month`
                : `≈ S$${((parseNum(form.monthlyPremium) ?? 0) * 12).toLocaleString('en-SG')} / year`
              }
            </p>
          )}
        </>
      )

      case 8: return (
        <>
          <label id="ic-q-di" style={s.label}>Do you have disability income (DI) insurance?</label>
          <p style={s.hint}>
            Optional, and doesn&apos;t affect your main score, but a temporary
            disability that keeps you off work isn&apos;t covered by CI (which
            needs a diagnosis) or hospitalisation (which only covers the
            hospital stay).
          </p>
          <div role="group" aria-labelledby="ic-q-di" style={s.optionGrid}>
            {[
              { value: 'yes',    label: 'Yes' },
              { value: 'no',     label: 'No' },
              { value: 'unsure', label: 'Not sure' },
            ].map(opt => (
              <button
                key={opt.value}
                style={s.option(form.hasDI === opt.value)}
                aria-pressed={form.hasDI === opt.value}
                onClick={() => set('hasDI', opt.value)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          {form.hasDI === 'yes' && (
            <>
              <hr style={s.divider} />
              <p id="ic-di-amt" style={s.sectionLabel}>Monthly benefit amount</p>
              <AmountInput
                labelledBy="ic-di-amt"
                value={form.diMonthlyBenefit}
                onChange={(v: any) => set('diMonthlyBenefit', v)}
                placeholder="e.g. 3,000"
              />
            </>
          )}
        </>
      )

      default: return null
    }
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  const isLastStep = step === CORE_STEPS || step === ALL_STEPS
  const isOptional = step === 3 || step === 6 || step === 7 || step === 8
  const missing = missingAt(step, form)
  const waiting = missing.length > 0
  // The button says what is missing; pressing it goes there.
  const goToMissing = () => {
    const el = document.getElementById(missing[0].id)
    const target = el?.matches('input') ? el : document.querySelector<HTMLElement>(`[aria-labelledby="${missing[0].id}"]:is(input), [aria-labelledby="${missing[0].id}"] button`)
    target?.focus()
  }

  return (
    <div style={s.page}>

<ShellHeader
  onBack={back}
  step={`${step} of ${totalSteps}`}
  below={(
    <div style={{ padding: '0 24px 12px' }}>
      <div style={s.progressTrack}>
        <div style={s.progressFill(progress)} />
      </div>
      <p style={{
        fontSize: '12px',
        color: 'var(--color-faint)',
        margin: '8px 0 0',
        textAlign: 'center',
      }}>
        Educational tool · No login required · No data sent to any server
      </p>
    </div>
  )}
/>

      <div style={{
        ...s.card,
        marginLeft: 'auto',
        marginRight: 'auto',
        marginTop: '24px',
        width: 'calc(100% - 32px)',
      }}>
        <h1 className="sr-only">InsureCheck: your insurance score, step {step} of {totalSteps}</h1>
        {step === 1 && <FormNote restored={restoredFromSave} filled={filled} />}
        {/* Keyed, so one step's amount field never shows another step's text. */}
        <Fragment key={step}>{renderStep()}</Fragment>

        <button
          style={s.nextBtn(waiting)}
          onClick={waiting ? goToMissing : next}
        >
          {waiting ? missingLabel(missing) : isLastStep ? 'Get my score \u2192' : 'Next \u2192'}
        </button>

        <p style={{
          marginTop: '10px', fontSize: '12px', textAlign: 'center',
          color: justSaved ? 'var(--color-accent)' : 'var(--color-faint)',
          fontWeight: justSaved ? 700 : 400, transition: 'color 0.4s ease',
        }}>
          {justSaved ? 'Saved on this device \u2713' : 'Saved on this device as you go.'}
        </p>

        {isOptional && (
          <button style={s.skipLink} onClick={next}>
            Skip this question
          </button>
        )}
        {step === CORE_STEPS && !waiting && (
          <>
            <button style={s.skipLink} onClick={() => goTo(CORE_STEPS + 1)}>
              Sharpen it first: loans, premiums and disability cover (3 optional steps)
            </button>
            {alreadyCounted.length > 0 && (
              <p style={{ ...s.hint, margin: '8px 0 0', textAlign: 'center' }}>Already counting your {listOf(alreadyCounted)}.</p>
            )}
          </>
        )}
      </div>

      <div style={{ textAlign: 'center', marginTop: '20px' }}>
  <p style={{ ...s.privacyNote, marginBottom: '4px' }}>
    Your answers stay on this device. Nothing is sent anywhere.
  </p>
  <p style={{ fontSize: '12px', color: 'var(--color-faint)', margin: '0 0 6px' }}>
    Educational tool only · Not affiliated with any insurer or MAS-licensed entity
  </p>
  <p style={{ fontSize: '12px', color: 'var(--color-faint)', margin: 0 }}>
    <span style={{
      fontFamily: 'var(--font-ndtm)',
      fontWeight: '600',
      letterSpacing: '0.06em',
    }}>
      NDTM
    </span>
    {' '}· Built for Singapore
  </p>
</div>

    </div>
  )
}