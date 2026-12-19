'use client'

// /me/history: net worth over time for the active profile. natdtm has no
// server, so the points are the ones this browser kept each day the home
// page was opened (src/lib/shared/history.ts). Nothing is uploaded.

import Link from 'next/link'
import { useMemo, useState, useSyncExternalStore } from 'react'
import ShellHeader from '@/components/shared/ShellHeader'
import ProfileScope from '@/components/shared/ProfileScope'
import { readStoreSnapshot, subscribeToNumbers } from '@/lib/shared/profile'
import { changeSince, clearNetWorthHistory, loadNetWorthHistory, type NetWorthPoint } from '@/lib/shared/history'
import { maskFigures, readPrivacy, subscribeToPrivacy } from '@/lib/shared/privacy'

const SERVER = '\u0000server'
const W = 640, H = 220, PAD_L = 8, PAD_R = 8, PAD_T = 14, PAD_B = 14

const sgd = (n: number) => `${n < 0 ? '−' : ''}S$${Math.abs(Math.round(n)).toLocaleString('en-SG')}`
const signed = (n: number) => (n === 0 ? 'No change' : `${n < 0 ? '−' : '+'}S$${Math.abs(Math.round(n)).toLocaleString('en-SG')}`)
const day = (t: number) => new Date(t).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Singapore' })

/** The line, scaled to the chart box. Time runs left to right on a true time axis. */
function chartPaths(points: NetWorthPoint[]) {
  const t0 = points[0].t, t1 = points[points.length - 1].t
  const lo = Math.min(...points.map((p) => p.nw)), hi = Math.max(...points.map((p) => p.nw))
  const span = hi - lo || 1
  const x = (t: number) => PAD_L + ((t - t0) / (t1 - t0 || 1)) * (W - PAD_L - PAD_R)
  const y = (v: number) => PAD_T + (1 - (v - lo) / span) * (H - PAD_T - PAD_B)
  const line = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)} ${y(p.nw).toFixed(1)}`).join(' ')
  const area = `${line} L${x(t1).toFixed(1)} ${H - PAD_B} L${x(t0).toFixed(1)} ${H - PAD_B} Z`
  return { line, area, last: { x: x(t1), y: y(points[points.length - 1].nw) }, lo, hi }
}

function HistoryPanel() {
  // Reads the store inside a useMemo keyed on the store snapshot; the React
  // Compiler would treat the argument-less loader as constant and keep the
  // first result, so "Clear this history" would not redraw.
  'use no memo'
  const snapshot = useSyncExternalStore(subscribeToNumbers, readStoreSnapshot, () => SERVER)
  const hide = useSyncExternalStore(subscribeToPrivacy, readPrivacy, () => false)
  const [now] = useState(() => Date.now())
  const points = useMemo(() => (snapshot === SERVER ? [] : loadNetWorthHistory()), [snapshot])

  if (snapshot === SERVER) return <div className="me-wrap" aria-busy="true" />

  const mask = hide ? (x: string) => maskFigures(x) as string : (x: string) => x
  const latest = points[points.length - 1]
  const rows = [
    { label: 'Last 30 days', c: changeSince(points, 30, now) },
    { label: 'Last 90 days', c: changeSince(points, 90, now) },
    { label: 'Since the first point', c: changeSince(points, 100_000, now) },
  ].filter((r) => r.c)

  const clear = () => {
    if (window.confirm('Clear the saved net worth history for this profile? Your numbers in each tool are not touched.')) clearNetWorthHistory()
  }

  return (
    <div className="me-wrap">
      <h1 className="me-title">Net worth over time</h1>
      <p className="me-lede">
        A point is kept on each day you open the home page with a net worth on it, so this fills in as you come back.
        It stays in this browser, with the rest of your numbers.
      </p>

      {points.length < 2 && (
        <section className="me-card" aria-labelledby="hist-empty">
          <h2 id="hist-empty" className="me-h2">Not enough days yet</h2>
          <p className="me-hint">
            {latest ? `Today's point is saved (${mask(sgd(latest.nw))}). ` : 'There is no net worth to save yet. '}
            Open the home page on another day and the line appears here.
          </p>
          <Link href={latest ? '/' : '/start'} className="me-link">{latest ? 'Back to home →' : 'Set up my numbers →'}</Link>
        </section>
      )}

      {points.length >= 2 && (() => {
        const { line, area, last, lo, hi } = chartPaths(points)
        const first = points[0]
        return (
          <>
            <section className="me-card" aria-labelledby="hist-chart">
              <h2 id="hist-chart" className="me-h2">{mask(sgd(latest.nw))} on {day(latest.t)}</h2>
              <svg
                className="hist-chart" viewBox={`0 0 ${W} ${H}`} role="img"
                aria-label={mask(`Net worth from ${sgd(first.nw)} on ${day(first.t)} to ${sgd(latest.nw)} on ${day(latest.t)}, ${points.length} points. Lowest ${sgd(lo)}, highest ${sgd(hi)}.`)}
              >
                <path d={area} className="hist-area" />
                <path d={line} className="hist-line" />
                <circle cx={last.x} cy={last.y} r="4.5" className="hist-dot" />
              </svg>
              <p className="hist-axis"><span>{day(first.t)}</span><span>{day(latest.t)}</span></p>
              <p className="hist-scale">{mask(`Vertical scale: ${sgd(lo)} at the bottom to ${sgd(hi)} at the top, so small moves look bigger than they are.`)}</p>
              <dl className="hist-changes">
                {rows.map((r) => (
                  <div key={r.label}>
                    <dt>{r.label}</dt>
                    <dd>{mask(signed(r.c!.delta))}<span className="hist-from"> since {day(r.c!.from.t)}</span></dd>
                  </div>
                ))}
              </dl>
            </section>

            <section className="me-card" aria-labelledby="hist-data">
              <h2 id="hist-data" className="me-h2">The points</h2>
              <details>
                <summary className="me-link hist-summary">Show the data ({points.length})</summary>
                <table className="sum-table">
                  <caption className="sum-caption">Net worth by day, newest first</caption>
                  <thead><tr><th scope="col">Date</th><th scope="col">Net worth</th><th scope="col">Change</th></tr></thead>
                  <tbody>
                    {[...points].reverse().slice(0, 90).map((p, i, arr) => {
                      const prev = arr[i + 1]
                      return (
                        <tr key={p.t}>
                          <th scope="row">{day(p.t)}</th>
                          <td className="sum-value">{mask(sgd(p.nw))}</td>
                          <td>{prev ? mask(signed(p.nw - prev.nw)) : ''}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </details>
            </section>
          </>
        )
      })()}

      <section className="me-card" aria-labelledby="hist-manage">
        <h2 id="hist-manage" className="me-h2">Keep or clear</h2>
        <p className="me-hint">The history is part of this profile, so a backup file or a transfer link carries it too.</p>
        <div className="me-row">
          <Link href="/me" className="me-link">Back to Me</Link>
          {points.length > 0 && <button type="button" className="me-btn me-btn--ghost" onClick={clear}>Clear this history</button>}
        </div>
      </section>
    </div>
  )
}

export default function HistoryPage() {
  return (
    <ProfileScope>
      <ShellHeader title="Net worth over time" />
      <HistoryPanel />
    </ProfileScope>
  )
}
