// src/lib/drive/used-car.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcUsed, calcUsedDepr } from './used-car.ts'
import { TDSR_LIMIT, calcPARF } from './calc.ts'

function approx(a: any, b: any, eps = 0.5) {
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b}`)
}

const USED_CAR = {
  id: 'used-test', name: 'Used Test', short: 'Used',
  price: 80_000, omv: 25_000, ageNow: 5, monthsRemaining: 60, rateTier: 'ice', ves: 0,
}

// ─── Tenure clamped by remaining COE ──────────────────────────────────────

test('calcUsed clamps loan tenure to whatever COE remains', () => {
  const shortCoe = { ...USED_CAR, monthsRemaining: 18 } // 1.5 years left
  const r = calcUsed(10_000, 30_000, 7, shortCoe)
  assert.equal(r!.tenure, 1) // floor(18/12)
  assert.equal(r!.requestedTenure, 7)
  assert.equal(r!.maxTenureFromCoe, 1)
  assert.equal(r!.tenureClamped, true)
})

test('calcUsed does not clamp when requested tenure already fits the COE', () => {
  const r = calcUsed(10_000, 30_000, 5, USED_CAR) // 60 months = 5 years remaining
  assert.equal(r!.tenure, 5)
  assert.equal(r!.tenureClamped, false)
})

test('calcUsed still caps at the 7-year UI maximum even with ample COE left', () => {
  const longCoe = { ...USED_CAR, monthsRemaining: 200 }
  const r = calcUsed(10_000, 30_000, 10, longCoe)
  assert.equal(r!.tenure, 7)
  assert.equal(r!.tenureClamped, true)
  assert.equal(r!.maxTenureFromCoe, 16)
})

test('a clamped tenure changes the actual monthly instalment (not just a display label)', () => {
  const shortCoe = { ...USED_CAR, monthsRemaining: 18 }
  const clamped = calcUsed(10_000, 30_000, 7, shortCoe)
  const unclamped = calcUsed(10_000, 30_000, 1, shortCoe)
  // Same effective tenure (1yr) whether requested directly or clamped down
  // from 7 — confirms the loan math itself uses the clamped tenure, not
  // the originally requested one.
  approx(clamped!.monthly, unclamped!.monthly, 1)
  assert.equal(clamped!.coo.length, 1)
})

// ─── Loan-to-value cap by OMV band ─────────────────────────────────────────

test('calcUsed uses a 70% loan cap and Cat A for OMV at or under $20k', () => {
  const r = calcUsed(10_000, 10_000, 5, { ...USED_CAR, omv: 20_000, price: 60_000 })
  approx(r!.maxLoan, 60_000 * 0.70)
  assert.equal(r!.car.coe, 'Cat A')
})

test('calcUsed uses a 60% loan cap and Cat B for OMV above $20k', () => {
  const r = calcUsed(10_000, 10_000, 5, { ...USED_CAR, omv: 25_000, price: 60_000 })
  approx(r!.maxLoan, 60_000 * 0.60)
  assert.equal(r!.car.coe, 'Cat B')
})

test('calcUsed: a COE category from the log card replaces the OMV guess, and only changes the COE refund', () => {
  const live = { catA: 115_000, catB: 90_000 }
  const guess = calcUsed(10_000, 30_000, 2, { ...USED_CAR, omv: 25_000, price: 60_000 }, live)!
  const real = calcUsed(10_000, 30_000, 2, { ...USED_CAR, omv: 25_000, price: 60_000, coe: 'Cat A' }, live)!
  assert.equal(real.car.coe, 'Cat A')
  assert.equal(real.loanCap ?? real.car.loanCap, 60)
  assert.equal(real.monthly, guess.monthly)
  approx(real.deprAtTenure.coeRebate / guess.deprAtTenure.coeRebate, 115 / 90)
})

// ─── Guard clauses ─────────────────────────────────────────────────────────

test('calcUsed rejects a car with no COE months remaining', () => {
  assert.equal(calcUsed(10_000, 30_000, 5, { ...USED_CAR, monthsRemaining: 0 }), null)
})

test('calcUsed rejects invalid salary/down/tenure the same way calc() does', () => {
  assert.equal(calcUsed(0, 30_000, 5, USED_CAR), null)
  assert.equal(calcUsed(10_000, -1, 5, USED_CAR), null)
  assert.equal(calcUsed(10_000, 30_000, 0, USED_CAR), null)
})

// ─── TDSR / verdict, mirroring calc()'s new-car behavior ──────────────────

test('calcUsed computes TDSR against gross salary, counting existing debt', () => {
  const r = calcUsed(10_000, 30_000, 5, USED_CAR, null, 2_000)
  approx(r!.tdsr, (2_000 + r!.monthly) / 10_000)
  assert.equal(r!.tdsrExceeded, r!.tdsr > TDSR_LIMIT)
})

test('calcUsed flags insufficient downpayment', () => {
  const r = calcUsed(10_000, 5_000, 5, USED_CAR)
  assert.equal(r!.canDown, false)
  assert.equal(r!.verdict, 'Insufficient Downpayment')
})

// ─── Depreciation ────────────────────────────────────────────────────────

test('calcUsedDepr stops PARF once total age (ageNow + years held) exceeds 10', () => {
  const oldCar = { ...USED_CAR, ageNow: 9, omv: 25_000 }
  const d = calcUsedDepr(oldCar, 2, 100_000) // ageAtY = 11
  approx(d.parf, 0)
})

test('calcUsedDepr grants PARF while total age is still within 10 years', () => {
  const car = { ...USED_CAR, ageNow: 3, omv: 25_000 }
  const d = calcUsedDepr(car, 2, 100_000) // ageAtY = 5
  assert.ok(d.parf > 0)
})

// A used car's registration date (today minus its age) decides its PARF
// schedule: a 3-year-old car bought in Oct 2026 was registered in 2023, so
// it keeps the legacy schedule for life.
test('calcUsedDepr uses the legacy PARF schedule for a car registered before Feb 2026', () => {
  const now = new Date('2026-10-18')
  const car = { ...USED_CAR, ageNow: 3, omv: 25_000 }
  const d = calcUsedDepr(car, 2, 100_000, now) // ageAtY = 5
  approx(d.parf, calcPARF(d.netArf, 5, 'legacy'))
})

test('calcUsedDepr uses the revised PARF schedule for a car registered after the cutover', () => {
  const now = new Date('2028-10-18')
  const car = { ...USED_CAR, ageNow: 1, omv: 25_000 } // registered ~Oct 2027
  const d = calcUsedDepr(car, 2, 100_000, now)        // ageAtY = 3
  approx(d.parf, calcPARF(d.netArf, 3, 'revised2026'))
})

test('calcUsedDepr keeps EEAI for an EV registered before it ceased, even after 2027', () => {
  const now = new Date('2028-10-18')
  const car = { ...USED_CAR, ageNow: 4, omv: 25_000, type: 'Electric SUV' } // registered ~2024
  const d = calcUsedDepr(car, 1, 100_000, now)
  assert.ok(d.eeai > 0)
})

test('calcUsedDepr COE rebate reflects the car\'s actual remaining months, not a fresh 120', () => {
  const car = { ...USED_CAR, monthsRemaining: 36 } // 3 years left
  const d0 = calcUsedDepr(car, 0, 120_000)
  approx(d0.coeRebate, (36 / 120) * 120_000)
})

// ─── minDown float-precision (regression) ─────────────────────────────────
// price * (1 - loanCap/100) can evaluate to e.g. 30000.000000000004 instead
// of exactly 30000. A downpayment of exactly the true minimum then read as
// insufficient with a shortfall that displayed as "S$0" — the same bug
// calc()'s own minDown was fixed away from; used-car.js had reintroduced it.

test('calcUsed: a downpayment of exactly the float-imprecise minimum is not rejected', () => {
  const car = { ...USED_CAR, price: 100_000, omv: 19_000 } // Cat A, 70% cap -> minDown = 30000
  const r = calcUsed(8_000, 30_000, 5, car)
  assert.equal(r!.canDown, true)
  assert.notEqual(r!.verdict, 'Insufficient Downpayment')
  assert.equal(r!.shortfall, 0)
})

test('omvToLtv drives calcUsed\'s loanCap the same way it drives calc()\'s', () => {
  const catB = { ...USED_CAR, omv: 25_000 } // > 20000 -> Cat B, 60%
  const r = calcUsed(8_000, 40_000, 5, catB)
  assert.equal(r!.car.loanCap, 60)
  assert.equal(r!.car.coe, 'Cat B')
})

test('a used car gets back a share of the premium it paid, not of today\'s', () => {
  const car = { ...USED_CAR, coe: 'Cat A', monthsRemaining: 60 }
  const today = calcUsedDepr(car, 1, 115_000), paid = calcUsedDepr({ ...car, coePaid: { catA: 57_750, catB: 80_000 } }, 1, 115_000)
  assert.equal(Math.round(today.coeRebate), 46_000)
  assert.equal(Math.round(paid.coeRebate), 23_100)
})
