import { test } from 'node:test'
import assert from 'node:assert/strict'
import { recordPoint, changeSince, cleanHistory, sgtDay, MAX_POINTS } from './history.ts'

const DAY = 86_400_000
const T0 = Date.UTC(2026, 10, 1, 4) // 1 Nov 2026, noon SGT

test('the first point is recorded and a non-number is ignored', () => {
  assert.deepEqual(recordPoint([], 500_000.4, T0), [{ t: T0, nw: 500_000 }])
  const empty: any[] = []
  assert.equal(recordPoint(empty, NaN, T0), empty)
})

test('a second visit on the same Singapore day replaces the point, or leaves it when unchanged', () => {
  const a = recordPoint([], 100, T0)
  const b = recordPoint(a, 150, T0 + 3_600_000)
  assert.deepEqual(b, [{ t: T0 + 3_600_000, nw: 150 }])
  assert.equal(recordPoint(b, 150, T0 + 7_200_000), b)
})

test('the day rolls over at midnight Singapore time, not UTC', () => {
  // 23:30 SGT and 00:30 SGT the next day are an hour apart but different days.
  const lateNight = Date.UTC(2026, 10, 1, 15, 30) // 23:30 SGT, 1 Nov
  const justAfter = Date.UTC(2026, 10, 1, 16, 30) // 00:30 SGT, 2 Nov
  assert.notEqual(sgtDay(lateNight), sgtDay(justAfter))
  assert.equal(recordPoint(recordPoint([], 1, lateNight), 2, justAfter).length, 2)
})

test('an unchanged value is not re-recorded for 30 days, then it is', () => {
  const a = recordPoint([], 100, T0)
  assert.equal(recordPoint(a, 100, T0 + 10 * DAY), a)
  assert.equal(recordPoint(a, 100, T0 + 31 * DAY).length, 2)
  assert.equal(recordPoint(a, 101, T0 + DAY).length, 2)
})

test('only the most recent MAX_POINTS are kept', () => {
  let list: any[] = []
  for (let i = 0; i < MAX_POINTS + 25; i++) list = recordPoint(list, i, T0 + i * DAY)
  assert.equal(list.length, MAX_POINTS)
  assert.equal(list[list.length - 1].nw, MAX_POINTS + 24)
  assert.equal(list[0].nw, 25)
})

test('changeSince compares with the newest point at least N days old, else the oldest', () => {
  const list = [
    { t: T0, nw: 100 },
    { t: T0 + 20 * DAY, nw: 130 },
    { t: T0 + 40 * DAY, nw: 170 },
  ]
  const now = T0 + 40 * DAY
  assert.deepEqual(changeSince(list, 30, now), { from: list[0], delta: 70 })
  assert.deepEqual(changeSince(list, 15, now), { from: list[1], delta: 40 })
  assert.deepEqual(changeSince(list, 365, now), { from: list[0], delta: 70 })
  assert.equal(changeSince([list[0]], 30, now), null)
  assert.equal(changeSince([], 30, now), null)
})

test('cleanHistory drops junk, rounds and sorts', () => {
  assert.deepEqual(cleanHistory(null), [])
  assert.deepEqual(cleanHistory([{ t: 2, nw: 5.6 }, { t: 1, nw: 'x' }, null, { t: 1, nw: 3 }]), [{ t: 1, nw: 3 }, { t: 2, nw: 6 }])
})

test('history exports as dated CSV rows in Singapore time', async () => {
  const { historyToCsv, sgtDate } = await import('./history.ts')
  // 17:00 UTC on 1 Nov is already 2 Nov in Singapore.
  assert.equal(sgtDate(Date.UTC(2026, 10, 1, 17, 0)), '2026-11-02')
  const csv = historyToCsv([{ t: Date.UTC(2026, 10, 1, 4), nw: 410000.4 }, { t: Date.UTC(2026, 10, 15, 4), nw: -2500 }])
  assert.equal(csv, 'date,net_worth_sgd\r\n2026-11-01,410000\r\n2026-11-15,-2500\r\n')
  assert.equal(historyToCsv([]), 'date,net_worth_sgd\r\n')
})
