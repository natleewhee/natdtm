'use client'

import { useEffect, useRef, useState } from 'react'
import type { PlotId, Town } from '@/lib/town/model'
import { getEffectiveMode } from '@/lib/shared/themeMode'
import type { StageHandle } from './stage'

// The 3D scene and the names floating over it. Decoration as far as the page
// is concerned: everything it shows is also in the list beside it, so a
// keyboard, a screen reader or a browser without WebGL misses nothing.
export default function TownView({ town, selected, onPick }: { town: Town; selected: PlotId | null; onPick: (id: PlotId) => void }) {
  const holder = useRef<HTMLDivElement | null>(null)
  const stage = useRef<StageHandle | null>(null)
  const pickRef = useRef(onPick)
  const selectedRef = useRef(selected)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')

  useEffect(() => { pickRef.current = onPick }, [onPick])
  useEffect(() => { selectedRef.current = selected; stage.current?.select(selected) }, [selected])

  useEffect(() => {
    const host = holder.current
    if (!host) return
    let gone = false
    // A canvas of its own per mount: a disposed one can't be drawn on again.
    const canvas = document.createElement('canvas')
    canvas.className = 'town-canvas'
    host.prepend(canvas)
    import('./stage').then(({ createTownStage }) => {
      if (gone) return
      const labels: Record<string, HTMLElement> = {}
      host.querySelectorAll<HTMLElement>('[data-label]').forEach((el) => { labels[el.dataset.label!] = el })
      stage.current = createTownStage({
        canvas, town, labels,
        night: getEffectiveMode() === 'dark',
        still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
        onPick: (id) => pickRef.current(id),
      })
      if (selectedRef.current) stage.current.select(selectedRef.current)
      setState('ready')
    }).catch(() => { if (!gone) setState('failed') })
    return () => {
      gone = true
      stage.current?.dispose()
      stage.current = null
      canvas.remove()
    }
  }, [town])

  return (
    <div className="town-view" data-state={state}>
      <div className="town-scene" ref={holder} aria-hidden="true">
        {town.plots.filter((p) => p.id !== 'car').map((p) => (
          <span key={p.id} data-label={p.id} className={`town-label${p.built ? '' : ' town-label--empty'}${selected === p.id ? ' town-label--on' : ''}`}>
            {p.short}
          </span>
        ))}
      </div>
      {state === 'loading' && <p className="town-status" role="status">Building your town…</p>}
      {state === 'failed' && <p className="town-status" role="status">This browser can’t draw the 3D town. Everything in it is listed here.</p>}
    </div>
  )
}
