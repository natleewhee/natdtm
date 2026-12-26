// src/lib/shared/history.ts
// Net worth over time. natdtm has no server, so the only way to show how
// your numbers have moved is to remember them: each time the home page opens
// with a net worth on it, one point is kept in the active profile's
// `netWorthHistory` slot (so it travels with backups, transfer links and
// profile switches). Pure helpers first, then the storage glue.
//
// At most one point per Singapore calendar day (the day's latest wins), a
// point is skipped when nothing changed in the last 30 days, and only the
// most recent MAX_POINTS are kept.

import { loadSlot, writeSlot } from './profile.ts'

/** `cash` is how much of `nw` was cash savings; absent on points from before cash was counted. */
export type NetWorthPoint = { t: number, nw: number, cash?: number }

export const MAX_POINTS = 400
const DAY = 86_400_000
const SGT_OFFSET = 8 * 3_600_000 // Singapore is UTC+8 all year
const KEEPALIVE_DAYS = 30

/** The Singapore calendar day (days since the epoch) an instant falls on. */
export const sgtDay = (t: number) => Math.floor((t + SGT_OFFSET) / DAY)

/** Whether a stored value is a usable point. */
const isPoint = (p: any): p is NetWorthPoint => !!p && Number.isFinite(p.t) && Number.isFinite(p.nw)

/** Clean a stored list: valid points only, oldest first. */
export function cleanHistory(raw: unknown): NetWorthPoint[] {
  if (!Array.isArray(raw)) return []
  return raw.filter(isPoint).map((p) => ({ t: p.t, nw: Math.round(p.nw), ...(Number.isFinite(p.cash) ? { cash: Math.round(p.cash!) } : {}) })).sort((a, b) => a.t - b.t)
}

/**
 * The list after recording `nw` at `now`. Returns the same array reference
 * when nothing needs to change.
 */
export function recordPoint(list: NetWorthPoint[], nw: number, now: number, cash = 0): NetWorthPoint[] {
  if (!Number.isFinite(nw)) return list
  const value = Math.round(nw)
  const point: NetWorthPoint = { t: now, nw: value, ...(cash > 0 ? { cash: Math.round(cash) } : {}) }
  const last = list[list.length - 1]
  if (last && sgtDay(last.t) === sgtDay(now)) {
    if (last.nw === value) return list
    return [...list.slice(0, -1), point].slice(-MAX_POINTS)
  }
  if (last && last.nw === value && now - last.t < KEEPALIVE_DAYS * DAY) return list
  return [...list, point].slice(-MAX_POINTS)
}

/**
 * Change in net worth against the newest point that is at least `days` old
 * (or the oldest point when the history is shorter), or null when there is
 * nothing older than today to compare with.
 */
export function changeSince(list: NetWorthPoint[], days: number, now: number): { from: NetWorthPoint, delta: number } | null {
  if (list.length < 2) return null
  const latest = list[list.length - 1]
  const cutoff = now - days * DAY
  let from: NetWorthPoint | null = null
  for (const p of list) if (p.t <= cutoff) from = p
  from = from ?? list[0]
  if (from === latest) return null
  return { from, delta: latest.nw - from.nw }
}

/**
 * Whether a change is (partly) cash savings being counted for the first time,
 * so it can be labelled instead of reading as money made.
 */
export function cashNewlyCounted(from: NetWorthPoint, latest: NetWorthPoint): boolean {
  return (latest.cash ?? 0) > 0 && from.cash == null
}

/** Record today's net worth for the active profile. Returns the stored list. */
export function snapshotNetWorth(nw: number | null | undefined, now: number = Date.now(), cash = 0): NetWorthPoint[] {
  const list = loadNetWorthHistory()
  if (nw == null || !Number.isFinite(nw)) return list
  const next = recordPoint(list, nw, now, cash)
  if (next !== list) writeSlot('netWorthHistory', next)
  return next
}

/** The active profile's saved net worth points, oldest first. */
export function loadNetWorthHistory(): NetWorthPoint[] {
  try { return cleanHistory(loadSlot('netWorthHistory')) } catch { return [] }
}

export function clearNetWorthHistory() {
  writeSlot('netWorthHistory', null)
}

/** The Singapore calendar date of an instant, as YYYY-MM-DD. */
export const sgtDate = (t: number) => new Date(t + SGT_OFFSET).toISOString().slice(0, 10)

/**
 * The saved points as CSV, oldest first: one row per day, `date,net_worth_sgd`.
 * Whole dollars, no thousands separators, so a spreadsheet reads the number.
 */
export function historyToCsv(points: NetWorthPoint[]): string {
  return ['date,net_worth_sgd', ...points.map((p) => `${sgtDate(p.t)},${Math.round(p.nw)}`)].join('\r\n') + '\r\n'
}
