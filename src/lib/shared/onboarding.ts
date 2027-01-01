// src/lib/shared/onboarding.ts
// "Set up my numbers" (/start, super-app plan U9): turns a few short
// answers into writes for every tool slot, so each calculator opens
// already filled in. Pure — planOnboarding() returns the writes and
// applyOnboarding() performs them through the profile store.
//
// Rules:
// - Every answer is optional; a skipped answer writes nothing.
// - Synced numbers (MODULE_SCHEMA slots) are merged onto what the slot
//   already holds, so a later tool run is never clobbered by blanks.
// - A tool's saved form field is updated when it is empty or still shows
//   the figure setup last knew. If you typed something else in the tool,
//   it is left alone.
// - Emptying a field that was filled in, or switching "own" to "No",
//   removes that figure. Leaving a step untouched changes nothing.
// - Derived figures (take-home, tax, marginal rate) come from TaxWise's
//   own engine, not a second approximation.

import { calcTax } from '../tax/calc.ts'
import { taxInputsFromForm } from '../tax/fromForm.ts'
import { monthlyPayment } from './loan.ts'
import { parseMoneyOrNull } from './money.ts'

const n = (v: any) => parseMoneyOrNull(v)

/**
 * @typedef {Object} OnboardingAnswers
 * @property {string|number} [age]
 * @property {'citizen'|'foreigner'} [residency]
 * @property {string|number} [monthlySalary]      gross, per month
 * @property {string|number} [annualBonus]
 * @property {string|number} [cpfOA]
 * @property {string|number} [cpfSA]
 * @property {string|number} [cpfMA]
 * @property {'none'|'hdb'|'private'} [home]
 * @property {string|number} [homeValue]
 * @property {string|number} [homeLoan]           outstanding
 * @property {string|number} [homeInstalment]     monthly; estimated if blank
 * @property {string|number} [homeCpf]            part of the instalment paid from CPF OA
 * @property {'none'|'own'} [car]
 * @property {string|number} [carValue]
 * @property {string|number} [carLoan]            outstanding
 * @property {string|number} [carInstalment]      monthly
 * @property {string|number} [investments]        current balance
 * @property {string|number} [monthlyInvesting]
 * @property {string|number} [cash]               savings in the bank
 * @property {string|number} [monthlySpend]       living costs, excl. loans
 */
export type OnboardingAnswers = {
  age?: string|number
  residency?: 'citizen'|'foreigner'
  monthlySalary?: string|number
  annualBonus?: string|number
  cpfOA?: string|number
  cpfSA?: string|number
  cpfMA?: string|number
  home?: 'none'|'hdb'|'private'
  homeValue?: string|number
  homeLoan?: string|number
  homeInstalment?: string|number
  homeCpf?: string|number
  car?: 'none'|'own'
  carValue?: string|number
  carLoan?: string|number
  carInstalment?: string|number
  investments?: string|number
  monthlyInvesting?: string|number
  cash?: string|number
  monthlySpend?: string|number
  [key: string]: any
}

/** Assumed mortgage terms when only the outstanding loan is known. */
export const DEFAULT_MORTGAGE = { ratePct: 3, remainingYears: 25 }

const str = (v: any) => (v == null || !(Number(v) > 0) ? '' : String(Math.round(Number(v))))

/**
 * The answers a profile already holds, so re-running setup starts from the
 * current figures. Also the "before" that planOnboarding compares against.
 */
