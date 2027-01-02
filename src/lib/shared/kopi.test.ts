import { test } from 'node:test'
import assert from 'node:assert/strict'
import { inKopi, plainDuration } from './kopi.ts'

test('counts whole items, without losing one to float rounding', () => {
  const [kopi, rice, mrt] = inKopi(4.25 * 1.45 * 1.4 * 100)
  assert.equal(kopi.count, '595')
  assert.equal(rice.count, '203')
  assert.equal(mrt.count, '616')
  assert.equal(inKopi(4.35)[0].count, '3') // 4.35 / 1.45 is 2.9999… in floats
})

test('a loss converts like a gain, and grammar follows the count', () => {
  assert.deepEqual(inKopi(-1000), inKopi(1000))
  assert.equal(inKopi(5)[1].name, 'plate of chicken rice')
  assert.equal(inKopi(5)[1].habit, 'Lunch every day for 1 day')
})

test('nothing to show for zero, tiny or missing amounts', () => {
  for (const v of [0, 1, null, undefined, NaN]) assert.deepEqual(inKopi(v), [])
})

test('durations round down to one plain unit', () => {
  assert.equal(plainDuration(1), '1 day')
  assert.equal(plainDuration(20), '2 weeks')
  assert.equal(plainDuration(100), '3 months')
  assert.equal(plainDuration(730), '23 months')
  assert.equal(plainDuration(3653), '10 years')
  assert.equal(inKopi(100_000)[0].habit, 'One a day for 188 years')
})
