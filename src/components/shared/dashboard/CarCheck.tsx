'use client'

// Asks a returning visitor whether the car DriveReady saved for them is
// really theirs. Older versions saved every car anyone priced.

import { clearSynced, loadSlot, writeSlot } from '@/lib/shared/profile'

export default function CarCheck({ label }: { label: string | null }) {
  const name = label ? `the ${label}` : 'the car'
  return (
    <aside className="dash-notice" aria-label="Check your car">
      <p>
        <strong>Is {name} yours?</strong> DriveReady used to add every car you priced to these numbers.
        Remove it if you were only looking.
      </p>
      <span className="dash-notice-actions">
        <button type="button" onClick={() => writeSlot('drive', { ...loadSlot('drive'), source: 'mine' })}>It&apos;s mine</button>
        <button type="button" onClick={() => clearSynced('drive')}>Remove it</button>
      </span>
    </aside>
  )
}
