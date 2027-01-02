// src/lib/ledger/capacity/synced.ts
// The Capacity form starts from what the other tools know, then keeps what
// was typed. This decides, each time it opens, which saved fields should
// move to the other tools' newer figures: the ones nobody has touched since
// they were filled in. Pure.

import { knownBasics } from '../../shared/basics.ts'
import { needsOwnerCheck } from '../../drive/owned.ts'

type Form = Record<string, any>

const whole = (v: unknown) => (v == null || !Number.isFinite(Number(v)) ? '' : String(Math.round(Number(v))))
const above0 = (v: unknown) => (Number(v) > 0 ? whole(v) : '')

/** What the other tools hold for each Capacity field; '' where they hold nothing. */
export function capacityKnown(d: Form): Record<string, string> {
  const house = d.house ?? {}, car = needsOwnerCheck(d.drive) ? {} : d.drive ?? {}
  const loan = above0(house.monthlyInstalment) !== '' || above0(house.outstandingBalance) !== ''
  return {
    age: above0(d.tax?.age),
    // Not this form's own salary, or it would count as another tool's.
    salary: knownBasics({ ...d, flow: null }).monthlySalary,
    outstandingBalance: loan ? whole(house.outstandingBalance) : '',
    rate: loan && house.rate != null ? String(house.rate) : '',
    monthlyInstalment: loan ? whole(house.monthlyInstalment) : '',
    cpfServicing: loan ? whole(house.cpfServicing) : '',
    carInstalment: above0(car.monthlyInstalment),
    insurancePremium: above0(d.insure?.monthlyPremium),
    annualTax: whole(d.tax?.annualTax),
    quickAmount: above0(d.flow?.livingExpenses),
    liquidSavings: above0(d.flow?.liquidSavings),
  }
}

const HOUSE = ['outstandingBalance', 'rate', 'monthlyInstalment', 'cpfServicing']
/** What the form's interest rate starts at when nobody has given one. */
export const DEFAULT_RATE = 2.6
const blank = (v: unknown) => v == null || String(v).trim() === ''

/**
 * The form to show. `saved` is what this profile last had (null the first
 * time), and `saved.synced` the figures it was last filled with. A field
 * that still shows its filled-in figure follows the tool it came from, and
 * goes away with it: a sold car takes its instalment along. A field you
 * changed stays as you typed it.
 */
export function openCapacity(saved: Form | null, d: Form): Form {
  const known = capacityKnown(d)
  const before: Record<string, string> = saved?.synced ?? {}
  const form: Form = { ...(saved ?? {}), synced: known }
  // Filled in and then cleared counts as typed: it stays blank.
  const untouched = (k: string) => (blank(before[k]) ? blank(saved?.[k]) || (k === 'rate' && Number(saved!.rate) === DEFAULT_RATE) : String(saved?.[k] ?? '') === before[k])
  const follow = (k: string) => { if (untouched(k) && (known[k] !== '' || !blank(before[k]))) form[k] = known[k] }

  for (const k of ['age', 'salary', 'liquidSavings']) if (known[k] !== '') follow(k)
  // The spending on file may be this form's own sum from another mode.
  if (known.quickAmount !== '' && (saved?.livingMode ?? 'quick') === 'quick') follow('quickAmount')
  if (known.salary !== '' && form.salary === known.salary && untouched('salary')) form.salaryPrefilled = true

  // A home or car loan is switched on when it first turns up, never again
  // once someone has switched it off.
  const houseFilled = HOUSE.some((k) => k !== 'rate' && (!blank(saved?.[k]) || !blank(before[k])))
  if (known.monthlyInstalment !== '' || known.outstandingBalance !== '') {
    if (!saved?.hasHouse && !houseFilled) Object.assign(form, { hasHouse: true, houseSource: 'auto' }, Object.fromEntries(HOUSE.filter((k) => known[k] !== '').map((k) => [k, known[k]])))
    else if (saved?.houseSource === 'auto') HOUSE.forEach((k) => { if (known[k] !== '') follow(k) })
  } else if (saved?.houseSource === 'auto' && !blank(before.monthlyInstalment) && HOUSE.every((k) => k === 'rate' || untouched(k))) {
    Object.assign(form, { hasHouse: false, houseSource: 'manual', outstandingBalance: '', monthlyInstalment: '', cpfServicing: '' })
  }

  if (known.carInstalment !== '') {
    if (!saved?.hasCar && blank(saved?.carInstalment) && blank(before.carInstalment)) Object.assign(form, { hasCar: true, carSource: 'auto', carInstalment: known.carInstalment })
    else if (saved?.carSource === 'auto') follow('carInstalment')
  } else if (saved?.carSource === 'auto' && !blank(before.carInstalment) && untouched('carInstalment')) {
    Object.assign(form, { hasCar: false, carSource: 'manual', carInstalment: '' })
  }

  // InsureCheck always hands over a monthly figure.
  if (known.insurancePremium !== '' && blank(saved?.insurancePremium) && blank(before.insurancePremium)) {
    Object.assign(form, { insuranceSource: 'auto', insurancePremium: known.insurancePremium, insuranceFrequency: 'monthly' })
  } else if (saved?.insuranceSource === 'auto' && saved.insuranceFrequency !== 'annual') {
    follow('insurancePremium')
    if (blank(form.insurancePremium)) form.insuranceSource = 'manual'
  }

  // There is no tax field to type in, so the figure is TaxWise's or nobody's.
  form.taxSource = known.annualTax !== '' ? 'auto' : 'manual'
  form.annualTax = known.annualTax
  return form
}

/** Fields someone changed from a synced figure that has moved since, so the form can offer the new one. */
export function newerElsewhere(form: Form, fields: string[]): Record<string, string> {
  const synced: Record<string, string> = form.synced ?? {}
  return Object.fromEntries(fields.filter((k) => !blank(synced[k]) && Number(synced[k]) !== Number(String(form[k] ?? '').replace(/,/g, ''))).map((k) => [k, synced[k]]))
}