export function answersFrom(d: Record<string, any>) {
  const h = d.house, c = d.drive
  const ownsHome = h?.propertyValue > 0 || h?.outstandingBalance > 0 || h?.monthlyInstalment > 0
  const ownsCar = c?.carValue > 0 || c?.loanOutstanding > 0 || c?.monthlyInstalment > 0
  return {
    age: d.tax?.age ? String(d.tax.age) : (d.retire?.inputs?.currentAge ?? ''),
    residency: d.tax?.inputs?.residency === 'foreigner' ? 'foreigner' : 'citizen',
    monthlySalary: str(d.retire?.salary || c?.salary),
    annualBonus: d.tax?.inputs?.annualBonus ?? '',
    cpfOA: str(d.retire?.oaBalance), cpfSA: str(d.retire?.saBalance), cpfMA: str(d.retire?.maBalance),
    home: ownsHome ? (h.propertyType === 'hdb' ? 'hdb' : 'private') : 'none',
    homeValue: str(h?.propertyValue), homeLoan: str(h?.outstandingBalance), homeInstalment: str(h?.monthlyInstalment),
    homeCpf: str(h?.cpfServicing ?? d.flow?.housingCpf),
    car: ownsCar ? 'own' : 'none',
    carValue: str(c?.carValue), carLoan: str(c?.loanOutstanding), carInstalment: str(c?.monthlyInstalment),
    investments: str(d.retire?.investmentBalance), monthlyInvesting: str(d.retire?.monthlyContribution),
    cash: str(d.flow?.liquidSavings), monthlySpend: str(d.flow?.livingExpenses),
  }
}

/** The form field each tool uses for each answer. '' where the answer is blank. */
function toolFields(a: Record<string, any>): Record<string, Record<string, string>> {
  const t = (k: string) => { const v = n(a[k]); return v == null ? '' : String(v) }
  const residency = a.residency === 'foreigner' ? 'foreigner' : 'citizen'
  return {
    tax: { age: t('age'), residency, monthlySalary: t('monthlySalary'), annualBonus: t('annualBonus') },
    drive: { salaryRaw: t('monthlySalary') },
    retire: {
      currentAge: t('age'), residency, salary: t('monthlySalary'), annualBonus: t('annualBonus'),
      startingOA: t('cpfOA'), startingSA: t('cpfSA'), startingMA: t('cpfMA'),
      investmentStart: t('investments'), investmentMonthly: t('monthlyInvesting'),
    },
    flow: {
      age: t('age'), salary: t('monthlySalary'),
      outstandingBalance: t('homeLoan'), monthlyInstalment: t('homeInstalment'), cpfServicing: t('homeCpf'),
      carInstalment: t('carInstalment'), quickAmount: t('monthlySpend'), liquidSavings: t('cash'),
    },
  }
}

const isBlank = (v: any) => v == null || String(v).trim() === ''
const sameValue = (x: any, y: any) => {
  const [p, q] = [n(x), n(y)]
  return p != null && q != null ? Math.round(p) === Math.round(q) : String(x) === String(y)
}

export type OnboardingPlan = {
  /** Slots whose synced figures are forgotten first (a sold car, say). */
  clears: string[]
  modules: Record<string, Record<string, any>>
  inputs: Record<string, Record<string, any>>
  assumed: string[]
}

/**
 * @param {OnboardingAnswers} a
 * @param {object} existing - loadMyNumbers() for the active profile
 */
