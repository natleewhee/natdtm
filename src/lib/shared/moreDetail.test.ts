import { test } from 'node:test'
import assert from 'node:assert/strict'
import { describeDetails, differs, hasAmount, listOf } from './moreDetail.ts'

test('a folded field is either counted by name or its stand-in is stated', () => {
  assert.deepEqual(describeDetails([
    { name: 'annual bonus', changed: true, assume: 'no bonus' },
    { name: 'inflation rate', changed: false, assume: '2.5% inflation' },
    { name: 'SRS account', changed: false },
  ]), { counting: ['annual bonus'], assumed: ['2.5% inflation'] })
})

test('listOf reads as a sentence', () => {
  assert.equal(listOf([]), '')
  assert.equal(listOf(['a']), 'a')
  assert.equal(listOf(['a', 'b']), 'a and b')
  assert.equal(listOf(['a', 'b', 'c']), 'a, b and c')
})

test('blank and zero are not amounts; shorthand is', () => {
  for (const v of ['', null, undefined, '0', 0]) assert.equal(hasAmount(v), false)
  for (const v of ['80k', '1,200', 5]) assert.equal(hasAmount(v), true)
})

test('a rate only differs when its value does, and a cleared one does', () => {
  assert.equal(differs('2.6', '2.60'), false)
  assert.equal(differs('3', '2.60'), true)
  assert.equal(differs('', '2.60'), true)
})
