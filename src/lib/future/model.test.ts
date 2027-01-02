import test from 'node:test'
import assert from 'node:assert/strict'
import { calcRetirement } from '../retire/calc.ts'
import { futureAt, futureRange } from './model.ts'

const base = { currentAge: 35, currentYear: 2027, retirementAge: 65, lifeExpectancy: 90, salary: 6000, startingOA: 60000, startingSA: 40000, startingMA: 30000, investmentStart: 50000, investmentMonthly: 1000, investmentReturn: 4, inflationRate: 2.5, swr: 3, desiredMonthlyWithdrawal: 2000 }
const scenes = (r: any) => { const g = futureRange(r)!; return Array.from({ length: g.max - g.min + 1 }, (_, i) => futureAt(r, g.min + i).scene) }

test('the slider runs from today to the end of the plan and opens at 70', () => {
  assert.deepEqual(futureRange(calcRetirement(base)), { min: 35, max: 90, start: 70 })
  assert.equal(futureRange(calcRetirement({ ...base, retirementAge: 75 }))!.start, 75)
  assert.equal(futureRange(calcRetirement({ ...base, currentAge: 72, retirementAge: 72 }))!.start, 72)
  assert.equal(futureRange(null), null)
})

test('a plan that is on track works until the chosen age, then stays at the beach', () => {
  const r = calcRetirement({ ...base, investmentMonthly: 3000 })
  assert.equal(r.target.onTrack, true)
  assert.equal(r.depletion.depletedAtAge, null)
  assert.equal(futureAt(r, 64).scene, 'working')
  assert.deepEqual([...new Set(scenes(r))], ['working', 'beach'])
})

test('a plan that runs dry goes back to work at exactly the age the answer gives', () => {
  const r = calcRetirement({ ...base, investmentStart: 0, investmentMonthly: 0, desiredMonthlyWithdrawal: 5000 })
  const out = r.depletion.depletedAtAge!
  assert.ok(out > 65 && out < 90)
  assert.notEqual(futureAt(r, out - 1).scene, 'back')
  assert.equal(futureAt(r, out).scene, 'back')
  assert.match(futureAt(r, out).text, new RegExp(`run out at ${out}`))
})

test('a gap that still lasts year by year gets a cloud, never a clear beach', () => {
  let seen = false
  for (let spend = 1500; spend <= 6000; spend += 100) {
    const r = calcRetirement({ ...base, desiredMonthlyWithdrawal: spend })
    if (r.target.gap! > 0 && r.access.shortfallAge == null && r.depletion.depletedAtAge == null) {
      seen = true
      assert.deepEqual([...new Set(scenes(r))], ['working', 'cloudy'])
    }
  }
  assert.ok(seen)
})

test('money locked in CPF means work from the shortfall until 65', () => {
  const r = calcRetirement({ ...base, retirementAge: 50, salary: 7400, investmentStart: 30000, investmentMonthly: 0, startingOA: 300000, startingSA: 200000, desiredMonthlyWithdrawal: 1200 })
  const s = r.access.shortfallAge!
  assert.ok(s > 50 && s < 65)
  assert.equal(futureAt(r, s).scene, 'back')
  assert.equal(futureAt(r, 64).scene, 'back')
  assert.match(futureAt(r, 64).text, /in CPF until 65/)
})