export function planOnboarding(a: OnboardingAnswers = {}, existing: Record<string, any> = {}): OnboardingPlan {
  const clears: string[] = []
  const modules: Record<string, any> = {}
  const inputs: Record<string, any> = {}
  const assumed: string[] = []
  const before: Record<string, any> = answersFrom(existing)
  const age = n(a.age)
  const residency = a.residency === 'foreigner' ? 'foreigner' : 'citizen'

  // An answer's figure; 0 when a filled-in one was emptied; undefined when
  // it was never given. A key missing from `a` means "not asked".
  const val = (k: string): number | undefined => n(a[k]) ?? (k in a && !isBlank(before[k]) ? 0 : undefined)
  const salary = val('monthlySalary')

  const merge = (slot: string, values: Record<string, unknown>) => {
    const clean = Object.fromEntries(Object.entries(values).filter(([, v]) => v != null))
    if (Object.keys(clean).length === 0) return
    // Keep schema fields the slot already had, then layer the answers on.
    const prev = existing[slot] || {}
    const { inputs: _i, inputsSavedAt: _s, savedAt: _t, ...prevFields } = prev
    modules[slot] = { ...prevFields, ...clean, source: 'onboarding' }
  }

  // Income → TaxWise (exact take-home, tax, marginal rate).
  if (salary) {
    // On top of whatever TaxWise was told (SRS, parents, children, other
    // income): without it, saving setup would undo those reliefs.
    const t = calcTax({ ...taxInputsFromForm(existing.tax?.inputs), monthlySalary: salary, annualBonus: val('annualBonus') || 0, age: age || 30, isForeigner: residency === 'foreigner' })
    if (age == null) assumed.push('age 30 for CPF and tax until you add your age')
    merge('tax', { monthlyTakeHome: t.monthlyTakeHome, annualTax: t.tax, marginalRate: t.marginal, age: age ?? undefined })
  } else if (salary === 0 && existing.tax) {
    clears.push('tax')
  }

  // CPF + investments → RetireWell.
  merge('retire', {
    salary, oaBalance: val('cpfOA'), saBalance: val('cpfSA'), maBalance: val('cpfMA'),
    investmentBalance: val('investments'), monthlyContribution: val('monthlyInvesting'),
  })

  // Home → HouseMuch / MyLedger's house slot.
  if (a.home === 'hdb' || a.home === 'private') {
    const loan = val('homeLoan')
    let instalment = n(a.homeInstalment) ?? undefined
    if (instalment == null && loan) {
      instalment = Math.round(monthlyPayment(loan, DEFAULT_MORTGAGE.ratePct, DEFAULT_MORTGAGE.remainingYears))
      assumed.push(`a ${DEFAULT_MORTGAGE.ratePct}% mortgage over ${DEFAULT_MORTGAGE.remainingYears} years for the home-loan instalment`)
    }
    merge('house', {
      propertyType: a.home, propertyValue: val('homeValue'),
      outstandingBalance: loan, monthlyInstalment: instalment ?? val('homeInstalment'), cpfServicing: val('homeCpf'),
    })
  } else if (a.home === 'none' && before.home !== 'none') {
    // Sold: forget what was owned, but keep a HouseMuch sale's proceeds,
    // which RetireWell can still offer.
    const h = existing.house
    if (h.cashProceeds > 0 || h.totalCPFRefund > 0) {
      merge('house', { propertyValue: 0, outstandingBalance: 0, monthlyInstalment: 0, cpfServicing: 0, tenureRemaining: 0 })
    } else clears.push('house')
  }

  // Car → DriveReady / MyLedger's car slot.
  if (a.car === 'own') {
    merge('drive', { carValue: val('carValue'), loanOutstanding: val('carLoan'), monthlyInstalment: val('carInstalment'), salary })
  } else if (a.car === 'none' && before.car !== 'none') {
    clears.push('drive')
  }

  // Cash and spending → MyLedger's Capacity module (the 'flow' slot).
  merge('flow', { livingExpenses: val('monthlySpend'), liquidSavings: val('cash') })

  // Each tool's own form.
  const now = toolFields(a), was = toolFields(before)
  for (const [tool, fields] of Object.entries(now)) {
    const prev = existing[tool]?.inputs
    // The Capacity module prefills itself until its form is first saved; a
    // partial save would switch that off and leave the rest of it blank.
    if (tool === 'flow' && !prev) continue
    const change: Record<string, any> = {}
    for (const [k, v] of Object.entries(fields)) {
      const typed = prev?.[k]
      if (isBlank(typed)) { if (!isBlank(v)) change[k] = v }
      else if (!sameValue(v, typed) && !isBlank(was[tool][k]) && sameValue(typed, was[tool][k])) change[k] = v
    }
    // A default residency alone isn't an answer worth creating a form for.
    if (Object.keys(change).some((k) => k !== 'residency') || (prev && Object.keys(change).length)) inputs[tool] = { ...prev, ...change }
  }

  return { clears, modules, inputs, assumed }
}

/**
 * Perform the planned writes through the profile store.
 * @param {OnboardingPlan} plan
 * @param {{ saveModule: Function, saveToolInputs: Function, clearSynced: Function }} store
 * @returns {boolean} true when every write landed
 */
export function applyOnboarding(plan: Record<string, any>, store: Record<string, any>): boolean {
  let ok = true
  for (const tool of plan.clears ?? []) ok = store.clearSynced(tool) && ok
  for (const [tool, values] of Object.entries(plan.modules)) ok = store.saveModule(tool, values) && ok
  for (const [tool, values] of Object.entries(plan.inputs)) ok = store.saveToolInputs(tool, values) && ok
  return ok
}
