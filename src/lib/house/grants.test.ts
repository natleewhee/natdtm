import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcHdbGrants, ehgFor, EHG_FAMILY_TABLE, FAMILY_GRANT, PROXIMITY_GRANT } from './grants.ts'

test('EHG table matches HDB (Aug 2024): S$120,000 down to S$5,000, nothing above S$9,000', () => {
  assert.equal(EHG_FAMILY_TABLE.length, 16)
  assert.equal(ehgFor(0), 120_000)
  assert.equal(ehgFor(1_500), 120_000)
  assert.equal(ehgFor(1_501), 110_000)
  assert.equal(ehgFor(4_500), 70_000)
  assert.equal(ehgFor(6_200), 40_000)
  assert.equal(ehgFor(9_000), 5_000)
  assert.equal(ehgFor(9_001), 0)
  // Each band gives no more than the one below it.
  for (let k = 1; k < EHG_FAMILY_TABLE.length; k++) assert.ok(EHG_FAMILY_TABLE[k][1] < EHG_FAMILY_TABLE[k - 1][1])
})

test('Family and Proximity grant amounts', () => {
  assert.deepEqual(FAMILY_GRANT, { upTo4Room: 80_000, fiveRoomPlus: 50_000, incomeCeiling: 16_000 })
  assert.deepEqual(PROXIMITY_GRANT, { together: 30_000, near: 20_000 })
})

test('a BTO flat gets the EHG only', () => {
  const g = calcHdbGrants({ firstTimers: true, monthlyIncome: 7_000, purchase: 'bto', proximity: 'together' })
  assert.deepEqual(g, { ehg: 30_000, family: 0, proximity: 0, total: 30_000 })
})

test('a resale flat adds the Family and Proximity grants', () => {
  const g = calcHdbGrants({ firstTimers: true, monthlyIncome: 5_000, purchase: 'resale', size: 'upTo4Room', proximity: 'together' })
  assert.deepEqual(g, { ehg: 65_000, family: 80_000, proximity: 30_000, total: 175_000 })
  const big = calcHdbGrants({ firstTimers: true, monthlyIncome: 12_000, purchase: 'resale', size: 'fiveRoomPlus', proximity: 'near' })
  assert.deepEqual(big, { ehg: 0, family: 50_000, proximity: 20_000, total: 70_000 })
})

test('above S$16,000 there is no Family grant; second-timers keep only the Proximity grant', () => {
  assert.equal(calcHdbGrants({ firstTimers: true, monthlyIncome: 16_001, purchase: 'resale' }).family, 0)
  const second = calcHdbGrants({ firstTimers: false, monthlyIncome: 4_000, purchase: 'resale', proximity: 'near' })
  assert.deepEqual(second, { ehg: 0, family: 0, proximity: 20_000, total: 20_000 })
})
