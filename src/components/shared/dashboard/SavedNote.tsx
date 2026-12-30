'use client'

// "Saved. Your net worth is up S$10,000." for the moment you land back on the
// home page from setup, so an update never feels like it went nowhere.

import { useEffect, useState } from 'react'
import { maskFigures } from '@/lib/shared/privacy'

const KEY = 'ndtm_just_saved'

/** Called by /start just before it goes home, with the net worth from before the save. */
export function rememberSave(netWorthBefore: number | null) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ before: netWorthBefore })) } catch { /* no note then */ }
}

function read(): { before: number | null } | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null')
    return v && typeof v === 'object' ? { before: typeof v.before === 'number' ? v.before : null } : null
  } catch { return null }
}

export default function SavedNote({ netWorth, hide }: { netWorth: number | null; hide: boolean }) {
  // Only ever mounted in the browser, once the store has been read.
  const [saved] = useState(read)
  useEffect(() => { try { sessionStorage.removeItem(KEY) } catch { /* nothing to clear */ } }, [])
  if (!saved) return null
  const change = saved.before != null && netWorth != null ? Math.round(netWorth - saved.before) : null
  const text = change
    ? `Saved. Your net worth is ${change > 0 ? 'up' : 'down'} S$${Math.abs(change).toLocaleString('en-SG')}.`
    : saved.before == null
    ? 'Saved. Here is your money on one screen.'
    : 'Saved. Everything is up to date.'
  return <p className="dash-saved" role="status">{hide ? maskFigures(text) : text}</p>
}
