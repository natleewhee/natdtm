'use client'

import { useCallback, useRef } from 'react'

/**
 * Takes you to the answer after you press Calculate. The answer sits under a
 * long form, so on a phone nothing visible happened until you scrolled.
 *
 * Put `ref` on a wrapper that is always rendered (className "result-anchor",
 * tabIndex -1) and call `reveal()` from the button only, never on load, so
 * coming back to a page with saved results never moves it under you.
 */
export function useRevealResult() {
  const ref = useRef<HTMLDivElement | null>(null)
  const reveal = useCallback(() => {
    // Two frames: the first lets React put the answer on the page.
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      el.focus({ preventScroll: true })
      el.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' })
    }))
  }, [])
  return { ref, reveal }
}
