import test from 'node:test'
import assert from 'node:assert/strict'
import { cardFileName, MAX_RESULT_ROWS } from './resultImage.ts'

test('file names are slugged and dated', () => {
  assert.equal(cardFileName('Tax Wise!', new Date('2026-12-21T05:00:00Z')), 'natdtm-tax-wise-2026-12-21.png')
})

test('the card keeps to six supporting rows', () => {
  assert.equal(MAX_RESULT_ROWS, 6)
})
