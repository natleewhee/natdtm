// src/lib/tax/fromForm.ts
// Turns TaxWise's saved form strings (what saveToolInputs('tax') stores,
// e.g. { monthlySalary: '8000', residency: 'foreigner' }) into the numeric
// inputs calcTax and optimiseReliefs accept. Pure. Mirrors the mapping in
// src/app/tax/page.tsx so other tools price a saved profile the same way
// the TaxWise page does. Course fees are not mapped: that relief has
// ended, so a saved courseFees value is ignored.

import { parseMoney } from '../shared/money.ts'

export type TaxFormInputs = {
  age: number
  isForeigner: boolean
  monthlySalary: number
  annualBonus: number
  otherIncome: number
  srsContribution: number
  rstuSelf: number
  rstuFamily: number
  nsmanStatus: string
  childCount: number
  parentReliefLivingWith: number
  parentReliefNotLivingWith: number
  handicappedParentLivingWith: number
  handicappedParentNotLivingWith: number
  parentReliefSharePct: number
  incomeYear: number | undefined
  otherReliefs: number
}

/**
 * @param {object|null|undefined} saved - TaxWise's saved form values (strings).
 * @returns {TaxFormInputs}
 */
export function taxInputsFromForm(saved: Record<string, any> | null | undefined): TaxFormInputs {
  const s = saved || {}
  return {
    age: parseMoney(s.age), isForeigner: s.residency === 'foreigner',
    monthlySalary: parseMoney(s.monthlySalary), annualBonus: parseMoney(s.annualBonus), otherIncome: parseMoney(s.otherIncome),
    srsContribution: parseMoney(s.srsContribution), rstuSelf: parseMoney(s.rstuSelf), rstuFamily: parseMoney(s.rstuFamily),
    nsmanStatus: s.nsmanStatus || 'none',
    childCount: parseMoney(s.childCount),
    parentReliefLivingWith: parseMoney(s.parentLivingWith), parentReliefNotLivingWith: parseMoney(s.parentNotLivingWith),
    handicappedParentLivingWith: parseMoney(s.handicappedParentLivingWith),
    handicappedParentNotLivingWith: parseMoney(s.handicappedParentNotLivingWith),
    // Blank means "all of it", not 0%.
    parentReliefSharePct: String(s.parentSharePct ?? '').trim() === '' ? 100 : parseMoney(s.parentSharePct),
    otherReliefs: parseMoney(s.otherReliefs),
    // Empty or unparseable means "this year" (the engine's default).
    incomeYear: String(s.incomeYear ?? '').trim() === '' ? undefined : (Number.isFinite(Number(s.incomeYear)) ? Number(s.incomeYear) : undefined),
  }
}
