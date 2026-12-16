'use client'

// A one-time note for returning visitors: WhatETF was retired and any
// figures saved in it were dropped. Shown only on the filled dashboard (a
// new visitor never knew the tool), dismissed per device.

import { useSyncExternalStore } from 'react'

const KEY = 'ndtm_notice_etf_retired_v1'
const listeners = new Set<() => void>()

function read(): boolean {
  try { return localStorage.getItem(KEY) === '1' } catch { return true }
}
function subscribe(cb: () => void) {
  listeners.add(cb)
  return () => { listeners.delete(cb) }
}
function dismiss() {
  try { localStorage.setItem(KEY, '1') } catch { /* private mode: hide for this visit only */ }
  listeners.forEach((cb) => cb())
}

export default function RetiredNotice() {
  // Server and first client render treat it as dismissed, so nothing flashes.
  const seen = useSyncExternalStore(subscribe, read, () => true)
  if (seen) return null
  return (
    <aside className="dash-notice" aria-label="What changed">
      <p>
        <strong>WhatETF has been retired.</strong> Any figures you saved there are no longer stored,
        and net worth now counts only the balances you enter in RetireWell and MyLedger.
      </p>
      <button type="button" onClick={dismiss}>Got it</button>
    </aside>
  )
}
