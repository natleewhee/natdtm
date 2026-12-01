// src/lib/tax/calc.test.ts
import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import {
  taxOnChargeableIncome, marginalRate, earnedIncomeRelief,
  cpfEmployeeRateForAge, monthlyEmployeeCpf, annualEmployeeCpf,
  totalReliefs, reliefValue, calcTax, taxYearLabel,
  incomeYearOptions, defaultIncomeYear, MIN_SUPPORTED_INCOME_YEAR,
  HANDICAPPED_PARENT_RELIEF_LIVING_WITH, HANDICAPPED_PARENT_RELIEF_NOT_LIVING_WITH,
  PARENT_RELIEF_LIVING_WITH, PARENT_RELIEF_NOT_LIVING_WITH,
  PERSONAL_RELIEF_CAP, SRS_CAP_CITIZEN_PR, SRS_CAP_FOREIGNER, RSTU_RELIEF_CAP_SELF,
} from './calc.ts'
import { CPF_OW_CEILING } from '../retire/cpf.ts'

function approx(a: any, b: any, eps = 0.01) {
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b}`)
}

// ─── Progressive tax ─────────────────────────────────────────────────────
// Cumulative figures below are the published IRAS bracket totals.

test('taxOnChargeableIncome is zero up to the $20k threshold', () => {
  approx(taxOnChargeableIncome(0), 0)
  approx(taxOnChargeableIncome(20_000), 0)
})

test('taxOnChargeableIncome matches published bracket totals', () => {
  approx(taxOnChargeableIncome(30_000), 200)      // 20k@0 + 10k@2%
  approx(taxOnChargeableIncome(40_000), 550)      // +10k@3.5%
  approx(taxOnChargeableIncome(80_000), 3_350)    // +40k@7%
  approx(taxOnChargeableIncome(120_000), 7_950)   // +40k@11.5%
  approx(taxOnChargeableIncome(160_000), 13_950)  // +40k@15%
  approx(taxOnChargeableIncome(200_000), 21_150)  // +40k@18%
  approx(taxOnChargeableIncome(240_000), 28_750)  // +40k@19%
  approx(taxOnChargeableIncome(280_000), 36_550)  // +40k@19.5%
  approx(taxOnChargeableIncome(320_000), 44_550)  // +40k@20%
  approx(taxOnChargeableIncome(500_000), 84_150)  // +180k@22%
  approx(taxOnChargeableIncome(1_000_000), 199_150) // +500k@23%
})

test('taxOnChargeableIncome taxes above $1m at the top rate', () => {
  approx(taxOnChargeableIncome(1_100_000), 199_150 + 100_000 * 0.24)
})

test('taxOnChargeableIncome interpolates within a band', () => {
  // $100k sits mid-way through the 11.5% band that starts at $80k.
  approx(taxOnChargeableIncome(100_000), 3_350 + 20_000 * 0.115)
})

test('marginalRate returns the rate on the next dollar', () => {
  assert.equal(marginalRate(15_000), 0)
  assert.equal(marginalRate(35_000), 0.035)
  assert.equal(marginalRate(100_000), 0.115)
  assert.equal(marginalRate(2_000_000), 0.24)
})

test('marginalRate at exactly a band boundary returns the rate on the band ABOVE, not the one that dollar was taxed in', () => {
  // At chargeableIncome === 20,000, that whole $20,000 is taxed at 0% —
  // but the next dollar earned (20,001) is taxed at 2%, so that's what
  // marginalRate must report.
  assert.equal(marginalRate(20_000), 0.02)
  assert.equal(marginalRate(30_000), 0.035)
  assert.equal(marginalRate(80_000), 0.115)
  assert.equal(marginalRate(320_000), 0.22)
})

// ─── Reliefs ─────────────────────────────────────────────────────────────

test('earnedIncomeRelief scales with age', () => {
  assert.equal(earnedIncomeRelief(30), 1_000)
  assert.equal(earnedIncomeRelief(54), 1_000)
  assert.equal(earnedIncomeRelief(55), 6_000)
  assert.equal(earnedIncomeRelief(59), 6_000)
  assert.equal(earnedIncomeRelief(60), 8_000)
  assert.equal(earnedIncomeRelief(70), 8_000)
})

// CPF Board: employee share (wages > S$750) from 1 Jan 2026 and 1 Jan 2027.
// (Previously pinned to the 2025 shares of 17% / 11.5% for 55-60 / 60-65,
// which overstated take-home pay for those ages.)
test('cpfEmployeeRateForAge steps down through the age bands (2026 rates)', () => {
  assert.equal(cpfEmployeeRateForAge(30, 2026), 0.20)
  assert.equal(cpfEmployeeRateForAge(58, 2026), 0.18)
  assert.equal(cpfEmployeeRateForAge(63, 2026), 0.125)
  assert.equal(cpfEmployeeRateForAge(68, 2026), 0.075)
  assert.equal(cpfEmployeeRateForAge(75, 2026), 0.05)
})

test('cpfEmployeeRateForAge picks up the 1 Jan 2027 senior-worker increase', () => {
  assert.equal(cpfEmployeeRateForAge(58, 2027), 0.19)
  assert.equal(cpfEmployeeRateForAge(63, 2027), 0.13)
  assert.equal(cpfEmployeeRateForAge(30, 2027), 0.20)
  assert.equal(cpfEmployeeRateForAge(68, 2030), 0.075)
})

test('cpfEmployeeRateForAge has no gap at fractional ages on any boundary (age field is free-text and accepts e.g. "55.5")', () => {
  assert.equal(cpfEmployeeRateForAge(55, 2026), 0.20, 'exactly 55 stays in the below-55 band')
  assert.equal(cpfEmployeeRateForAge(55.5, 2026), 0.18, '55.5 must not fall through to the 71+ band')
  assert.equal(cpfEmployeeRateForAge(60, 2026), 0.18)
  assert.equal(cpfEmployeeRateForAge(60.5, 2026), 0.125, '60.5 must not fall through to the 71+ band')
  assert.equal(cpfEmployeeRateForAge(65, 2026), 0.125)
  assert.equal(cpfEmployeeRateForAge(65.5, 2026), 0.075, '65.5 must not fall through to the 71+ band')
  assert.equal(cpfEmployeeRateForAge(70, 2026), 0.075)
  assert.equal(cpfEmployeeRateForAge(70.5, 2026), 0.05)
})

test('monthlyEmployeeCpf caps at the Ordinary Wage ceiling', () => {
  approx(monthlyEmployeeCpf(5_000, 30), 1_000)
  approx(monthlyEmployeeCpf(20_000, 30), CPF_OW_CEILING * 0.20)
})

test('annualEmployeeCpf respects the annual wage ceiling for bonus', () => {
  // Salary alone at the OW ceiling uses 96k of the 102k annual ceiling,
  // leaving only 6k of bonus CPF-able.
  const cpf = annualEmployeeCpf(CPF_OW_CEILING, 50_000, 30)
  approx(cpf, (96_000 + 6_000) * 0.20)
})

test('annualEmployeeCpf includes a fully CPF-able bonus for lower salaries', () => {
  const cpf = annualEmployeeCpf(3_000, 6_000, 30)
  approx(cpf, (36_000 + 6_000) * 0.20)
})

test('totalReliefs caps SRS at the citizen/PR limit', () => {
  const r = totalReliefs({ age: 40, monthlySalary: 0, srsContribution: 99_999 })
  assert.equal(r.breakdown.srs, SRS_CAP_CITIZEN_PR)
  assert.equal(r.srsCap, SRS_CAP_CITIZEN_PR)
})

test('totalReliefs uses the higher SRS cap for foreigners', () => {
  const r = totalReliefs({ age: 40, monthlySalary: 0, srsContribution: 99_999, isForeigner: true })
  assert.equal(r.breakdown.srs, SRS_CAP_FOREIGNER)
})

test('totalReliefs caps RSTU self and family separately', () => {
  const r = totalReliefs({ age: 40, monthlySalary: 0, rstuSelf: 20_000, rstuFamily: 20_000 })
  assert.equal(r.breakdown.rstuSelf, 8_000)
  assert.equal(r.breakdown.rstuFamily, 8_000)
})

test('totalReliefs applies the overall personal relief cap', () => {
  const r = totalReliefs({
    age: 40, monthlySalary: CPF_OW_CEILING, annualBonus: 0,
    srsContribution: 15_300, rstuSelf: 8_000, rstuFamily: 8_000,
    childCount: 4, parentReliefLivingWith: 2, otherReliefs: 30_000,
  })
  assert.ok(r.raw > PERSONAL_RELIEF_CAP)
  assert.equal(r.capped, PERSONAL_RELIEF_CAP)
  assert.equal(r.cappedOut, true)
})

test('totalReliefs does not cap when under the ceiling', () => {
  const r = totalReliefs({ age: 40, monthlySalary: 5_000 })
  assert.equal(r.cappedOut, false)
  assert.equal(r.capped, r.raw)
})

// ─── Relief value ────────────────────────────────────────────────────────

test('reliefValue prices $1,000 of relief at the marginal rate', () => {
  // Chargeable income of $100k sits in the 11.5% band, so $1,000 of
  // relief saves $115.
  const v = reliefValue(100_000, 20_000, 1_000)
  approx(v.saving, 115)
  assert.equal(v.blockedByCap, false)
})

test('reliefValue returns zero saving once the personal relief cap is reached', () => {
  const v = reliefValue(100_000, PERSONAL_RELIEF_CAP, 1_000)
  assert.equal(v.effective, 0)
  approx(v.saving, 0)
  assert.equal(v.blockedByCap, true)
})

test('reliefValue truncates to the remaining relief headroom', () => {
  const v = reliefValue(100_000, PERSONAL_RELIEF_CAP - 400, 1_000)
  assert.equal(v.effective, 400)
  approx(v.saving, 400 * 0.115)
})

test('reliefValue spanning a band boundary blends both rates', () => {
  // Chargeable income $80,500: the first $500 of relief comes off at
  // 11.5%, the next $500 at 7%.
  const v = reliefValue(80_500, 0, 1_000)
  approx(v.saving, 500 * 0.115 + 500 * 0.07)
})

test('reliefValue is zero for someone already below the tax threshold', () => {
  const v = reliefValue(15_000, 0, 1_000)
  approx(v.saving, 0)
})

// ─── Orchestrator ────────────────────────────────────────────────────────

test('calcTax computes chargeable income net of capped reliefs', () => {
  const r = calcTax({ monthlySalary: 6_000, annualBonus: 12_000, age: 35 })
  approx(r.employmentIncome, 84_000)
  const expectedCpf = (72_000 + 12_000) * 0.20
  approx(r.employeeCpf, expectedCpf)
  approx(r.reliefs.breakdown.cpf, expectedCpf)
  approx(r.reliefs.breakdown.earnedIncome, 1_000)
  approx(r.chargeableIncome, 84_000 - expectedCpf - 1_000)
  approx(r.tax, taxOnChargeableIncome(r.chargeableIncome))
})

test('calcTax take-home nets off both employee CPF and tax', () => {
  const r = calcTax({ monthlySalary: 6_000, age: 35 })
  approx(r.annualTakeHome, r.employmentIncome - r.employeeCpf - r.tax)
  approx(r.monthlyTakeHome, r.annualTakeHome / 12)
})

test('calcTax take-home is higher for an older worker on the same salary', () => {
  // Employee CPF share drops with age, so more of the same gross lands
  // in the pocket — the flat 80% assumption used elsewhere misses this.
  const young = calcTax({ monthlySalary: 6_000, age: 35 })
  const old = calcTax({ monthlySalary: 6_000, age: 68 })
  assert.ok(old.monthlyTakeHome > young.monthlyTakeHome)
})

test('calcTax reports SRS and RSTU headroom and what filling it would save', () => {
  const r = calcTax({ monthlySalary: 10_000, age: 40, srsContribution: 5_000, rstuSelf: 2_000 })
  approx(r.srsHeadroom, SRS_CAP_CITIZEN_PR - 5_000)
  approx(r.rstuHeadroom, RSTU_RELIEF_CAP_SELF - 2_000)
  assert.ok(r.maxSrsSaving.saving > 0)
  assert.ok(r.maxRstuSaving.saving > 0)
})

test('calcTax flags when SRS and RSTU headroom together would overrun the shared $80K cap', () => {
  const tight = calcTax({ monthlySalary: 10_000, age: 40, otherReliefs: 70_000 })
  assert.ok(tight.capHeadroomSharedBetweenSrsAndRstu, 'little cap headroom left, but SRS+RSTU individual caps still claim far more than that')
  assert.ok(tight.combinedCapHeadroom < tight.srsHeadroom + tight.rstuHeadroom)

  const roomy = calcTax({ monthlySalary: 10_000, age: 40 })
  assert.ok(!roomy.capHeadroomSharedBetweenSrsAndRstu, 'plenty of cap headroom left, no conflict between the two suggestions')
})

test('calcTax on a low income owes nothing and flags no relief benefit', () => {
  const r = calcTax({ monthlySalary: 1_500, age: 30 })
  approx(r.tax, 0)
  approx(r.nextThousand.saving, 0)
})

test('calcTax effective rate is below the marginal rate', () => {
  const r = calcTax({ monthlySalary: 15_000, age: 40 })
  assert.ok(r.effectiveRate < r.marginal)
  assert.ok(r.effectiveRate > 0)
})

// ─── Course Fees Relief ended from YA 2026 ───────────────────────────────

test('Course Fees Relief is ignored: no breakdown line, no effect on totals', () => {
  const base = { age: 35, monthlySalary: 10_000 }
  const plain = totalReliefs(base)
  const withCourse = totalReliefs({ ...base, courseFees: 5_000 })
  assert.equal('courseFees' in withCourse.breakdown, false)
  assert.equal(withCourse.raw, plain.raw)
  assert.equal(calcTax({ ...base, courseFees: 5_000 } as any).tax, calcTax(base as any).tax)
})

test('taxYearLabel maps income year to the following YA, in Singapore time', () => {
  assert.equal(taxYearLabel(new Date('2026-11-30T12:00:00Z')), 'Income earned in 2026 · YA 2027')
  // 31 Dec 2026 17:00 UTC is already 1 Jan 2027 in Singapore.
  assert.equal(taxYearLabel(new Date('2026-12-31T17:00:00Z')), 'Income earned in 2027 · YA 2028')
})

// ─── Foreigners pay no CPF ───────────────────────────────────────────────

test('a foreigner has no CPF deduction, relief or top-up headroom', () => {
  const inp = { monthlySalary: 10_000, age: 35 }
  const f: any = calcTax({ ...inp, isForeigner: true })
  const c: any = calcTax(inp)
  assert.equal(f.employeeCpf, 0)
  assert.equal(f.reliefs.breakdown.cpf, 0)
  assert.equal(f.rstuHeadroom, 0)
  assert.equal(f.annualTakeHome, f.employmentIncome - f.tax)
  assert.ok(f.tax > c.tax)
  assert.ok(c.employeeCpf > 0)
})

test('a foreigner\'s CPF top-up inputs are ignored', () => {
  const r = totalReliefs({ age: 35, monthlySalary: 10_000, isForeigner: true, rstuSelf: 8_000, rstuFamily: 8_000, srsContribution: 20_000 })
  assert.equal(r.breakdown.rstuSelf, 0)
  assert.equal(r.breakdown.rstuFamily, 0)
  assert.equal(r.breakdown.srs, 20_000)
})

// ─── Parent Relief: disability rate, sharing, dependant cap ───────────────
// IRAS (YA 2026): S$9,000 / S$5,500; disability S$14,000 / S$10,000; up to 2 dependants.
const BASE = { age: 40, monthlySalary: 8000 }

test('two parents living with you, shared 50/50 with a sibling, claim S$9,000 not S$18,000', () => {
  const r = totalReliefs({ ...BASE, parentReliefLivingWith: 2, parentReliefSharePct: 50 })
  assert.equal(r.breakdown.parent, 9000)
})

test('a parent with a disability adds exactly the IRAS disability amount', () => {
  const none = totalReliefs(BASE).breakdown.parent
  assert.equal(none, 0)
  assert.equal(totalReliefs({ ...BASE, handicappedParentLivingWith: 1 }).breakdown.parent, HANDICAPPED_PARENT_RELIEF_LIVING_WITH)
  assert.equal(totalReliefs({ ...BASE, handicappedParentNotLivingWith: 1 }).breakdown.parent, HANDICAPPED_PARENT_RELIEF_NOT_LIVING_WITH)
  assert.equal(HANDICAPPED_PARENT_RELIEF_LIVING_WITH, 14_000)
  assert.equal(HANDICAPPED_PARENT_RELIEF_NOT_LIVING_WITH, 10_000)
})

test('absent parent fields reproduce the old output (share defaults to 100%)', () => {
  const r = totalReliefs({ ...BASE, parentReliefLivingWith: 1, parentReliefNotLivingWith: 1 })
  assert.equal(r.breakdown.parent, PARENT_RELIEF_LIVING_WITH + PARENT_RELIEF_NOT_LIVING_WITH)
  assert.equal(r.parentCountCapped, false)
})

test('the parent share is clamped to 0..100, and non-numeric means 100', () => {
  const p = (parentReliefSharePct: any) => totalReliefs({ ...BASE, parentReliefLivingWith: 1, parentReliefSharePct }).breakdown.parent
  assert.equal(p(150), 9000)
  assert.equal(p(-20), 0)
  assert.equal(p(0), 0)
  assert.equal(p(25), 2250)
  for (const bad of ['', 'abc', null, undefined, NaN, {}]) assert.equal(p(bad), 9000)
})

test('parent relief covers at most 2 dependants across all four kinds, keeping the largest', () => {
  const r = totalReliefs({ ...BASE, handicappedParentLivingWith: 1, parentReliefLivingWith: 2, parentReliefNotLivingWith: 1 })
  assert.equal(r.parentCountCapped, true)
  assert.equal(r.breakdown.parent, HANDICAPPED_PARENT_RELIEF_LIVING_WITH + PARENT_RELIEF_LIVING_WITH)
  const two = totalReliefs({ ...BASE, parentReliefLivingWith: 1, parentReliefNotLivingWith: 1 })
  assert.equal(two.parentCountCapped, false)
})

// ─── Income year (YA) ─────────────────────────────────────────────────────
// A Singapore wall-clock instant (UTC+8, no DST) as a Date.
const sgt = (s: string) => new Date(s.length === 10 ? `${s}T12:00:00+08:00` : `${s}+08:00`)

test('incomeYearOptions: only supported years, last year and this year', () => {
  assert.equal(MIN_SUPPORTED_INCOME_YEAR, 2026)
  assert.deepEqual(incomeYearOptions(sgt('2026-12-01')), [2026])
  assert.deepEqual(incomeYearOptions(sgt('2027-02-15')), [2026, 2027])
  assert.deepEqual(incomeYearOptions(sgt('2028-06-01')), [2027, 2028])
  assert.deepEqual(incomeYearOptions(sgt('2025-06-01')), [])
})

test('defaultIncomeYear switches from last year to this year at 1 May SGT', () => {
  assert.equal(defaultIncomeYear(sgt('2027-02-15')), 2026)
  assert.equal(defaultIncomeYear(sgt('2027-05-01')), 2027)
  assert.equal(defaultIncomeYear(sgt('2027-04-30T23:59:59')), 2026)
  assert.equal(defaultIncomeYear(sgt('2027-05-01T00:00:00')), 2027)
  assert.equal(defaultIncomeYear(sgt('2027-01-01T00:00:00')), 2026)
  // The clock is Singapore's, not UTC: 30 Apr 16:00 UTC is already 1 May in Singapore.
  assert.equal(defaultIncomeYear(new Date('2027-04-30T16:00:00Z')), 2027)
  assert.equal(defaultIncomeYear(new Date('2027-04-30T15:59:59Z')), 2026)
  // Last year is not supported, so the current year is the default.
  assert.equal(defaultIncomeYear(sgt('2026-02-15')), 2026)
  assert.equal(defaultIncomeYear(sgt('2026-12-01')), 2026)
})

test('taxYearLabel labels a given income year, and keeps the one-argument behaviour', () => {
  assert.equal(taxYearLabel(sgt('2026-12-01'), 2027), 'Income earned in 2027 · YA 2028')
  assert.equal(taxYearLabel(sgt('2026-12-01')), 'Income earned in 2026 · YA 2027')
})

test('employee CPF follows the income year (55-60 band: 18% in 2026, 19% in 2027)', () => {
  approx(annualEmployeeCpf(6000, 0, 58, 2026), 6000 * 12 * 0.18)
  approx(annualEmployeeCpf(6000, 0, 58, 2027), 6000 * 12 * 0.19)
  approx(monthlyEmployeeCpf(6000, 58, 2026), 6000 * 0.18)
  approx(monthlyEmployeeCpf(6000, 58, 2027), 6000 * 0.19)
})

test('calcTax uses the income year for CPF, returns incomeYear and ya, and defaults to this year', () => {
  const base = { age: 58, monthlySalary: 6000 }
  const y26 = calcTax({ ...base, incomeYear: 2026 })
  const y27 = calcTax({ ...base, incomeYear: 2027 })
  assert.equal(y26.incomeYear, 2026)
  assert.equal(y26.ya, 2027)
  approx(y26.employeeCpf, 6000 * 12 * 0.18)
  approx(y27.employeeCpf, 6000 * 12 * 0.19)
  assert.ok(y27.annualTakeHome < y26.annualTakeHome + 1e-9 || y27.tax < y26.tax)
  assert.deepEqual(calcTax(base).reliefs, calcTax({ ...base, incomeYear: undefined }).reliefs)
  assert.equal(calcTax(base).ya, calcTax(base).incomeYear + 1)
})

test('with no income year, the Singapore calendar year decides (1 Jan 2027 SGT is 16:00Z on 31 Dec): YA 2028 and 2027 CPF rates', () => {
  mock.timers.enable({ apis: ['Date'], now: new Date('2026-12-31T16:00:00Z').getTime() })
  try {
    const r = calcTax({ age: 58, monthlySalary: 6000 })
    assert.equal(r.incomeYear, 2027)
    assert.equal(r.ya, 2028)
    approx(r.employeeCpf, 6000 * 12 * 0.19)
    approx(totalReliefs({ age: 58, monthlySalary: 6000 }).breakdown.cpf, 6000 * 12 * 0.19)
  } finally {
    mock.timers.reset()
  }
})

test('an income year before the first supported year is clamped to 2026', () => {
  const r = calcTax({ age: 58, monthlySalary: 6000, incomeYear: 2025 })
  assert.equal(r.incomeYear, 2026)
  assert.equal(r.ya, 2027)
  approx(r.employeeCpf, 6000 * 12 * 0.18)
})
