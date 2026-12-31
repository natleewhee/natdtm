'use client'

import { useId, useState, type ReactNode } from 'react'
import { describeDetails, listOf, type DetailField } from '@/lib/shared/moreDetail'

/**
 * The optional part of a form, closed until someone wants it. Fields a tool
 * cannot answer without never go in here: CalcButton has to be able to focus
 * them. While closed it says what is being counted and assumed.
 */
export default function MoreDetail({ title, fields, children }: { title: string; fields: DetailField[]; children: ReactNode }) {
  const [open, setOpen] = useState(false)
  const noteId = useId()
  const { counting, assumed } = describeDetails(fields)
  const note = !open && (counting.length > 0 || assumed.length > 0)
  return (
    <div className="more">
      <button
        type="button" className="more-btn" data-more="" aria-expanded={open}
        aria-describedby={note ? noteId : undefined} onClick={() => setOpen((o) => !o)}
      >
        <span>{title} <span className="more-tag">Optional</span></span>
        <svg className="fold-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </button>
      {note && (
        <p id={noteId} className="more-note">
          {counting.length > 0 && <><strong>Already counting your {listOf(counting)}.</strong> </>}
          {assumed.length > 0 && <>I&apos;ll assume {listOf(assumed)}.</>}
        </p>
      )}
      {open && <div className="more-body">{children}</div>}
    </div>
  )
}
