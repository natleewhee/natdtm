'use client'

import { useId, useState } from 'react'
import { inKopi, KOPI_PRICES_LABEL } from '@/lib/shared/kopi'

// "What's that in kopi?": a small button beside an answer that turns the
// figure into kopi, chicken rice and MRT rides. Closed until asked for, so
// it never sits between someone and their answer.
export default function KopiConverter({ amount, what }: { amount?: number | null; what: string }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const lines = inKopi(amount)
  if (lines.length === 0) return null
  return (
    <div className="kopi">
      <button type="button" className="kopi-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">☕</span> {open ? 'Back to dollars' : 'What’s that in kopi?'}
      </button>
      <div id={id} className="kopi-panel" hidden={!open}>
        <p className="kopi-what">{what} is about</p>
        <ul className="kopi-list">
          {lines.map((l) => (
            <li key={l.id}>
              <span className="kopi-emoji" aria-hidden="true">{l.emoji}</span>
              <span><strong>{l.count}</strong> {l.name}<span className="kopi-habit">{l.habit}</span></span>
            </li>
          ))}
        </ul>
        <p className="kopi-note">{KOPI_PRICES_LABEL}. Just for a sense of scale.</p>
      </div>
    </div>
  )
}
