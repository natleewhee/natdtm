import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildTown, floorValueFor, MAX_FLOORS, MIN_FLOORS } from './model.ts'
import { sampleNumbers } from '../shared/sampleHousehold.ts'
import { summarise } from '../ledger/summary.ts'
import { maskFigures } from '../shared/privacy.ts'

const plot = (t: ReturnType<typeof buildTown>, id: string) => t.plots.find((p) => p.id === id)!

test('a floor is a round number that keeps the tallest building within the limit', () => {
  assert.equal(floorValueFor(720_000), 60_000)
  assert.equal(floorValueFor(600_000), 50_000)
  assert.equal(floorValueFor(1), 1_000)
  for (const v of [999, 12_001, 3.3e6, 9.9e8]) assert.ok(v / floorValueFor(v) <= MAX_FLOORS)
})

test('every building uses the same scale', () => {
  const t = buildTown(sampleNumbers())
  assert.ok(Math.abs((t.home.owned + t.home.loan) * t.floorValue - 720_000) < 1e-6)
  assert.ok(Math.abs(t.home.loan * t.floorValue - 380_000) < 1e-6)
  assert.ok(Math.abs(t.cpf.oa * t.floorValue - 95_000) < 1e-6)
  // Too small to see at true scale: shown at the minimum, never as nothing.
  assert.equal(buildTown({ ...sampleNumbers(), flow: { liquidSavings: 2_000, savedAt: 1 } }).cash, MIN_FLOORS)
})

test('net worth matches the home page', () => {
  const n = sampleNumbers()
  assert.equal(buildTown(n).netWorth, summarise(n).tiles.find((x) => x.id === 'netWorth')!.value)
})

test('nothing saved is an empty town, not a town of zeros', () => {
  const t = buildTown({})
  assert.equal(t.hasData, false)
  assert.equal(t.netWorth, null)
  assert.equal(t.cover, null)
  assert.deepEqual(t.plots.filter((p) => p.built).map((p) => p.id), ['car'])
  assert.equal(plot(t, 'car').label, 'Bus')
})

test('a loan above the home value is all scaffolding', () => {
  const t = buildTown({ house: { propertyValue: 500_000, outstandingBalance: 600_000, savedAt: 1 } })
  assert.equal(t.home.owned, 0)
  assert.equal(t.home.loan, 10)
  assert.match(plot(t, 'home').text, /S\$600,000 still on the loan/)
})

test('an Insurance Score of zero is a walkway with no roof, not an unchecked one', () => {
  assert.equal(buildTown({ insure: { score: 0, savedAt: 1 } }).cover, 0)
  assert.equal(buildTown({ insure: { monthlyPremium: 100, score: null, savedAt: 1 } }).cover, null)
})

test('a car only counts as a car once there is something behind it', () => {
  assert.equal(buildTown({ drive: { inputs: {} } }).car, false)
  assert.equal(buildTown({ drive: { carValue: 90_000, loanOutstanding: 60_000, savedAt: 1 } }).car, true)
})

test('"Hide numbers" leaves no amount readable', () => {
  const n = { ...sampleNumbers(), drive: { carValue: 90_000, loanOutstanding: 60_000, savedAt: 1 }, flow: { liquidSavings: 20_000, savedAt: 1 } }
  for (const p of buildTown(n).plots) assert.doesNotMatch(maskFigures(p.text)!, /S\$\d|\d\/100/)
})
