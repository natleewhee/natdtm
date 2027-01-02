// src/lib/penalty/model.ts
// The penalty kick (/penalty): a small game whose only link to your money is
// where the ball is placed. The closer your net worth is to your goal, the
// closer the spot. Pure and free of three.js, so the rules are tested without
// a browser and the game still works when 3D can't run.

/** Metres, as on a real pitch. */
export const GOAL_W = 7.32
export const GOAL_H = 2.44
export const FAR_SPOT = 24
export const NEAR_SPOT = 6
/** The keeper leans this far before the kick, needs this long to react, then moves this fast and reaches this far. */
const KEEPER_STEP = 0.9
const REACT = 0.22
const KEEPER_SPEED = 3.4
const KEEPER_REACH = 0.72

/** Metres from the goal line for progress of 0 to 1. Anything outside that is held at the ends. */
export function spotDistance(fraction: number): number {
  const f = Number.isFinite(fraction) ? Math.min(1, Math.max(0, fraction)) : 0
  return FAR_SPOT - (FAR_SPOT - NEAR_SPOT) * f
}

/** x: where the ball is aimed on the goal line, metres from the middle. power: 0 (a pass) to 1 (a blast). */
export type Aim = { x: number; power: number }
export type Outcome = 'goal' | 'saved' | 'wide' | 'over' | 'post'
export type Shot = {
  outcome: Outcome
  /** Where the ball crosses the goal line. */
  x: number
  y: number
  /** Seconds in the air. */
  time: number
  /** Where the keeper ends up, and how high the dive is. */
  keeperX: number
  keeperY: number
}

/** Seconds of run-up before the ball is struck. */
export const RUN_UP = 0.42
/** Seconds from the kick being asked for until the ball has landed, and until the next one can be taken. */
export const landsAfter = (s: Shot) => RUN_UP + Math.max(0.3, s.time)
export const readyAfter = (s: Shot) => landsAfter(s) + 1.5

/**
 * Plays one kick. Power sets height as well as speed, so a harder shot beats
 * the keeper but can go over. `open` is a reached goal: no keeper.
 */
export function takeShot(aim: Aim, distance: number, open = false, rng: () => number = Math.random): Shot {
  const power = Math.min(1, Math.max(0, aim.power))
  const speed = 15 + 13 * power
  const time = distance / speed
  // A little scatter that grows with distance.
  const scatter = 0.012 * distance
  const x = aim.x + (rng() * 2 - 1) * scatter
  const y = Math.max(0.12, 0.15 + power * power * 2.5 + (rng() * 2 - 1) * scatter * 0.6)

  const half = GOAL_W / 2
  // The keeper picks a side early. The longer the ball is in the air, the more
  // often that is the right one, and the further the dive gets.
  const reads = rng() < 0.3 + 0.35 * Math.min(1, time)
  const guess = reads ? x : (Math.floor(rng() * 3) - 1) * 2.4
  const cover = KEEPER_STEP + Math.max(0, time - REACT) * KEEPER_SPEED
  const keeperX = open ? half + 1.6 : Math.sign(guess) * Math.min(Math.abs(guess), cover, half - 0.3)
  const keeperY = open ? 0 : Math.min(1.5, Math.max(0, y - 0.9))

  let outcome: Outcome = 'goal'
  const edge = 0.11
  if (y > GOAL_H + edge) outcome = 'over'
  else if (Math.abs(x) > half + edge) outcome = 'wide'
  else if (y > GOAL_H - edge || Math.abs(x) > half - edge) outcome = 'post'
  // High shots are harder to hold.
  else if (!open && Math.abs(x - keeperX) < KEEPER_REACH - (y > 1.9 ? 0.25 : 0)) outcome = 'saved'
  return { outcome, x, y, time, keeperX, keeperY }
}

/** The three buttons: a sensible shot to one side, for a keyboard or a screen reader. */
export function buttonAim(side: 'left' | 'middle' | 'right', rng: () => number = Math.random): Aim {
  const x = side === 'middle' ? 0 : (side === 'left' ? -1 : 1) * (2.5 + rng() * 0.8)
  return { x: x + (side === 'middle' ? rng() * 0.6 - 0.3 : 0), power: 0.45 + rng() * 0.4 }
}

/**
 * Reads a swipe. `x` is where its line, carried on, meets the goal (the
 * caller works that out from the camera); power is its speed in screen
 * heights a second. Null for a tap, or a swipe that doesn't go forward.
 */
export function swipeAim(s: { dx: number; dy: number; ms: number; height: number; x: number }): Aim | null {
  const length = Math.hypot(s.dx, s.dy)
  if (length < 24 || s.dy > -12) return null
  const speed = length / Math.max(1, s.height) / (Math.max(40, s.ms) / 1000)
  return { x: Math.max(-14, Math.min(14, s.x)), power: Math.min(1, Math.max(0.12, (speed - 0.3) / 3.2)) }
}

export const OUTCOME_WORDS: Record<Outcome, string> = {
  goal: 'Goal!',
  saved: 'Saved. The keeper read that one.',
  wide: 'Wide. Aim a bit closer to the middle.',
  over: 'Over the bar. A gentler swipe keeps it down.',
  post: 'Off the woodwork. So close.',
}
