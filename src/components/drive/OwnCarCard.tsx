'use client'

// "Is this your car?" under a DriveReady result. Nothing about a priced car
// reaches the dashboard until this is pressed (see src/lib/drive/owned.ts).

import { useMemo, useSyncExternalStore } from 'react'
import { C } from '@/lib/shared/theme'
import { SGD } from '@/lib/shared/money'
import { clearSynced, loadSlot, readStoreSnapshot, saveModule, subscribeToNumbers } from '@/lib/shared/profile'
import { driveSlotFrom, hasCar, isSavedCar } from '@/lib/drive/owned'
import Button from '@/components/shared/Button'

/** The active profile's `drive` slot, live. */
export function useDriveSlot(): Record<string, any> | null {
  // loadSlot() reads the store, so it must be keyed on the snapshot; the
  // React Compiler can't see that dependency (same as useHomeView).
  'use no memo'
  const snapshot = useSyncExternalStore(subscribeToNumbers, readStoreSnapshot, () => null)
  return useMemo(() => (snapshot == null ? null : loadSlot('drive')), [snapshot])
}

export default function OwnCarCard({ r }: { r: Record<string, any> }) {
  const slot = useDriveSlot()
  const values = driveSlotFrom(r)
  const saved = isSavedCar(slot, values)
  const other = !saved && hasCar(slot)
  const otherName = slot?.carLabel ? `the ${slot.carLabel}` : 'a car'

  return (
    <section aria-label="Is this your car?" data-testid="own-car" style={{ marginTop: 12, background: C.surface, border: `1.5px solid ${C.border}`, borderRadius: C.rL, padding: '16px 20px', display: 'flex', gap: 14, alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap' }}>
      <div style={{ flex: '1 1 260px', minWidth: 0 }}>
        <div style={{ fontSize: C.sm, fontWeight: 700, color: C.primary }}>
          {saved ? 'This car is in your numbers' : 'Is this your car?'}
        </div>
        <p role="status" style={{ margin: '4px 0 0', fontSize: C.xs, color: C.muted, lineHeight: 1.5 }}>
          {saved
            ? 'Its value, loan and instalment count towards your net worth and debt limit on the home page.'
            : other
              ? `Your numbers currently count ${otherName} (${SGD(slot!.monthlyInstalment)}/mo). Adding this one replaces it.`
              : 'Just looking? Nothing changes on your home page. If you own it, add it so your net worth and debt limit count it.'}
        </p>
      </div>
      {saved
        ? <Button variant="outline" onClick={() => clearSynced('drive')}>Remove from my numbers</Button>
        : <Button variant="outline" onClick={() => saveModule('drive', { ...values, source: 'mine' })}>{other ? 'Replace with this car' : 'Add to my numbers'}</Button>}
    </section>
  )
}
