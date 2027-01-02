'use client'

// /town: the active profile's numbers as a small 3D Singapore town. Optional
// and read-only: it is reached from the home page, asks for nothing, and
// saves nothing. Someone with no numbers yet sees the sample household's.

import Link from 'next/link'
import { useMemo, useState, useSyncExternalStore } from 'react'
import ShellHeader from '@/components/shared/ShellHeader'
import TownView from '@/components/town/TownView'
import { loadMyNumbers, readStoreSnapshot, subscribeToNumbers } from '@/lib/shared/profile'
import { maskFigures, readPrivacy, subscribeToPrivacy } from '@/lib/shared/privacy'
import { sampleNumbers } from '@/lib/shared/sampleHousehold'
import { buildTown, type PlotId } from '@/lib/town/model'

const SERVER = '\u0000server'
const sgd = (n: number) => `${n < 0 ? '−' : ''}S$${Math.abs(Math.round(n)).toLocaleString('en-SG')}`

function TownPanel() {
  // Same reason as useHomeView: loadMyNumbers() takes no arguments, so the
  // React Compiler would keep its first result.
  'use no memo'
  const snapshot = useSyncExternalStore(subscribeToNumbers, readStoreSnapshot, () => SERVER)
  const hide = useSyncExternalStore(subscribeToPrivacy, readPrivacy, () => false)
  const [selected, setSelected] = useState<PlotId | null>(null)
  const view = useMemo(() => {
    if (snapshot === SERVER) return null
    const mine = buildTown(loadMyNumbers())
    return mine.hasData ? { town: mine, sample: false } : { town: buildTown(sampleNumbers()), sample: true }
  }, [snapshot])

  if (!view) return <div className="town-wrap" aria-busy="true"><h1 className="me-title">Money town</h1></div>

  const { town, sample } = view
  const mask = (x: string) => (hide && !sample ? (maskFigures(x) as string) : x)
  return (
    <div className="town-wrap">
      <h1 className="me-title">{sample ? 'A sample money town' : 'Your money town'}</h1>
      <p className="town-lead">
        {sample
          ? <>This is a made-up household. <Link href="/start">Set up my numbers</Link> to build your own.</>
          : <>{town.netWorth != null && <>Net worth <strong>{mask(sgd(town.netWorth))}</strong>. </>}It grows as your numbers do.</>}
      </p>
      <div className="town-grid">
        <div>
          <TownView town={town} selected={selected} onPick={setSelected} />
          <p className="town-hint">One floor is {mask(sgd(town.floorValue))}, for every building. Drag to turn, tap a building to see what it is.</p>
        </div>
        <ul className="town-list" aria-label="What’s in the town">
          {town.plots.map((p) => {
            const on = selected === p.id
            return (
              <li key={p.id} className={`town-item${on ? ' town-item--on' : ''}`}>
                <button type="button" aria-expanded={on} onClick={() => setSelected(on ? null : p.id)}>
                  <span>{p.label}</span>
                  {!p.built && <span className="town-item-tag">Not built yet</span>}
                  <svg className="fold-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                </button>
                {on && (
                  <div className="town-item-body">
                    <p>{mask(p.text)}</p>
                    {!sample && <Link href={p.href} className="me-link">{p.linkLabel} →</Link>}
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

export default function TownPage() {
  return (
    <>
      <ShellHeader title="Money town" backHref="/" />
      <TownPanel />
    </>
  )
}
