import { test } from 'node:test'
import assert from 'node:assert/strict'
import { missingLabel } from './missing.ts'

const f = (label: string) => ({ id: label, label })

test('the Calculate button names what is missing', () => {
  assert.equal(missingLabel([]), '')
  assert.equal(missingLabel([f('your sale date')]), 'Add your sale date')
  assert.equal(missingLabel([f('your age'), f('your salary')]), 'Add your age and your salary')
  assert.equal(missingLabel([f('the price'), f('b'), f('c')]), '3 things left, starting with the price')
})
