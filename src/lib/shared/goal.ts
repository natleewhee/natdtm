// src/lib/shared/goal.ts
// A net worth goal and how far along it is. The target is one number kept in
// the active profile's `netWorthGoal` slot; progress and the pace estimate
// come from the saved net worth history (history.ts). The pace is a straight
// line through your own recent points, nothing more: no return assumption, no
// promise. It says "at this pace", and says nothing when there is too little
// history to tell.

import { loadSlot, writeSlot } from './profile.ts'
import { cashNewlyCounted, type NetWorthPoint } from './history.ts'

const DAY = 86_400_000
/** Points older than this are ignored when working out the pace. */
export const PACE_WINDOW_DAYS = 180
/** The pace needs at least this much history to mean anything. */
export const MIN_PACE_DAYS = 14
/** An arrival date beyond this many years out is reported as "far off". */
export const MAX_ETA_YEARS = 50
export const MAX_GOAL = 1_000_000_000

export type GoalStatus = 'reached' | 'on-pace' | 'not-moving' | 'far-off' | 'need-more-data'

export type GoalProgress = {
  target: number
  current: number
  /** 0 to 1. */
  fraction: number
  remaining: number
  status: GoalStatus
  /** Net worth change per 30 days at the recent pace; null when unknown. */
  perMonth: number | null
  /** When the straight line reaches the target; only for 'on-pace'. */
  etaMs: number | null
}

/** A usable target: a positive whole-dollar number, or null. */
export function cleanGoal(raw: unknown): number | null {
  const n = typeof raw === 'number' ? raw : Number.NaN
  if (!Number.isFinite(n) || n <= 0) return null
  return Math.min(Math.round(n), MAX_GOAL)
}

export function projectGoal(points: NetWorthPoint[], target: number, now: number): GoalProgress | null {
  const goal = cleanGoal(target)
  const latest = points[points.length - 1]
  if (goal == null || !latest) return null
  const current = latest.nw
  const base = { target: goal, current, fraction: Math.max(0, Math.min(1, current / goal)), remaining: Math.max(0, goal - current) }
  if (current >= goal) return { ...base, status: 'reached', perMonth: null, etaMs: null }

  // The oldest point inside the window is the other end of the line.
  const cutoff = now - PACE_WINDOW_DAYS * DAY
  // Points from before cash was counted are skipped: the jump isn't progress.
  const from = points.find((p) => p.t >= cutoff && p !== latest && !cashNewlyCounted(p, latest))
  const days = from ? (latest.t - from.t) / DAY : 0
  if (!from || days < MIN_PACE_DAYS) return { ...base, status: 'need-more-data', perMonth: null, etaMs: null }

  const perDay = (latest.nw - from.nw) / days
  const perMonth = perDay * 30
  if (perDay <= 0) return { ...base, status: 'not-moving', perMonth, etaMs: null }
  const etaMs = latest.t + ((goal - current) / perDay) * DAY
  if (etaMs - now > MAX_ETA_YEARS * 365 * DAY) return { ...base, status: 'far-off', perMonth, etaMs: null }
  return { ...base, status: 'on-pace', perMonth, etaMs }
}

/** The active profile's saved goal, or null. */
export function loadNetWorthGoal(): number | null {
  try { return cleanGoal(loadSlot('netWorthGoal')) } catch { return null }
}

export function saveNetWorthGoal(target: number | null) {
  writeSlot('netWorthGoal', target == null ? null : cleanGoal(target))
}
