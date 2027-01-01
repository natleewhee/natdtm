'use client'

// Shown under a HouseMuch result when it differs from the home already in
// your numbers. A sale estimate never changes that home by itself (see
// src/lib/house/owned.ts).

import { useMemo, useSyncExternalStore } from 'react'
import { C } from '@/lib/shared/theme'
import { SGD } from '@/lib/shared/money'
import { loadSlot, readStoreSnapshot, saveModule, subscribeToNumbers } from '@/lib/shared/profile'
import { isConfirmedHome, isSavedHome } from '@/lib/house/owned'
import Button from '@/components/shared/Button'

/** The active profile's `house` slot, live. */
function useHouseSlot(): Record<string, any> | null {
  // Keyed on the snapshot, which the React Compiler can't see (as in OwnCarCard).
  'use no memo'
  const snapshot = useSyncExternalStore(subscribeToNumbers, readStoreSnapshot, () => null)
  return useMemo(() => (snapshot == null ? null : loadSlot('house')), [snapshot])
}

export default function OwnHomeCard({ values }: { values: Record<string, any> }) {
  const slot = useHouseSlot()
  if (!isConfirmedHome(slot) || isSavedHome(slot, values)) return null
  return (
    <section aria-label="Your home in your numbers" data-testid="own-home" style={{ marginTop: 20, background: C.surface, border: `1.5px solid ${C.border}`, borderRadius: C.rL, padding: '16px 20px', display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <div style={{ fontSize: C.sm, fontWeight: 700, color: C.primary }}>Your net worth still uses your saved home</div>
        <p style={{ margin: '4px 0 0', fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
          Saved: {SGD(slot!.propertyValue || 0)} value, {SGD(slot!.outstandingBalance || 0)} owed. This estimate: {SGD(values.propertyValue)} value, {SGD(values.outstandingBalance)} owed. Trying a sale price changes nothing unless you update it here.
        </p>
      </div>
      <Button variant="outline" onClick={() => saveModule('house', { ...values, source: 'mine' })}>Update my home</Button>
    </section>
  )
}
