// Keeps e2e/fixtures/expectations.json engine-true. e2e/real-numbers.spec.js
// types the fixture's inputs into the real pages and asserts the displayed
// figures equal the fixture's expected block; this test runs the engines on
// the same inputs and asserts that block. So a drifting engine fails here
// (regenerate the JSON, explain in the commit), and a mis-wired page fails
// in the browser.
import { test, mock, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { houseExpected, retireExpected, driveExpected } from './e2e-expectations.ts'

const FIXTURE = new URL('../../../e2e/fixtures/expectations.json', import.meta.url)
const fx = JSON.parse(readFileSync(FIXTURE, 'utf8'))

// The engines read the clock (VES schedule, CPF year); pin it to the fixture's.
before(() => { mock.timers.enable({ apis: ['Date'], now: new Date(fx.clock).getTime() }) })
after(() => { mock.timers.reset() })

test('house scenario: the fixture matches calcSale', () => {
  assert.deepEqual(fx.house.expected, houseExpected(fx))
})

test('retire scenario: the fixture matches calcRetirement', () => {
  assert.deepEqual(fx.retire.expected, retireExpected(fx))
})

test('drive scenario: the fixture matches calc() for the frozen car and COE', () => {
  assert.deepEqual(fx.drive.expected, driveExpected(fx))
})

test('every scenario keeps age under 55 where the RA-at-55 change does not apply', () => {
  assert.ok(Number(fx.retire.inputs['Envisioned retirement age']) < 55)
})
