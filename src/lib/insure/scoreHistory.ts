// InsureCheck's score history, kept in the active profile's
// `insureHistory` slot of the "My Numbers" store (src/lib/shared/profile.ts,
// schema v7). It used to live under its own `iga_score_history[:profileId]`
// localStorage key, which profile export/import never carried; the v7
// migration moves any such key into the profile on first load.
import { loadSlot, writeSlot } from '../shared/profile.ts'

const MAX_ENTRIES = 24
const SAME_CHECK_MS = 5_000

/**
 * Append a score entry to the active profile's history, capped at
 * MAX_ENTRIES most recent. Safe no-op if storage is unavailable.
 * @param {number} score
 */
export function appendScoreHistory(score: number) {
  if (typeof score !== 'number' || Number.isNaN(score)) return
  const history = loadScoreHistory()
  // The scoring screen can run twice for one check; the second is not a new check.
  const last = history[history.length - 1]
  const now = Date.now()
  if (last && last.score === score && now - Date.parse(last.date) < SAME_CHECK_MS) return
  history.push({ score, date: new Date(now).toISOString() })
  writeSlot('insureHistory', history.slice(-MAX_ENTRIES))
}

/**
 * @returns {{score:number,date:string}[]} oldest-first
 */
export function loadScoreHistory(): {score:number,date:string}[] {
  try {
    const stored = loadSlot('insureHistory')
    return Array.isArray(stored) ? stored.filter((e) => e && typeof e.score === 'number') : []
  } catch {
    return []
  }
}

export function clearScoreHistory() {
  writeSlot('insureHistory', null)
}
