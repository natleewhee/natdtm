import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calc } from './calc.ts'
import { driveSlotFrom, hasCar, isSavedCar, needsOwnerCheck } from './owned.ts'

const CAR = { name: 'Toyota Corolla Altis', short: 'Corolla', price: 180_000, omv: 22_000, ves: 0, coe: 'Cat A', loanCap: 60, rateTier: 'standard' }
const r = calc(9_000, 80_000, 7, CAR)!

test('a result maps to the drive slot: price, loan, your share of the instalment', () => {
  const v = driveSlotFrom(r)
  assert.equal(v.carValue, 180_000)
  assert.equal(v.loanOutstanding, 100_000)
  assert.equal(v.monthlyInstalment, r.monthly)
  assert.equal(v.carLabel, 'Corolla')
  assert.equal(driveSlotFrom(calc(9_000, 80_000, 7, CAR, null, 0, 40)!).monthlyInstalment, r.monthly * 0.4)
})

test('hasCar ignores a slot that only carries a salary or saved form inputs', () => {
  assert.equal(hasCar(null), false)
  assert.equal(hasCar({ inputs: { salaryRaw: '9000' } }), false)
  assert.equal(hasCar({ salary: 9_000, carValue: 0 }), false)
  assert.equal(hasCar({ carValue: 50_000 }), true)
})

test('only cars saved by the old automatic hand-off are asked about', () => {
  assert.equal(needsOwnerCheck({ carValue: 1, source: 'auto' }), true)
  for (const source of ['mine', 'onboarding', 'manual', undefined]) assert.equal(needsOwnerCheck({ carValue: 1, source }), false)
  assert.equal(needsOwnerCheck({ source: 'auto', salary: 9_000 }), false)
})

test('isSavedCar matches the same car and figures only', () => {
  const v = driveSlotFrom(r)
  assert.equal(isSavedCar({ ...v, source: 'mine' }, v), true)
  assert.equal(isSavedCar({ ...v, source: 'auto' }, v), false) // still unconfirmed
  assert.equal(isSavedCar({ ...v, source: 'mine', loanOutstanding: 90_000 }, v), false)
  assert.equal(isSavedCar({ ...v, source: 'mine', carLabel: 'Civic' }, v), false)
  assert.equal(isSavedCar(null, v), false)
})
