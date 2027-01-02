'use client'

import { useEffect, useRef } from 'react'
import { saveToolInputs } from '@/lib/shared/profile'

/**
 * Keeps what was typed in a tool's form on the active profile. Nothing is
 * written until something changes, so only opening the page saves nothing.
 * `ready` turns true once the page has restored what was there before.
 * `saveFirst`: keep the starting form too, when a link supplied it.
 */
export function useKeepForm(tool: string, ready: boolean, form: Record<string, unknown>, saveFirst = false) {
  const json = JSON.stringify(form)
  const last = useRef<string | null>(null)
  useEffect(() => {
    if (!ready) return
    if (last.current === null && !saveFirst) { last.current = json; return }
    if (last.current === json) return
    last.current = json
    saveToolInputs(tool, JSON.parse(json))
  }, [tool, ready, json, saveFirst])
}
