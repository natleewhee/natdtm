import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcAffordability, loanForPayment, lendingLimits, AFFORD_DEFAULTS, BANK_LTV_LIMITS, HDB_LOAN_LTV_PCT, TENURE_LIMITS, HDB_LOAN_INCOME_CEILING } from './afford.ts'
import { calcBSD } from './stampDuty.ts'

const base = {
  grossMonthlyIncome: 10_000, existingMonthlyDebt: 0, cash: 200_000, cpfOA: 150_000,
  propertyKind: 'private' as const, loanSource: 'bank' as const, ratePct: 3.5, tenureYears: 25,
}

test('loanForPayment inverts the standard amortisation', () => {
  const loan = loanForPayment(2_000, 4, 25)
  const n = 300, r = 0.04 / 12
  const pay = loan * r / (1 - Math.pow(1 + r, -n))
  assert.ok(Math.abs(pay - 2_000) < 0.01)
  assert.equal(loanForPayment(1000, 0, 10), 120_000)
  assert.equal(loanForPayment(0, 4, 25), 0)
})

test('private: TDSR at the stress rate sizes the loan; stricter than the real rate', () => {
  const r = calcAffordability(base)
  assert.equal(r.incomeTest, 'tdsr')
  assert.equal(r.msrApplies, false)
  assert.equal(r.incomeBudgetPerMonth, 5_500)
  assert.equal(r.stressPct, 4)
  // The loan is capped by income (rich funds): sized at 4%, serviced at 3.5%.
  assert.ok(r.maxLoan <= Math.round(loanForPayment(5_500, 4, 25)))
  assert.ok(r.monthlyPayment <= 5_500)
})

test('existing debt shrinks the budget one for one', () => {
  const a = calcAffordability(base)
  const b = calcAffordability({ ...base, existingMonthlyDebt: 1_500 })
  assert.equal(a.incomeBudgetPerMonth - b.incomeBudgetPerMonth, 1_500)
  assert.ok(b.maxPrice < a.maxPrice)
})

test('HDB flats are limited by MSR, which is tighter than TDSR for a debt-free buyer', () => {
  const r = calcAffordability({ ...base, propertyKind: 'hdb', loanSource: 'hdb', ratePct: 2.6 })
  assert.equal(r.incomeTest, 'msr')
  assert.equal(r.incomeBudgetPerMonth, 3_000)
  assert.equal(r.stressPct, 3)
  assert.ok(r.monthlyPayment <= 3_000)
})

test('stress rate is the higher of the stress floor and the rate you expect', () => {
  assert.equal(calcAffordability({ ...base, ratePct: 5 }).stressPct, 5)
  assert.equal(calcAffordability({ ...base, ratePct: 2 }).stressPct, 4)
})

test('limited funds bind: the price is what cash and CPF can reach', () => {
  const r = calcAffordability({ ...base, grossMonthlyIncome: 30_000, cash: 60_000, cpfOA: 40_000 })
  assert.ok(r.binding === 'funds' || r.binding === 'cash')
  assert.ok(r.upfront.cashNeeded <= 60_000)
  // Every dollar of price above it would break the funds test.
  const up = calcAffordability({ ...base, grossMonthlyIncome: 30_000, cash: 61_000, cpfOA: 40_000 })
  assert.ok(up.maxPrice >= r.maxPrice)
})

test('upfront costs add up: downpayment + BSD + ABSD + fees', () => {
  const r = calcAffordability({ ...base, absdPct: 20 })
  const u = r.upfront
  assert.equal(u.bsd, Math.round(calcBSD(r.maxPrice)))
  assert.equal(u.absd, Math.round(0.2 * r.maxPrice))
  assert.ok(Math.abs(u.total - (u.downpayment + u.bsd + u.absd + u.legalFees)) <= 2)
})

test('ABSD lowers the reachable price', () => {
  const none = calcAffordability({ ...base, cash: 120_000 })
  const some = calcAffordability({ ...base, cash: 120_000, absdPct: 20 })
  assert.ok(some.maxPrice < none.maxPrice)
})

