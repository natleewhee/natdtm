// src/lib/drive/coe-history.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  parseCoeResultToEntries, coerceDatastoreRecord, sortEntriesChronologically, mergeHistoryEntries,
  dbRowToEntry, entryToDbRow,
} from './coe-history.ts'

test('coerceDatastoreRecord: converts data.gov.sg\'s all-string CKAN fields to numbers', () => {
  const r = coerceDatastoreRecord({
    month: '2026-06', bidding_no: '1', vehicle_class: 'Category A',
    quota: '1234', bids_success: '1200', bids_received: '1500', premium: '105000',
  })
  assert.equal(r.month, '2026-06') // stays a string — it's a label, not a number
  assert.equal(r.bidding_no, 1)
  assert.equal(r.vehicle_class, 'Category A')
  assert.equal(r.quota, 1234)
  assert.equal(r.bids_success, 1200)
  assert.equal(r.premium, 105000)
})

test('parseCoeResultToEntries: pairs Cat A/Cat B rows for the same month+bidding_no', () => {
  const rows = [
    { month: '2026-06', bidding_no: 1, vehicle_class: 'Category A', quota: 1000, bids_success: 900, premium: 90000 },
    { month: '2026-06', bidding_no: 1, vehicle_class: 'Category B', quota: 800, bids_success: 700, premium: 130000 },
  ]
  const entries = parseCoeResultToEntries(rows)
  assert.equal(entries.length, 1)
  assert.equal(entries[0].month, '2026-06')
  assert.equal(entries[0].biddingNo, 1)
  assert.equal(entries[0].catA.premium, 90000)
  assert.equal(entries[0].catB.premium, 130000)
})

test('parseCoeResultToEntries: drops an exercise missing either Cat A or Cat B', () => {
  const rows = [
    { month: '2026-06', bidding_no: 1, vehicle_class: 'Category A', quota: 1000, bids_success: 900, premium: 90000 },
    // no Cat B row for this exercise
    { month: '2026-06', bidding_no: 1, vehicle_class: 'Category C', quota: 100, bids_success: 90, premium: 50000 },
  ]
  assert.deepEqual(parseCoeResultToEntries(rows), [])
})

test('parseCoeResultToEntries: ignores Category C/D/E rows entirely', () => {
  const rows = [
    { month: '2026-06', bidding_no: 1, vehicle_class: 'Category A', quota: 1000, bids_success: 900, premium: 90000 },
    { month: '2026-06', bidding_no: 1, vehicle_class: 'Category B', quota: 800, bids_success: 700, premium: 130000 },
    { month: '2026-06', bidding_no: 1, vehicle_class: 'Category C', quota: 100, bids_success: 90, premium: 50000 },
    { month: '2026-06', bidding_no: 1, vehicle_class: 'Category D', quota: 100, bids_success: 90, premium: 1000 },
    { month: '2026-06', bidding_no: 1, vehicle_class: 'Category E', quota: 100, bids_success: 90, premium: 150000 },
  ]
  const entries = parseCoeResultToEntries(rows)
  assert.equal(entries.length, 1) // only the A/B pair, not 5 separate entries
})

test('sortEntriesChronologically: oldest first, newest last (so .at(-1) is "latest")', () => {
  const entries = [
    { month: '2026-06', biddingNo: 2 },
    { month: '2026-05', biddingNo: 1 },
    { month: '2026-06', biddingNo: 1 },
  ]
  const sorted = sortEntriesChronologically(entries)
  assert.deepEqual(sorted.map(e => `${e.month}#${e.biddingNo}`), ['2026-05#1', '2026-06#1', '2026-06#2'])
})

test('sortEntriesChronologically: does not mutate the input array', () => {
  const entries = [{ month: '2026-06', biddingNo: 2 }, { month: '2026-05', biddingNo: 1 }]
  const before = [...entries]
  sortEntriesChronologically(entries)
  assert.deepEqual(entries, before)
})

test('mergeHistoryEntries: a fresh fetch overwrites a stale entry at the same (month, biddingNo)', () => {
  const existing = [{ month: '2026-06', biddingNo: 1, catA: { premium: 90000 }, catB: { premium: 100000 } }]
  const incoming = [{ month: '2026-06', biddingNo: 1, catA: { premium: 91000 }, catB: { premium: 101000 } }]
  const merged = mergeHistoryEntries(existing, incoming)
  assert.equal(merged.length, 1)
  assert.equal(merged[0].catA.premium, 91000) // incoming wins
})

