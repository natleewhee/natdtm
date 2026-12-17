import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcAffordability, loanForPayment, AFFORD_DEFAULTS } from './afford.ts'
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

test('ABSD lowers the reachable price because it is paid in cash', () => {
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
  for (const years of [15, 20, 25, 30, 35]) {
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
