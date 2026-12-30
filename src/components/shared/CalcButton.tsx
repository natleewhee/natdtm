'use client'

import type { ReactNode } from 'react'
import Button from './Button'
import { missingLabel, type MissingField } from '@/lib/shared/missing'

/**
 * The Calculate button. Never a dead grey button: while something is missing
 * it says what, and pressing it takes you to the first field that needs you.
 */
export default function CalcButton({ missing, onCalc, variant = 'accent', children }: {
  missing: MissingField[]; onCalc: () => void; variant?: string; children: ReactNode
}) {
  const ready = missing.length === 0
  const goToFirst = () => {
    const el = document.getElementById(missing[0].id)
    if (!el) return
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.focus({ preventScroll: true })
    el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'center' })
  }
  return (
    <Button
      type="button" variant={ready ? variant : 'waiting'} fullWidth
      onClick={ready ? onCalc : goToFirst}
    >
      {ready ? children : missingLabel(missing)}
    </Button>
  )
}
