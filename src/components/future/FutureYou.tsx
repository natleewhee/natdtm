'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { futureAt, futureRange } from '@/lib/future/model'
import { LOOKS, loadLook, saveLook } from '@/lib/shared/look'
import { getEffectiveMode } from '@/lib/shared/themeMode'
import type { FutureHandle } from './stage'

// "Meet future you": under RetireWell's answer, closed until asked for. The
// canvas is decoration; the title and sentence beside the slider say the same
// thing in words, and are all that shows when 3D can't run.
function Scene({ result }: { result: Record<string, any> }) {
  const range = futureRange(result)!
  const [picked, setPicked] = useState(range.start)
  // A new answer can shorten the range under a slider that was already moved.
  const age = Math.min(range.max, Math.max(range.min, picked))
  const moment = useMemo(() => futureAt(result, age), [result, age])
  const [look, setLook] = useState(loadLook)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const holder = useRef<HTMLDivElement | null>(null)
  const stage = useRef<FutureHandle | null>(null)
  const latest = useRef({ moment, look })
  const id = useId()

  useEffect(() => { latest.current = { moment, look } }, [moment, look])
  useEffect(() => { stage.current?.show(moment.scene, moment.age) }, [moment])
  useEffect(() => { stage.current?.look(LOOKS[look]) }, [look])
  useEffect(() => {
    const host = holder.current
    if (!host) return
    let gone = false
    const canvas = document.createElement('canvas')
    canvas.className = 'town-canvas'
    host.prepend(canvas)
    import('./stage').then(({ createFutureStage }) => {
      if (gone) return
      const { moment: m, look: l } = latest.current
      stage.current = createFutureStage({
        canvas, look: LOOKS[l], scene: m.scene, age: m.age,
        night: getEffectiveMode() === 'dark',
        still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      })
      setState('ready')
    }).catch(() => { if (!gone) setState('failed') })
    return () => { gone = true; stage.current?.dispose(); stage.current = null; canvas.remove() }
  }, [])

  return (
    <div className="future-panel">
      <div className="town-view" data-state={state}>
        <div className="town-scene future-scene" ref={holder} aria-hidden="true" />
        {state === 'loading' && <p className="town-status" role="status">Fetching future you…</p>}
        {state === 'failed' && <p className="town-status" role="status">This browser can’t draw future you, but here is what they’re up to.</p>}
      </div>
      <div className="future-words" aria-live="polite" data-scene={moment.scene}>
        <p className="future-title">{moment.title}</p>
        <p>{moment.text}</p>
      </div>
      <label htmlFor={id} className="future-label">Your age <strong>{age}</strong></label>
      <input id={id} className="future-slider" type="range" min={range.min} max={range.max} step={1} value={age} onChange={(e) => setPicked(Number(e.target.value))} />
      <p className="future-ends" aria-hidden="true"><span>{range.min}</span><span>{range.max}</span></p>
      {state !== 'failed' && (
        <button type="button" className="me-btn me-btn--ghost" onClick={() => setLook((i) => { const n = (i + 1) % LOOKS.length; saveLook(n); return n })}>
          Change how I look
        </button>
      )}
    </div>
  )
}

export default function FutureYou({ result }: { result: Record<string, any> }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  if (!futureRange(result)) return null
  return (
    <div className="kopi future">
      <button type="button" className="kopi-btn" aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span aria-hidden="true">🏖️</span> {open ? 'Close future you' : 'Meet future you'}
      </button>
      <div id={id} hidden={!open}>{open && <Scene result={result} />}</div>
    </div>
  )
}
