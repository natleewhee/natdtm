'use client'

// /start — "Set up my numbers" (super-app plan U9). One page is enough: age
// and salary. Ticking CPF, a home, a car or savings adds one page for each,
// and every page can save and finish. The answers are written to every tool's
// slot through src/lib/shared/onboarding.ts and the user lands on the dashboard.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import ShellHeader from '@/components/shared/ShellHeader'
import ProfileScope from '@/components/shared/ProfileScope'
import { MoneyInput, NumberInput, Segmented } from '@/components/shared/inputs'
import { loadMyNumbers, saveModule, saveToolInputs, clearSynced } from '@/lib/shared/profile'
import { summarise } from '@/lib/ledger/summary'
import { rememberSave } from '@/components/shared/dashboard/SavedNote'
import MoreDetail from '@/components/shared/MoreDetail'
import { hasAmount } from '@/lib/shared/moreDetail'
import { answersFrom, planOnboarding, applyOnboarding } from '@/lib/shared/onboarding'

type PickId = 'cpf' | 'home' | 'car' | 'money'

const FIRST = { id: 'you', title: 'Start with two numbers', why: 'Your age and salary are enough to see your take-home pay and tax. Everything else is up to you.' }

/** What someone can add; each one ticked is one more page. */
const EXTRAS: { id: PickId, title: string, why: string, pick: string, adds: string, keys: string[] }[] = [
  { id: 'cpf', title: 'Your CPF', why: 'Find these in the CPF app under "My balances".', pick: 'CPF balances', adds: 'For net worth and retirement', keys: ['cpfOA', 'cpfSA', 'cpfMA'] },
  { id: 'home', title: 'Your home', why: 'For net worth and how much of your pay goes to loans.', pick: 'A home I own', adds: 'For net worth and your debt limit', keys: ['homeValue', 'homeLoan', 'homeInstalment', 'homeCpf'] },
  { id: 'car', title: 'Your car', why: 'Car loans count towards the bank\'s 55% debt limit.', pick: 'A car I own', adds: 'For net worth and your debt limit', keys: ['carValue', 'carLoan', 'carInstalment'] },
  { id: 'money', title: 'Savings and spending', why: 'What you have in the bank and invested, and what a normal month costs, excluding loans.', pick: 'Savings, investments and spending', adds: 'For net worth and what you have left each month', keys: ['cash', 'investments', 'monthlyInvesting', 'monthlySpend'] },
]

const isBlank = (v: any) => String(v ?? '').trim() === ''