test('a stricter LTV cap lowers the price when funds are tight', () => {
  const t = { ...base, grossMonthlyIncome: 40_000, cash: 150_000, cpfOA: 100_000 }
  assert.ok(calcAffordability({ ...t, ltvPct: 75 }).maxPrice <= calcAffordability({ ...t, ltvPct: 80 }).maxPrice)
})

test('no income, no tenure or no funds gives no price rather than a nonsense one', () => {
  assert.equal(calcAffordability({ ...base, grossMonthlyIncome: 0 }).maxPrice, 0)
  assert.equal(calcAffordability({ ...base, tenureYears: 0 }).maxPrice, 0)
  assert.equal(calcAffordability({ ...base, cash: 0, cpfOA: 0 }).maxPrice, 0)
})

test('defaults are the documented ones', () => {
  assert.deepEqual([AFFORD_DEFAULTS.msrPct, AFFORD_DEFAULTS.bankStressPct, AFFORD_DEFAULTS.ltvPct, AFFORD_DEFAULTS.minCashPct], [30, 4, 75, 5])
})

test('a longer tenure never lowers the ceiling, and a higher rate never raises it', () => {
  const t = { ...base, grossMonthlyIncome: 9_000, cash: 500_000, cpfOA: 300_000 }
  let prev = -1
  // Up to 30 years, where a private bank loan keeps the full 75% LTV.
  for (const years of [15, 20, 25, 30]) {
    const p = calcAffordability({ ...t, tenureYears: years }).maxPrice
    assert.ok(p >= prev, `${years}y: ${p} < ${prev}`)
    prev = p
  }
  let last = Infinity
  for (const rate of [3, 4, 5, 6]) {
    const p = calcAffordability({ ...t, ratePct: rate }).maxPrice
    assert.ok(p <= last, `${rate}%: ${p} > ${last}`)
    last = p
  }
})

// ── Lending rules checked against MAS and HDB (2027-01-01) ──────────────────

test('MAS bank LTV table: 75/55, 45/25, 35/15 with 5/10 and 25% cash', () => {
  assert.deepEqual(BANK_LTV_LIMITS.map((r) => [r.full, r.reduced, r.minCashFull, r.minCashReduced]), [[75, 55, 5, 10], [45, 25, 25, 25], [35, 15, 25, 25]])
  assert.equal(HDB_LOAN_LTV_PCT, 75)
  assert.deepEqual(TENURE_LIMITS, { bankHdbMax: 30, bankHdbFullLtv: 25, bankOtherMax: 35, bankOtherFullLtv: 30, hdbLoanMax: 25, hdbLeaseBuffer: 20, ageLimit: 65 })
})

test('private bank loan over 30 years drops to 55% LTV and 10% cash', () => {
  const l30 = lendingLimits({ propertyKind: 'private', loanSource: 'bank', tenureYears: 30 })
  const l35 = lendingLimits({ propertyKind: 'private', loanSource: 'bank', tenureYears: 35 })
  assert.deepEqual([l30.ltvPct, l30.minCashPct, l30.ltvReason], [75, 5, 'standard'])
  assert.deepEqual([l35.ltvPct, l35.minCashPct, l35.ltvReason], [55, 10, 'tenure'])
  const r = calcAffordability({ ...base, tenureYears: 35 })
  assert.equal(r.ltvPct, 55)
  assert.equal(r.minCashPct, 10)
})

test('bank loan on an HDB flat: reduced LTV above 25 years, capped at 30', () => {
  const l = lendingLimits({ propertyKind: 'hdb', loanSource: 'bank', tenureYears: 30 })
  assert.deepEqual([l.ltvPct, l.tenureYears, l.tenureCap], [55, 30, null])
  const capped = lendingLimits({ propertyKind: 'hdb', loanSource: 'bank', tenureYears: 35 })
  assert.equal(capped.tenureYears, 30)
  assert.deepEqual(capped.tenureCap, { years: 30, reason: 'max' })
})

test('an EC is a non-HDB property for tenure: 35 years allowed', () => {
  const l = lendingLimits({ propertyKind: 'ec', loanSource: 'bank', tenureYears: 35 })
  assert.equal(l.tenureYears, 35)
  assert.equal(l.tenureCap, null)
})

