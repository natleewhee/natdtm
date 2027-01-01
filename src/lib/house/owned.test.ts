import { test } from 'node:test'
import assert from 'node:assert/strict'
import { houseSlotForSale, isConfirmedHome, isSavedHome } from './owned.ts'

const setup = { propertyValue: 600_000, outstandingBalance: 320_000, monthlyInstalment: 1_500, cpfServicing: 1_200, propertyType: 'hdb', rate: null, tenureRemaining: null, source: 'onboarding' }
const sale = { cashProceeds: 90_000, totalCPFRefund: 60_000, salePrice: 700_000, saleDate: '2027-03-01', propertyValue: 700_000, outstandingBalance: 0, monthlyInstalment: 0, rate: 2.6, tenureRemaining: 20, cpfServicing: null, propertyType: 'private' }

test('a sale estimate hands over its proceeds but leaves a home from setup alone', () => {
  const out = houseSlotForSale(setup, sale)
  assert.equal(out.cashProceeds, 90_000)
  assert.equal(out.salePrice, 700_000)
  for (const k of ['propertyValue', 'outstandingBalance', 'monthlyInstalment', 'cpfServicing', 'propertyType', 'source'] as const) assert.equal(out[k], setup[k])
})

test('with no home saved, or one HouseMuch itself filled in, the estimate is the home', () => {
  assert.deepEqual(houseSlotForSale(null, sale), sale)
  assert.deepEqual(houseSlotForSale({ ...setup, source: 'auto' }, sale), sale)
  assert.deepEqual(houseSlotForSale({ source: 'onboarding', propertyValue: 0 }, sale), sale)
})

test('a confirmed home is one the user gave, and matches an estimate by value, loan and instalment', () => {
  assert.equal(isConfirmedHome({ ...setup, source: 'mine' }), true)
  assert.equal(isConfirmedHome({ ...setup, source: 'auto' }), false)
  assert.equal(isSavedHome(setup, sale), false)
  assert.equal(isSavedHome({ ...sale, source: 'mine' }, sale), true)
})
