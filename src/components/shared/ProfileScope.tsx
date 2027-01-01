'use client'

import { useEffect, useRef, useState } from 'react'
import { getActiveProfileId, subscribeToProfileChanges } from '@/lib/shared/profile'

// Remounts a tool's page subtree when the active profile changes, so
// every page's mount-time "load my numbers" effect re-runs for the new
// profile — the same effect the old full-page reload had, but instant
// and with no network round-trip or white flash.
//
// `gen` stays 0 through the initial mount and hydration (no churn), and
// only increments on a real post-mount profile change, so a normal page
// load never pays for a remount.
export default function ProfileScope({ children }: { children?: any; }) {
  const [gen, setGen] = useState(0)
  const idRef = useRef<any>(null)

  useEffect(() => {
    idRef.current = getActiveProfileId()
    return subscribeToProfileChanges(() => {
      const next = getActiveProfileId()
      if (next !== idRef.current) {
        idRef.current = next
        // Inputs in the address bar (DriveReady keeps its form there) belong
        // to the previous profile, and would refill the new one on remount.
        if (window.location.search) window.history.replaceState(null, '', window.location.pathname)
        setGen((g) => g + 1)
      }
    })
  }, [])

  // The remount above unmounts the ShellHeader/ProfileSwitcher along with
  // the page, discarding whatever focus the switcher's own handler set.
  // Put keyboard focus back on the switch trigger once the fresh subtree
  // has painted, so a keyboard-driven profile switch doesn't dump focus
  // to <body>. Skipped on the initial mount (gen 0).
  useEffect(() => {
    if (gen === 0 || typeof document === 'undefined') return
    const raf = requestAnimationFrame(() => {
      document.querySelector<HTMLElement>('[title="Switch profile"]')?.focus()
    })
    return () => cancelAnimationFrame(raf)
  }, [gen])

  return (
    <div key={gen} style={{ display: 'contents' }}>
      {children}
    </div>
  )
}