test('a bank loan running past 65 gets the reduced LTV', () => {
  const young = lendingLimits({ propertyKind: 'private', loanSource: 'bank', tenureYears: 25, age: 40 })
  const old = lendingLimits({ propertyKind: 'private', loanSource: 'bank', tenureYears: 25, age: 45 })
  assert.equal(young.ltvPct, 75)
  assert.deepEqual([old.ltvPct, old.minCashPct, old.ltvReason], [55, 10, 'age'])
})

test('other housing loans outstanding lower a bank loan to 45% or 35%', () => {
  assert.equal(lendingLimits({ propertyKind: 'private', loanSource: 'bank', tenureYears: 25, otherHomeLoans: 1 }).ltvPct, 45)
  assert.equal(lendingLimits({ propertyKind: 'private', loanSource: 'bank', tenureYears: 25, otherHomeLoans: 2 }).ltvPct, 35)
  assert.equal(lendingLimits({ propertyKind: 'private', loanSource: 'bank', tenureYears: 25, otherHomeLoans: 5 }).ltvPct, 35)
  assert.equal(lendingLimits({ propertyKind: 'private', loanSource: 'bank', tenureYears: 35, otherHomeLoans: 1 }).ltvPct, 25)
  const r = calcAffordability({ ...base, otherHomeLoans: 1 })
  assert.equal(r.minCashPct, 25)
  assert.ok(r.upfront.cashNeeded >= 0.25 * r.maxPrice - 1)
})

test('HDB loan: 75% LTV, no cash floor, tenure capped at 25 and at 65 minus age', () => {
  const l = lendingLimits({ propertyKind: 'hdb', loanSource: 'hdb', tenureYears: 30 })
  assert.deepEqual([l.ltvPct, l.minCashPct, l.tenureYears], [75, 0, 25])
  assert.deepEqual(l.tenureCap, { years: 25, reason: 'max' })
  const older = lendingLimits({ propertyKind: 'hdb', loanSource: 'hdb', tenureYears: 25, age: 48 })
  assert.equal(older.tenureYears, 17)
  assert.deepEqual(older.tenureCap, { years: 17, reason: 'age' })
  const none = calcAffordability({ ...base, propertyKind: 'hdb', loanSource: 'hdb', ratePct: 2.6, age: 66 })
  assert.equal(none.maxPrice, 0)
})

test('TDSR does not apply to an HDB loan: existing debt leaves the MSR budget alone', () => {
  const h = { ...base, propertyKind: 'hdb' as const, loanSource: 'hdb' as const, ratePct: 2.6 }
  const a = calcAffordability(h)
  const b = calcAffordability({ ...h, existingMonthlyDebt: 3_000 })
  assert.equal(a.tdsrApplies, false)
  assert.equal(b.incomeBudgetPerMonth, 3_000)
  // A bank loan on the same flat still counts the debt under TDSR.
  const bank = calcAffordability({ ...h, loanSource: 'bank', ratePct: 3.5, existingMonthlyDebt: 3_000 })
  assert.equal(bank.incomeBudgetPerMonth, 2_500)
  assert.equal(bank.incomeTest, 'tdsr')
})

test('an LTV or cash override still wins over the rules', () => {
  const r = calcAffordability({ ...base, tenureYears: 35, ltvPct: 60, minCashPct: 5 })
  assert.equal(r.ltvPct, 60)
  assert.equal(r.minCashPct, 5)
  assert.equal(r.ltvReason, 'override')
})

test('HDB grants raise a funds-limited flat budget and show in the upfront split', () => {
  const h = { ...base, propertyKind: 'hdb' as const, loanSource: 'hdb' as const, ratePct: 2.6, grossMonthlyIncome: 8_000, cash: 20_000, cpfOA: 60_000 }
  const without = calcAffordability(h)
  const withGrant = calcAffordability({ ...h, hdbGrant: 100_000 })
  assert.ok(withGrant.maxPrice > without.maxPrice)
  assert.ok(withGrant.upfront.grant > 0 && withGrant.upfront.grant <= 100_000)
  assert.ok(withGrant.upfront.grant <= withGrant.upfront.downpayment)
  assert.equal(without.upfront.grant, 0)
})

