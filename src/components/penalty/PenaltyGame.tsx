'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { buttonAim, landsAfter, readyAfter, OUTCOME_WORDS, takeShot, type Aim } from '@/lib/penalty/model'
import { LOOKS, loadLook, saveLook } from '@/lib/shared/look'
import { getEffectiveMode } from '@/lib/shared/themeMode'
import type { PenaltyHandle } from './stage'

// The game itself. Swiping the picture is one way to shoot; the three buttons
// are the other, and the result is always written out, so it plays the same
// from a keyboard, with a screen reader, or where 3D can't run.
export default function PenaltyGame({ distance, open }: { distance: number; open: boolean }) {
  const holder = useRef<HTMLDivElement | null>(null)
  const stage = useRef<PenaltyHandle | null>(null)
  const busy = useRef(false)
  const timers = useRef<number[]>([])
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [look, setLook] = useState(loadLook)
  const lookRef = useRef(look)
  const [score, setScore] = useState({ goals: 0, shots: 0 })
  const [words, setWords] = useState('')

  const shoot = useCallback((aim: Aim) => {
    if (busy.current) return
    const shot = takeShot(aim, distance, open)
    const tell = () => {
      setScore((s) => ({ goals: s.goals + (shot.outcome === 'goal' ? 1 : 0), shots: s.shots + 1 }))
      setWords(OUTCOME_WORDS[shot.outcome])
    }
    if (!stage.current) { tell(); return }
    stage.current.play(shot)
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { tell(); return }
    // Say it as the ball lands, not before. Timed here rather than by the
    // stage, which stops drawing while it is scrolled out of view.
    busy.current = true
    setWords('')
    timers.current = [window.setTimeout(tell, landsAfter(shot) * 1000 + 80), window.setTimeout(() => { busy.current = false }, readyAfter(shot) * 1000)]
  }, [distance, open])

  useEffect(() => { lookRef.current = look; stage.current?.look(LOOKS[look]) }, [look])
  useEffect(() => {
    const host = holder.current
    if (!host) return
    let gone = false
    const canvas = document.createElement('canvas')
    canvas.className = 'town-canvas pen-canvas'
    host.prepend(canvas)
    import('./stage').then(({ createPenaltyStage }) => {
      if (gone) return
      stage.current = createPenaltyStage({
        canvas, distance, open, onAim: shoot, look: LOOKS[lookRef.current],
        night: getEffectiveMode() === 'dark',
        still: window.matchMedia('(prefers-reduced-motion: reduce)').matches,
      })
      setState('ready')
    }).catch(() => { if (!gone) setState('failed') })
    return () => { gone = true; timers.current.forEach(clearTimeout); busy.current = false; stage.current?.dispose(); stage.current = null; canvas.remove() }
  }, [distance, open, shoot])

  return (
    <div>
      <div className="town-view" data-state={state}>
        <div className="town-scene pen-scene" ref={holder} aria-hidden="true" />
        {state === 'loading' && <p className="town-status" role="status">Marking out the pitch…</p>}
        {state === 'failed' && <p className="town-status" role="status">This browser can’t draw the pitch, but you can still shoot.</p>}
      </div>
      <div className="pen-result" aria-live="polite">
        <p className="pen-words">{words || (state === 'failed' ? 'Pick a side.' : 'Swipe up from the ball to shoot, or pick a side.')}</p>
        {score.shots > 0 && <p className="pen-score">{score.goals} {score.goals === 1 ? 'goal' : 'goals'} from {score.shots}</p>}
      </div>
      <div className="pen-buttons" role="group" aria-label="Shoot">
        {(['left', 'middle', 'right'] as const).map((side) => (
          <button key={side} type="button" className="me-btn" onClick={() => shoot(buttonAim(side))}>
            {side === 'left' ? 'Left' : side === 'middle' ? 'Middle' : 'Right'}
          </button>
        ))}
      </div>
      {state !== 'failed' && (
        <button type="button" className="me-btn me-btn--ghost" onClick={() => setLook((i) => { const n = (i + 1) % LOOKS.length; saveLook(n); return n })}>
          Change how I look
        </button>
      )}
    </div>
  )
}