function StartForm() {
  const router = useRouter()
  const [before] = useState(() => answersFrom(loadMyNumbers()))
  const [a, setA] = useState(before)
  const [picks, setPicks] = useState<Record<PickId, boolean>>(() => {
    const has = (id: PickId) => EXTRAS.find((x) => x.id === id)!.keys.some((k) => !isBlank((before as Record<string, any>)[k]))
    return { cpf: has('cpf'), home: before.home !== 'none', car: before.car !== 'none', money: has('money') }
  })
  const [step, setStep] = useState(0)
  const [error, setError] = useState<any>(null)
  const set = (k: string) => (e: Record<string, any>) => setA((s) => ({ ...s, [k]: e.target.value }))
  const pick = (k: string) => (v: any) => setA((s) => ({ ...s, [k]: v }))
  const steps = [FIRST, ...EXTRAS.filter((x) => picks[x.id])]
  const s = steps[step]
  const last = step === steps.length - 1

  const togglePick = (id: PickId) => {
    const on = !picks[id]
    setPicks((p) => ({ ...p, [id]: on }))
    if (id === 'home') pick('home')(on ? (before.home !== 'none' ? before.home : 'hdb') : 'none')
    if (id === 'car') pick('car')(on ? 'own' : 'none')
  }

  // Unticking CPF or savings only skips the page: figures already saved stay,
  // and anything typed there and then unticked is not used.
  const answers = useMemo(() => {
    const out: Record<string, any> = { ...a }
    for (const x of EXTRAS) {
      // Ticked but left empty: there is no home or car to save yet.
      if (x.id === 'home' || x.id === 'car') {
        if (before[x.id] === 'none' && x.keys.every((k) => isBlank(out[k]))) out[x.id] = 'none'
        continue
      }
      if (!picks[x.id]) for (const k of x.keys) out[k] = (before as Record<string, any>)[k]
    }
    return out
  }, [a, picks, before])

  // A new step starts at its own heading, not wherever the last one was scrolled to.
  const headingRef = useRef<HTMLHeadingElement | null>(null)
  const firstStep = useRef(true)
  useEffect(() => {
    if (firstStep.current) { firstStep.current = false; return }
    window.scrollTo(0, 0)
    headingRef.current?.focus({ preventScroll: true })
  }, [step])

  const netWorthIn = () => summarise(loadMyNumbers()).tiles.find((t: any) => t.id === 'netWorth')?.value ?? null

  const finish = () => {
    const given = (x: Record<string, any>) => Object.entries(x).some(([k, v]) => !['residency', 'home', 'car'].includes(k) && !isBlank(v))
    if (!given(answers) && !given(before)) { setError('Nothing to save yet. Add at least your age or your salary.'); return }
    const worthBefore = netWorthIn()
    const plan = planOnboarding(answers, loadMyNumbers())
    const ok = applyOnboarding(plan, { saveModule, saveToolInputs, clearSynced })
    if (!ok) { setError('Your browser would not save these numbers (storage may be full or blocked). Nothing was changed.'); return }
    rememberSave(worthBefore)
    router.push('/')
  }

  const next = (e: FormEvent) => {
    e.preventDefault()
    if (last) finish()
    else setStep(step + 1)
  }

  const preview = useMemo(() => planOnboarding(answers, {}), [answers])

  return (
    <form className="start-wrap" onSubmit={next} noValidate>
      <p className="start-progress" aria-live="polite">{steps.length === 1 ? 'Just this page' : `Step ${step + 1} of ${steps.length}`}</p>
      <div className="start-bar" aria-hidden="true"><span style={{ width: `${((step + 1) / steps.length) * 100}%` }} /></div>
      <h1 className="start-title" ref={headingRef} tabIndex={-1}>{s.title}</h1>
      <p className="start-why">{s.why}</p>

      <div className="start-fields">
        {s.id === 'you' && (<>
          <NumberInput id="ob-age" label="Age" value={a.age} onChange={set('age')} suffix="yrs" />
          <MoneyInput id="ob-salary" label="Monthly gross salary" value={a.monthlySalary} onChange={set('monthlySalary')} hint="Before CPF is taken out." />
          <MoreDetail
            title="Bonus and residency"
            fields={[
              { name: 'annual bonus', changed: hasAmount(a.annualBonus), assume: 'no bonus' },
              { name: 'foreigner status', changed: a.residency === 'foreigner', assume: "you're a citizen or PR" },
            ]}
          >
            <div className="start-fields">
              <MoneyInput id="ob-bonus" label="Annual bonus" value={a.annualBonus} onChange={set('annualBonus')} />
              <div>
                <span id="ob-residency-label" className="start-label">Residency</span>
                <Segmented labelledBy="ob-residency-label" value={a.residency} onChange={pick('residency')} options={[{ value: 'citizen', label: 'Citizen / PR' }, { value: 'foreigner', label: 'Foreigner' }]} />
              </div>
            </div>
          </MoreDetail>
          <fieldset style={{ border: 'none', margin: '8px 0 0', padding: 0, minWidth: 0 }}>
            <legend className="start-label" style={{ padding: 0 }}>Anything to add? Each one is a short page.</legend>
            <div className="start-picks">
              {EXTRAS.map((x) => (
                <label key={x.id} className="start-pick">
                  <input type="checkbox" checked={picks[x.id]} onChange={() => togglePick(x.id)} />
                  <span>
                    <span className="start-pick-name">{x.pick}</span>
                    <span className="start-pick-why">{x.adds}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
          {a.home === 'none' && before.home !== 'none' && (
            <p className="start-assumed" role="status">Saving will remove the home and home loan from your numbers.</p>
          )}
          {a.car === 'none' && before.car !== 'none' && (
            <p className="start-assumed" role="status">Saving will remove the car and car loan from your numbers.</p>
          )}
        </>)}
        {s.id === 'cpf' && (<>
          <MoneyInput id="ob-oa" label="Ordinary Account (OA)" value={a.cpfOA} onChange={set('cpfOA')} />
          <MoneyInput id="ob-sa" label="Special Account (SA)" value={a.cpfSA} onChange={set('cpfSA')} />
          <MoneyInput id="ob-ma" label="MediSave Account (MA)" value={a.cpfMA} onChange={set('cpfMA')} />
        </>)}
        {s.id === 'home' && (<>
          <div>
            <span id="ob-home-label" className="start-label">What kind of home?</span>
            <Segmented labelledBy="ob-home-label" value={a.home} onChange={pick('home')} options={[{ value: 'hdb', label: 'HDB' }, { value: 'private', label: 'Private' }]} />
          </div>
          <MoneyInput id="ob-home-value" label="What it would sell for today" value={a.homeValue} onChange={set('homeValue')} />
          <MoneyInput id="ob-home-loan" label="Loan still outstanding" value={a.homeLoan} onChange={set('homeLoan')} />
          <MoneyInput id="ob-home-instalment" label="Monthly instalment (optional)" value={a.homeInstalment} onChange={set('homeInstalment')} hint="Leave blank and I'll estimate it at 3% over 25 years." />
          <MoneyInput id="ob-home-cpf" label="Of that, paid from CPF each month (optional)" value={a.homeCpf} onChange={set('homeCpf')} hint="From your Ordinary Account. This part doesn't come out of your take-home pay." />
        </>)}
        {s.id === 'car' && (<>
          <MoneyInput id="ob-car-value" label="What it is worth today" value={a.carValue} onChange={set('carValue')} hint="Roughly its PARF/COE rebate plus resale margin." />
          <MoneyInput id="ob-car-loan" label="Car loan outstanding" value={a.carLoan} onChange={set('carLoan')} />
          <MoneyInput id="ob-car-instalment" label="Monthly car instalment" value={a.carInstalment} onChange={set('carInstalment')} />
        </>)}
        {s.id === 'money' && (<>
          <MoneyInput id="ob-cash" label="Cash in the bank" value={a.cash} onChange={set('cash')} hint="Savings, fixed deposits, emergency fund." />
          <MoneyInput id="ob-investments" label="Invested today (stocks, ETFs, funds)" value={a.investments} onChange={set('investments')} />
          <MoneyInput id="ob-investing" label="Invested each month" value={a.monthlyInvesting} onChange={set('monthlyInvesting')} />
          <MoneyInput id="ob-spend" label="A normal month's spending, excluding loans" value={a.monthlySpend} onChange={set('monthlySpend')} hint="Food, transport, bills, everything else." />
        </>)}
      </div>

      {preview.assumed.length > 0 && (
        <p className="start-assumed">To fill the gaps I&apos;ll assume {preview.assumed.join(', and ')}. You can change it in each tool.</p>
      )}
      {error && <p className="start-error" role="alert">{error}</p>}

      <div className="start-nav">
        {step > 0
          ? <button type="button" className="start-back" onClick={() => setStep(step - 1)}>Back</button>
          : <Link href="/" className="start-back">Cancel</Link>}
        <div className="start-nav-right">
          {!last && <button type="button" className="start-skip" onClick={finish}>Save and finish</button>}
          <button type="submit" className="start-next">
            {last ? 'Save and see my picture' : 'Next'}
          </button>
        </div>
      </div>
      <p className="start-privacy">Saved only in this browser, in your active profile. Nothing is sent anywhere.</p>
    </form>
  )
}

const noop = () => () => {}

export default function StartPage() {
  // The form seeds itself from localStorage, which the server cannot see;
  // mounting it only after hydration avoids a server/client mismatch.
  const hydrated = useSyncExternalStore(noop, () => true, () => false)
  return (
    <ProfileScope>
      <ShellHeader title="Set up my numbers" />
      {hydrated ? <StartForm /> : <div className="start-wrap" aria-busy="true" />}
    </ProfileScope>
  )
}
