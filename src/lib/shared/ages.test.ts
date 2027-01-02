import { test } from 'node:test'
import assert from 'node:assert/strict'
import { stampAge, withAgeToday } from './ages.ts'

const T0 = Date.UTC(2026, 11, 1), DAY = 86_400_000
const data = { tax: { age: 34, inputs: { age: '34' } }, retire: { inputs: { currentAge: '34', retirementAge: '65' } } }

test('ages move on a year after they were given, once', () => {
  const noted = stampAge(data, T0)
  assert.equal(withAgeToday(noted, T0 + 364 * DAY), noted, 'not before')
  const later = withAgeToday(noted, T0 + 800 * DAY)
  assert.equal(later.tax.age, 36)
  assert.equal(later.tax.inputs.age, '36')
  assert.equal(later.retire.inputs.currentAge, '36')
  assert.equal(later.retire.inputs.retirementAge, '65')
  assert.equal(data.tax.age, 34, 'the input is not changed')
  assert.equal(withAgeToday(later, T0 + 800 * DAY), later)
  assert.equal(stampAge(later, T0 + 800 * DAY), later, 'moving on is not a new age')
})

test('saving again keeps the date; a new age restarts only its own', () => {
  const noted = stampAge(data, T0)
  assert.equal(stampAge(noted, T0 + 90 * DAY), noted)
  const fixed = stampAge({ ...noted, tax: { age: 35 } }, T0 + 90 * DAY)
  const later = withAgeToday(fixed, T0 + 370 * DAY)
  assert.equal(later.tax.age, 35)
  assert.equal(later.retire.inputs.currentAge, '35')
})

test('a copy filled in later moves on with the age it came from, and different ages keep their own clocks', () => {
  const noted = stampAge(data, T0)
  const copied = stampAge({ ...noted, afford: { inputs: { age: '34' } }, ledger: { inputs: { assumptions: { currentAge: '40' } } } }, T0 + 300 * DAY)
  const later = withAgeToday(copied, T0 + 370 * DAY)
  assert.equal(later.afford.inputs.age, '35')
  assert.equal(later.ledger.inputs.assumptions.currentAge, '40')
  assert.equal(withAgeToday(later, T0 + 670 * DAY).ledger.inputs.assumptions.currentAge, '41')
})

test('nothing is noted without an age', () => {
  assert.equal(stampAge({}, T0).ageAt, undefined)
  assert.equal(stampAge({ ageAt: { 'tax.age': { age: '34', at: T0 } } }, T0).ageAt, null)
})
