'use client'

// /penalty: swipe to shoot at your net worth goal. The ball is placed by how
// far along the goal you are. Optional and read-only: it is reached from the
// home page and the goal card, and saves nothing about your money.

import Link from 'next/link'
import { useMemo, useSyncExternalStore } from 'react'
import ShellHeader from '@/components/shared/ShellHeader'
import PenaltyGame from '@/components/penalty/PenaltyGame'
import { spotDistance } from '@/lib/penalty/model'
import { loadNetWorthGoal } from '@/lib/shared/goal'
import { loadMyNumbers, readStoreSnapshot, subscribeToNumbers } from '@/lib/shared/profile'
import { readPrivacy, subscribeToPrivacy } from '@/lib/shared/privacy'
import { summarise } from '@/lib/ledger/summary'

const SERVER = '\u0000server'
const sgd = (n: number) => `${n < 0 ? '−' : ''}S$${Math.abs(Math.round(n)).toLocaleString('en-SG')}`

function PenaltyPanel() {
  // Same reason as /town: the loaders take no arguments, so the React
  // Compiler would keep their first result.
  'use no memo'
  const snapshot = useSyncExternalStore(subscribeToNumbers, readStoreSnapshot, () => SERVER)
  const hide = useSyncExternalStore(subscribeToPrivacy, readPrivacy, () => false)
  const view = useMemo(() => {
    if (snapshot === SERVER) return null
    const goal = loadNetWorthGoal()
    const worth = summarise(loadMyNumbers()).tiles.find((t: any) => t.id === 'netWorth')?.value
    return { goal, worth: typeof worth === 'number' ? worth : null }
  }, [snapshot])

  if (!view) return <div className="pen-wrap" aria-busy="true"><h1 className="me-title">Penalty kick</h1></div>

  const { goal, worth } = view
  // Where the ball sits gives the progress away, so hidden numbers mean a practice spot.
  const real = !hide && goal != null && worth != null
  const fraction = real ? worth / goal : 0.5
  const reached = real && worth >= goal
  const distance = spotDistance(fraction)
  const far = distance.toFixed(distance % 1 < 0.05 || distance % 1 > 0.95 ? 0 : 1)
  return (
    <div className="pen-wrap">
      <h1 className="me-title">{real ? 'Shoot for your goal' : 'Penalty practice'}</h1>
      <p className="town-lead">
        {reached
          ? <>You’ve reached your {sgd(goal)} goal, so the keeper has stepped aside. <Link href="/me/history">Set the next one</Link></>
          : real
            ? <>You’re {Math.max(0, Math.floor(fraction * 100))}% of the way to {sgd(goal)}, so the ball is {far} m out. It moves in as you get closer.</>
            : hide
              ? <>Your numbers are hidden, so this is a practice spot.</>
              : goal != null
                ? <>This is a practice spot, halfway there. <Link href="/start">Add your balances</Link> to play from your own.</>
                : <>This is a practice spot, halfway there. <Link href="/me/history">Set a net worth goal</Link> to play from your own.</>}
      </p>
      <PenaltyGame distance={distance} open={reached} />
    </div>
  )
}

export default function PenaltyPage() {
  return (
    <>
      <ShellHeader title="Penalty kick" backHref="/" />
      <PenaltyPanel />
    </>
  )
}
