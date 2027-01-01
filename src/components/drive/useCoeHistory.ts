'use client'

import { useEffect, useState } from 'react'
import { COE_HISTORY_ENDPOINT } from '@/lib/drive/endpoints'

/** Every COE bidding exercise on record, or null until (or unless) it loads. */
export function useCoeHistory(): Record<string, any>[] | null {
  const [history, setHistory] = useState<Record<string, any>[] | null>(null)
  useEffect(() => {
    let on = true
    fetch(COE_HISTORY_ENDPOINT).then((r) => r.json())
      .then((d) => { if (on && Array.isArray(d.history) && d.history.length) setHistory(d.history) })
      .catch(() => {}) // the page falls back to the last recorded premium and says so
    return () => { on = false }
  }, [])
  return history
}
