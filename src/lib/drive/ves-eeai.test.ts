// VES bands and EEAI caps, checked against LTA OneMotoring "Tax structure"
// (VES for cars registered 1 Jan 2026 - 31 Dec 2027; EEAI caps by date).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { vesForBand, VES_SCHEDULE, eeaiCapFor, calcEEAI, calcGovtCosts, calcDepr } from './calc.ts'

test('VES 2026: EV rebate S$22,500; surcharges S$7,500 / S$22,500 / S$35,000', () => {
  const d = '2026-06-01'
  assert.deepEqual(['A', 'B', 'C1', 'C2', 'C3'].map((b) => vesForBand(b, d)), [22_500, 0, -7_500, -22_500, -35_000])
})

test('VES 2027 applies from 1 Jan 2027: rebate S$20,000; surcharges S$15,000 / S$30,000 / S$45,000', () => {
  assert.deepEqual(['A', 'B', 'C1', 'C2', 'C3'].map((b) => vesForBand(b, '2027-01-01')), [20_000, 0, -15_000, -30_000, -45_000])
  assert.equal(vesForBand('C1', '2026-12-31T23:00:00+08:00'), -7_500)
  assert.equal(vesForBand('A', '2029-05-01'), 20_000) // latest known table until LTA announces more
  assert.equal(vesForBand('Z', '2026-06-01'), null)
  assert.deepEqual(VES_SCHEDULE.map((e) => e.from), ['2026-01-01', '2027-01-01'])
})

test('EEAI cap follows the registration date', () => {
  assert.equal(eeaiCapFor('2020-12-31'), 0)
  assert.equal(eeaiCapFor('2022-06-01'), 20_000)
  assert.equal(eeaiCapFor('2025-06-01'), 15_000)
  assert.equal(eeaiCapFor('2026-06-01'), 7_500)
  assert.equal(calcEEAI(100_000, '2023-03-01'), 20_000)
  assert.equal(calcEEAI(100_000, '2027-01-01'), 0) // ceased
})

test('every car in cars.json has a band whose 2026 VES matches its stored value', () => {
  const { cars } = JSON.parse(readFileSync(new URL('../../../public/data/cars.json', import.meta.url), 'utf8'))
  for (const c of cars) {
    assert.ok(['A', 'B', 'C1', 'C2', 'C3'].includes(c.vesBand), `${c.id} band ${c.vesBand}`)
    assert.equal(c.ves, vesForBand(c.vesBand, '2026-06-01'), `${c.id}: stored VES ${c.ves} vs band ${c.vesBand}`)
  }
})

test('withRebateBand: a rebate in the price list means band A, whatever amount is printed', async () => {
  const { withRebateBand } = await import('./calc.ts')
  const a = { id: 'bydatto1', vesBand: 'A', ves: 22_500 }
  assert.equal(withRebateBand(a, 14_388), a) // cut to the car's own tax
  assert.equal(withRebateBand(a, 20_000), a) // the 2027 amount
  assert.deepEqual(withRebateBand({ id: 'x', vesBand: 'B', ves: 0 }, 20_000), { id: 'x', vesBand: 'A', ves: 22_500 })
  const c1 = { id: 'y', vesBand: 'C1', ves: -7_500 }
  assert.equal(withRebateBand(c1, undefined), c1)
})

test('government costs use the band, so a C2 car carries the S$22,500 surcharge', () => {
  const car = { omv: 60_000, ves: -15_000, vesBand: 'C2', coe: 'Cat B', rateTier: 'ice', type: 'SUV · Petrol' }
  const g = calcGovtCosts(car, 100_000)
  assert.ok(g.vesAmount === -22_500 || g.vesAmount === -30_000, `vesAmount ${g.vesAmount}`)
})

test('depreciation and government costs agree on every new car\'s net ARF, before and after the 2027 VES change', (t) => {
  const { cars } = JSON.parse(readFileSync(new URL('../../../public/data/cars.json', import.meta.url), 'utf8'))
  for (const day of ['2026-12-20', '2027-01-05']) {
    t.mock.timers.enable({ apis: ['Date'], now: new Date(`${day}T04:00:00Z`) })
    for (const c of cars) assert.equal(calcDepr(c, 5).netArf, calcGovtCosts(c).netArf, `${c.id} on ${day}`)
    t.mock.timers.reset()
  }
})

test('incentiveRepricing: a 2026 catalogue price moves to 2027 VES and EEAI', async () => {
  const { incentiveRepricing, repriceForToday, calcARF } = await import('./calc.ts')
  const model3 = { id: 'model3', type: 'Electric Sedan', rateTier: 'tesla', price: 187_999, omv: 32_000, vesBand: 'A', ves: 22_500 }
  // Gross ARF S$36,800. 2026: minus S$22,500 VES, minus EEAI 45% of S$14,300 (S$6,435) = S$7,865.
  // 2027: minus S$20,000 VES, no EEAI = S$16,800. The price rises by the difference.
  assert.equal(calcARF(32_000), 36_800)
  assert.equal(incentiveRepricing(model3, '2027-01-15'), 16_800 - 7_865)
  // Same year as the quote: no change.
  assert.equal(incentiveRepricing(model3, '2026-12-20'), 0)
  // A car quoted for 2027 registrations stays as quoted in 2027.
  assert.equal(incentiveRepricing({ ...model3, pricedFor: '2027-01' }, '2027-03-01'), 0)
  // A C1 petrol car pays the larger 2027 surcharge (S$7,500 → S$15,000); band B is unchanged.
  const petrol = { id: 'x', type: 'Sedan', rateTier: 'ice', price: 150_000, omv: 25_000, vesBand: 'C1', ves: -7_500 }
  assert.equal(incentiveRepricing(petrol, '2027-02-01'), 7_500)
  assert.equal(incentiveRepricing({ ...petrol, vesBand: 'B', ves: 0 }, '2027-02-01'), 0)
  // repriceForToday keeps the quoted figure beside the moved one.
  const r = repriceForToday(model3, '2027-01-15')
  assert.equal(r.listPrice, 187_999)
  assert.equal(r.priceAdjust, 8_935)
  assert.equal(r.price, 187_999 + 8_935)
  // No price or OMV: left alone.
  assert.equal(repriceForToday({ ...model3, price: 0 }, '2027-01-15').priceAdjust, 0)
  assert.equal(incentiveRepricing({ ...model3, omv: 0 }, '2027-01-15'), 0)
})
