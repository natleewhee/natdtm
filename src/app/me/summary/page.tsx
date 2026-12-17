'use client'

// /me/summary — a one-page printable summary of the active profile, for
// a spouse, an adviser or a banker. Built in the browser from the same
// engine as the home dashboard; "Print / save as PDF" uses the browser's
// own print dialog, so nothing is uploaded anywhere.

import Link from 'next/link'
import { useMemo, useSyncExternalStore } from 'react'
import ShellHeader from '@/components/shared/ShellHeader'
import ProfileScope from '@/components/shared/ProfileScope'
import { loadMyNumbers, readStoreSnapshot, subscribeToNumbers, getActiveProfileName } from '@/lib/shared/profile'
import { summarise, formatTile } from '@/lib/ledger/summary'
import { buildInsights } from '@/lib/shared/insights'
import { getTool } from '@/lib/shared/tools'

const SERVER = '\u0000server'

function SummaryPanel() {
  const snapshot = useSyncExternalStore(subscribeToNumbers, readStoreSnapshot, () => SERVER)
  const view = useMemo(() => {
    if (snapshot === SERVER) return null
    const data = loadMyNumbers()
    const summary = summarise(data)
    return { summary, insights: summary.hasData ? buildInsights(data) : [], name: getActiveProfileName() }
  }, [snapshot])

  if (!view) return <div className="sum-wrap" aria-busy="true" />
  const { summary, insights, name } = view

  if (!summary.hasData) {
    return (
      <div className="sum-wrap">
        <h1 className="sum-title">My summary</h1>
        <p className="sum-lede">There are no numbers to summarise yet.</p>
        <Link href="/start" className="me-link">Set up my numbers →</Link>
      </div>
    )
  }

  const today = new Date().toLocaleDateString('en-SG', { day: 'numeric', month: 'long', year: 'numeric' })
  const filled = summary.tiles.filter((t) => formatTile(t) != null)

  return (
    <div className="sum-wrap">
      <div className="sum-actions">
        <button type="button" className="me-btn" onClick={() => window.print()}>Print / save as PDF</button>
        <Link href="/me" className="me-link">Back to Me</Link>
      </div>
      <h1 className="sum-title">My money summary{name ? ` · ${name}` : ''}</h1>
      <p className="sum-lede">As of {today}. Built from figures entered on this device in nat does the math.</p>

      <table className="sum-table">
        <caption className="sum-caption">Key figures</caption>
        <thead><tr><th scope="col">Figure</th><th scope="col">Value</th><th scope="col">Detail</th></tr></thead>
        <tbody>
          {filled.map((t) => (
            <tr key={t.id}>
              <th scope="row">{t.label}</th>
              <td className="sum-value">{formatTile(t)}</td>
              <td>{t.sub}{t.checked ? ` · checked ${t.checked}` : ''}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {insights.length > 0 && (
        <section aria-labelledby="sum-insights">
          <h2 id="sum-insights" className="sum-h2">What the numbers say</h2>
          <ul className="sum-list">
            {insights.map((i) => (
              <li key={i.id}><strong>{i.title}</strong> {i.fact} <span className="sum-src">({getTool(i.toolId)?.name ?? 'natdtm'})</span></li>
            ))}
          </ul>
        </section>
      )}

      <p className="sum-note">
        Educational calculations, not financial advice. Figures are only as good as what was entered and may be out of date.
        Generated at natdtm.vercel.app.
      </p>
    </div>
  )
}

export default function SummaryPage() {
  return (
    <ProfileScope>
      <ShellHeader title="My summary" />
      <SummaryPanel />
    </ProfileScope>
  )
}