test('mergeHistoryEntries: appends a genuinely new entry and keeps chronological order', () => {
  const existing = [{ month: '2026-05', biddingNo: 1, catA: {}, catB: {} }]
  const incoming = [{ month: '2026-06', biddingNo: 1, catA: {}, catB: {} }]
  const merged = mergeHistoryEntries(existing, incoming)
  assert.equal(merged.length, 2)
  assert.equal(merged[0].month, '2026-05')
  assert.equal(merged[1].month, '2026-06')
})

// ── coe_bidding_results table row <-> entry shape ──────────────────────────

const DB_ROW = {
  month: '2026-06', bidding_no: 1,
  cat_a_premium: 90000, cat_a_quota: 1000, cat_a_bids: 900,
  cat_b_premium: 130000, cat_b_quota: 800, cat_b_bids: 700,
  recorded_at: '2026-06-15T00:00:00.000Z',
}

test('dbRowToEntry: maps snake_case DB columns to the app\'s entry shape', () => {
  const entry = dbRowToEntry(DB_ROW)
  assert.equal(entry.month, '2026-06')
  assert.equal(entry.biddingNo, 1)
  assert.deepEqual(entry.catA, { premium: 90000, quota: 1000, bids: 900 })
  assert.deepEqual(entry.catB, { premium: 130000, quota: 800, bids: 700 })
  assert.equal(entry.recordedAt, '2026-06-15T00:00:00.000Z')
})

test('entryToDbRow: round-trips back to the DB shape (minus recorded_at, a DB-assigned default)', () => {
  const entry = dbRowToEntry(DB_ROW)
  const row = entryToDbRow(entry)
  const { recorded_at, ...expected } = DB_ROW
  assert.deepEqual(row, expected)
})

// ── PQP and the premium paid ─────────────────────────────────────────────
import bundled from '../../../public/data/coe-history.json' with { type: 'json' }
import { pqpFor, coePaidFor, sgMonth } from './coe-history.ts'

test('pqpFor reproduces the PQP LTA published', () => {
  // LTA M11, "COE Results 2025 2026", read 1 Jan 2027.
  const published: Record<string, [number, number]> = {
    '2026-05': [112_324, 114_577], '2026-08': [125_646, 127_835], '2026-10': [128_715, 131_616],
    '2026-11': [129_883, 131_819], '2026-12': [132_668, 131_323], '2027-01': [129_150, 123_155],
  }
  for (const [month, [catA, catB]] of Object.entries(published)) {
    const p = pqpFor(bundled.history, month)!
    assert.deepEqual([p.catA, p.catB], [catA, catB], month)
  }
  // No bidding ran in April to June 2020, so July still averages January to March.
  assert.deepEqual(pqpFor(bundled.history, '2020-07')!.months, ['2020-01', '2020-02', '2020-03'])
  assert.equal(pqpFor([], '2027-01'), null)
})

test('coePaidFor finds what a car paid from when its COE started', () => {
  const now = new Date('2027-01-01T00:00:00+08:00')
  assert.equal(sgMonth(now), '2027-01')
  const first = coePaidFor(bundled.history, { monthsRemaining: 60, ageYears: 5, now })!
  const jan22 = bundled.history.filter((e: any) => e.month === '2022-01')
  assert.equal(first.month, '2022-01')
  assert.equal(first.renewed, false)
  assert.equal(first.catA, Math.round(jan22.reduce((t: number, e: any) => t + e.catA.premium, 0) / jan22.length))
  // 13 years old with 7 years left: the COE was renewed 3 years ago, at that month's PQP.
  const again = coePaidFor(bundled.history, { monthsRemaining: 84, ageYears: 13, now })!
  assert.equal(again.renewed, true)
  assert.equal(again.catA, pqpFor(bundled.history, '2024-01')!.catA)
  // 12 years old with 3 years left can only be a 5-year renewal, two years in.
  const five = coePaidFor(bundled.history, { monthsRemaining: 36, ageYears: 12, now })!
  assert.deepEqual([five.month, five.fiveYear, five.catA], ['2025-01', true, pqpFor(bundled.history, '2025-01')!.catA])
  assert.equal(coePaidFor([], { monthsRemaining: 60, ageYears: 5, now }), null)
})
