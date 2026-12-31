import { test } from 'node:test'
import assert from 'node:assert/strict'
import { pickCardTiles, CARD_WIDTH, CARD_HEIGHT } from './shareImage.ts'
import { summarise } from '../ledger/summary.ts'
import { sampleNumbers } from './sampleHousehold.ts'

test('the card is a 4:5 portrait', () => {
  assert.equal(CARD_WIDTH / CARD_HEIGHT, 0.8)
})

test('net worth leads and at most four other filled tiles follow, in a fixed order', () => {
  const { hero, rest } = pickCardTiles(summarise(sampleNumbers()).tiles)
  assert.equal(hero?.id, 'netWorth')
  assert.ok(rest.length > 0 && rest.length <= 4)
  const order = ['capacity', 'tdsr', 'retire', 'tax', 'insure']
  const idx = rest.map((t) => order.indexOf(t.id))
  assert.ok(idx.every((i) => i >= 0))
  assert.deepEqual(idx, [...idx].sort((a, b) => a - b))
})

test('tiles without a value are left off', () => {
  const { hero, rest } = pickCardTiles(summarise({ retire: { salary: 9000, savedAt: Date.now() } }).tiles)
  assert.equal(hero, null) // a salary alone says nothing about net worth
  assert.ok(rest.length > 0 && rest.every((t) => t.value != null))
})
