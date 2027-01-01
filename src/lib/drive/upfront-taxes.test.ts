import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcARF, exciseAndGst, EXCISE_DUTY_RATE, GST_RATE, REGISTRATION_FEE, calcGovtCosts } from './calc.ts'
import { pickDemoCars, COE_DEMO_IDS } from './coeDemo.ts'
import cars from '../../../public/data/cars.json' with { type: 'json' }

test('OneMotoring ARF tiers: 100 / 140 / 190 / 250 / 320%', () => {
  assert.equal(calcARF(20_000), 20_000)
  assert.equal(calcARF(40_000), 48_000)
  assert.equal(calcARF(60_000), 86_000)
  assert.equal(calcARF(80_000), 136_000)
  assert.equal(calcARF(100_000), 200_000)
})

test('excise 20% of OMV, import GST 9% on OMV plus excise: 30.8% in all', () => {
  assert.deepEqual([EXCISE_DUTY_RATE, GST_RATE, REGISTRATION_FEE], [0.2, 0.09, 350])
  assert.ok(Math.abs(exciseAndGst(30_000) - 9_240) < 1e-6)
  assert.equal(exciseAndGst(-5), 0)
  const g = calcGovtCosts({ omv: 30_000, coe: 'Cat B', vesBand: 'B', type: 'Sedan · Petrol', rateTier: 'ice' }, 100_000)
  assert.ok(Math.abs(g.duty - 9_240) < 1e-6)
  assert.equal(g.regFee, 350)
})

test('the COE explainer takes its five cars from the catalog', () => {
  const demo = pickDemoCars(cars)
  // The weekly refresh may drop a car, so only check that what's there is in order.
  const ids = demo.map((c) => c.id)
  assert.ok(ids.length >= 1)
  assert.deepEqual(ids, COE_DEMO_IDS.filter((id) => ids.includes(id)))
  for (const c of demo) {
    assert.ok(c.basePrice > 0, c.id)
    assert.ok(c.loanCap === 60 || c.loanCap === 70, c.id)
  }
  assert.deepEqual(pickDemoCars([{ id: 'corolla', omv: 0, price: 1 }]), [])
  assert.equal(pickDemoCars([{ id: 'other', name: 'Other', omv: 30_000, price: 200_000, coe: 'Cat B' }])[0].id, 'other')
})