test('grants only count for HDB flats', () => {
  const r = calcAffordability({ ...base, cash: 50_000, cpfOA: 20_000, hdbGrant: 100_000 })
  assert.equal(r.upfront.grant, 0)
  assert.equal(r.maxPrice, calcAffordability({ ...base, cash: 50_000, cpfOA: 20_000 }).maxPrice)
})

test('a bank loan on an HDB flat still needs its cash share with a grant', () => {
  const r = calcAffordability({ ...base, propertyKind: 'hdb', grossMonthlyIncome: 8_000, cash: 30_000, cpfOA: 0, hdbGrant: 200_000 })
  assert.ok(r.upfront.cashNeeded >= 0.05 * r.maxPrice - 1)
})

test('HDB loan ends at least 20 years before the lease does', () => {
  const l = lendingLimits({ propertyKind: 'hdb', loanSource: 'hdb', tenureYears: 25, remainingLease: 40 })
  assert.equal(l.tenureYears, 20)
  assert.deepEqual(l.tenureCap, { years: 20, reason: 'lease' })
  // The tightest cap names the reason: age 50 allows 15, the lease 20.
  assert.deepEqual(lendingLimits({ propertyKind: 'hdb', loanSource: 'hdb', tenureYears: 25, remainingLease: 40, age: 50 }).tenureCap, { years: 15, reason: 'age' })
  assert.equal(lendingLimits({ propertyKind: 'hdb', loanSource: 'hdb', tenureYears: 25, remainingLease: 90 }).tenureCap, null)
  assert.equal(calcAffordability({ ...base, propertyKind: 'hdb', loanSource: 'hdb', ratePct: 2.6, remainingLease: 20 }).maxPrice, 0)
})

test('HDB loan: checks the household income ceiling (S$16,000 families, S$8,000 singles)', () => {
  assert.deepEqual(HDB_LOAN_INCOME_CEILING, { family: 16_000, single: 8_000 })
  const hdb = { ...base, propertyKind: 'hdb' as const, loanSource: 'hdb' as const, ratePct: 2.6 }
  assert.deepEqual(calcAffordability({ ...hdb, grossMonthlyIncome: 16_000 }).hdbLoanIncome, { ceiling: 16_000, ok: true })
  assert.deepEqual(calcAffordability({ ...hdb, grossMonthlyIncome: 16_001 }).hdbLoanIncome, { ceiling: 16_000, ok: false })
  assert.deepEqual(calcAffordability({ ...hdb, household: 'single', grossMonthlyIncome: 9_000 }).hdbLoanIncome, { ceiling: 8_000, ok: false })
  // The check is reported on an empty result too, and never for bank loans.
  assert.equal(calcAffordability({ ...hdb, household: 'single', grossMonthlyIncome: 9_000, cash: 0, cpfOA: 0 }).hdbLoanIncome?.ok, false)
  assert.equal(calcAffordability({ ...base, propertyKind: 'hdb' }).hdbLoanIncome, null)
})

test('CPF pays the whole upfront sum on an HDB loan, so a buyer without cash gets a price', () => {
  const r = calcAffordability({ ...base, cash: 0, cpfOA: 150_000, propertyKind: 'hdb', loanSource: 'hdb', ratePct: 2.6 })
  assert.ok(r.maxPrice > 300_000)
  assert.equal(r.upfront.cashNeeded, 0)
  assert.equal(r.noPrice, null)
})

test('a bank loan needs cash, and says that is what is missing', () => {
  const r = calcAffordability({ ...base, cash: 0, cpfOA: 150_000 })
  assert.equal(r.maxPrice, 0)
  assert.equal(r.noPrice, 'cash')
  assert.equal(calcAffordability({ ...base, cash: 3_000, cpfOA: 0 }).noPrice, 'funds')
  assert.equal(calcAffordability({ ...base, existingMonthlyDebt: 9_000 }).noPrice, 'income')
})

test('CPF covers ABSD and legal fees: cash is only what CPF cannot reach', () => {
  const r = calcAffordability({ ...base, cash: 100_000, cpfOA: 900_000, absdPct: 20 })
  assert.ok(Math.abs(r.upfront.cashNeeded - (r.upfront.total - 900_000)) <= 2)
})
