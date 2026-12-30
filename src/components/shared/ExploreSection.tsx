'use client'

import { useState } from 'react'

// A closed drawer of detail under an answer: tables, charts, assumptions.
// Closed by default so a results page reads as an answer first and a report
// only if you want one. Warnings and caveats that change the answer never go
// in here on their own.
export default function ExploreSection({ title, defaultOpen = false, children }: { title?: any; defaultOpen?: any; children?: any; }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="fold">
      <button type="button" className="fold-btn" data-fold="" onClick={() => setOpen((o: any) => !o)} aria-expanded={open}>
        {title}
        <svg className="fold-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {open && <div className="fold-body">{children}</div>}
    </div>
  )
}
