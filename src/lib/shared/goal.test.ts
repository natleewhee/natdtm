import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanGoal, projectGoal, MAX_GOAL } from './goal.ts'

const DAY = 86_400_000
const NOW = Date.UTC(2026, 11, 1)
const pt = (daysAgo: number, nw: number) => ({ t: NOW - daysAgo * DAY, nw })

test('cleanGoal keeps positive whole dollars and drops junk', () => {
  assert.equal(cleanGoal(1_000_000.4), 1_000_000)
  for (const bad of [0, -5, NaN, Infinity, '100', null, undefined]) assert.equal(cleanGoal(bad), null)
  assert.equal(cleanGoal(1e15), MAX_GOAL)
})

test('no points or no goal gives nothing', () => {
  assert.equal(projectGoal([], 100, NOW), null)
  assert.equal(projectGoal([pt(0, 50)], 0, NOW), null)
})

test('a goal already met is reached', () => {
  const p = projectGoal([pt(40, 90_000), pt(0, 120_000)], 100_000, NOW)!
  assert.equal(p.status, 'reached')
  assert.equal(p.fraction, 1)
  assert.equal(p.remaining, 0)
})

test('one point, or under two weeks, is not enough to give a pace', () => {
  assert.equal(projectGoal([pt(0, 50_000)], 100_000, NOW)!.status, 'need-more-data')
  assert.equal(projectGoal([pt(7, 49_000), pt(0, 50_000)], 100_000, NOW)!.status, 'need-more-data')
})

test('a rising line gives a straight-line arrival date', () => {
  // +30,000 in 30 days (1,000 a day); 50,000 to go means 50 more days.
  const p = projectGoal([pt(30, 20_000), pt(0, 50_000)], 100_000, NOW)!
  assert.equal(p.status, 'on-pace')
  assert.equal(p.fraction, 0.5)
  assert.equal(Math.round(p.perMonth!), 30_000)
  assert.equal(Math.round((p.etaMs! - NOW) / DAY), 50)
})

test('flat or falling is reported as not moving, with no date', () => {
  const flat = projectGoal([pt(30, 50_000), pt(0, 50_000)], 100_000, NOW)!
  assert.equal(flat.status, 'not-moving')
  assert.equal(flat.etaMs, null)
  assert.equal(projectGoal([pt(30, 60_000), pt(0, 50_000)], 100_000, NOW)!.status, 'not-moving')
})

test('a date more than 50 years away is far off', () => {
  const p = projectGoal([pt(30, 50_000), pt(0, 50_100)], 100_000_000, NOW)!
  assert.equal(p.status, 'far-off')
  assert.equal(p.etaMs, null)
})

test('points older than the window are ignored for the pace', () => {
  // The 400-day-old point would imply a very slow pace; the window uses the 100-day one.
  const p = projectGoal([pt(400, 0), pt(100, 40_000), pt(0, 50_000)], 100_000, NOW)!
  assert.equal(Math.round(p.perMonth!), 3_000)
})
