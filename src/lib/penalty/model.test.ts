import test from 'node:test'
import assert from 'node:assert/strict'
import { FAR_SPOT, NEAR_SPOT, GOAL_W, buttonAim, spotDistance, swipeAim, takeShot } from './model.ts'

/** A repeatable random source. */
const seeded = (a: number) => () => { a = (a * 1664525 + 1013904223) >>> 0; return a / 2 ** 32 }
const rate = (fraction: number, open = false) => {
  const rng = seeded(7)
  let goals = 0
  for (let i = 0; i < 3000; i++) if (takeShot(buttonAim((['left', 'middle', 'right'] as const)[i % 3], rng), spotDistance(fraction), open, rng).outcome === 'goal') goals++
  return goals / 3000
}

test('the spot moves from far to near with progress, and stays in range', () => {
  assert.equal(spotDistance(0), FAR_SPOT)
  assert.equal(spotDistance(1), NEAR_SPOT)
  assert.equal(spotDistance(-3), FAR_SPOT)
  assert.equal(spotDistance(4), NEAR_SPOT)
  assert.equal(spotDistance(Number.NaN), FAR_SPOT)
  assert.ok(spotDistance(0.6) < spotDistance(0.4))
})

test('being nearer the goal really is easier, and far away is never hopeless', () => {
  const r = [0, 0.25, 0.5, 0.75, 1].map((f) => rate(f))
  for (let i = 1; i < r.length; i++) assert.ok(r[i] > r[i - 1], r.join(' '))
  assert.ok(r[0] > 0.25 && r[0] < 0.55, `far ${r[0]}`)
  assert.ok(r[4] > 0.75, `near ${r[4]}`)
  assert.ok(rate(1, true) > 0.95)
})

test('the result matches where the ball went', () => {
  const mid = () => 0.5
  assert.equal(takeShot({ x: 6, power: 0.4 }, 11, false, mid).outcome, 'wide')
  assert.equal(takeShot({ x: 1, power: 1 }, 11, false, mid).outcome, 'over')
  assert.equal(takeShot({ x: GOAL_W / 2, power: 0.4 }, 11, false, mid).outcome, 'post')
  assert.equal(takeShot({ x: 0, power: 0.3 }, 20, false, mid).outcome, 'saved')
})

test('a swipe gives direction and power; a tap or a backward drag gives nothing', () => {
  const s = { dx: 20, dy: -200, ms: 200, height: 400, x: 2 }
  assert.equal(swipeAim(s)!.x, 2)
  assert.ok(swipeAim(s)!.power > swipeAim({ ...s, ms: 500 })!.power)
  assert.equal(swipeAim({ ...s, dx: 2, dy: -3 }), null)
  assert.equal(swipeAim({ ...s, dy: 200 }), null)
})
