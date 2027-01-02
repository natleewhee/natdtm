'use client'

// src/components/shared/dashboard/HomeDashboard.tsx
// The home page's main feature: the "Your money" snapshot (super-app
// plan U8). A new visitor gets the pitch plus a preview built from a
// sample household; a returning one gets their net worth, one next step,
// and the rest of their numbers underneath.
//
// The store lives in localStorage, so the server cannot know whether this
// visitor has numbers. Server render (and the first client render, for
// hydration) shows a neutral placeholder of the same height; the browser
// then picks the filled or empty state from the real store in one step,
// so a returning user never sees the empty state flash first. Tiles
// update live on a profile switch, a save in this tab or another tab.

import Link from 'next/link'
import { useEffect, useMemo, useSyncExternalStore } from 'react'
import { loadMyNumbers, readStoreSnapshot, subscribeToNumbers, getActiveProfileName } from '@/lib/shared/profile'
import { summarise, formatTile } from '@/lib/ledger/summary'
import { buildInsights } from '@/lib/shared/insights'
import { getTool } from '@/lib/shared/tools'
import { needsBackup } from '@/lib/shared/transfer'
import { cashNewlyCounted, changeSince, cleanHistory, snapshotNetWorth } from '@/lib/shared/history'
import { cleanGoal } from '@/lib/shared/goal'
import { sampleNumbers } from '@/lib/shared/sampleHousehold'
import { maskFigures, readPrivacy, setPrivacy, subscribeToPrivacy } from '@/lib/shared/privacy'
import ToolIcon from '@/components/shared/ToolIcon'
import RetiredNotice from './RetiredNotice'
import CarCheck from './CarCheck'
import SavedNote from './SavedNote'
import KopiConverter from '@/components/shared/KopiConverter'
import { needsOwnerCheck } from '@/lib/drive/owned'

const SERVER = '\u0000server'
const getServerSnapshot = () => SERVER

function Tile({ t, hide }: { t?: any; hide?: any; }) {
  const mask = hide ? maskFigures : (x: any) => x
  const tool = getTool(t.toolId)
  const value = formatTile(t)
  if (value == null) {
    return (
      <Link href={tool!.route} className="dash-tile dash-tile--empty">
        <span className="dash-tile-label">{t.label}</span>
        <span className="dash-tile-add">+ Add · {tool!.name}</span>
        <span className="dash-tile-sub">{t.sub}</span>
      </Link>
    )
  }
  return (
    <Link href={tool!.route} className={`dash-tile${t.tone === 'warn' ? ' dash-tile--warn' : ''}`}>
      <span className="dash-tile-label">{t.label}</span>
      <span className="dash-tile-value">{mask(value)}</span>
      <span className="dash-tile-sub">{mask(t.sub)}</span>
      {t.checked && t.stale && (
        <span className="dash-tile-checked dash-tile-checked--stale">Checked {t.checked} · worth a re-check</span>
      )}
    </Link>
  )
}

/** One line per insight; tap for the working. */
function InsightRow({ insight, hide }: { insight?: any; hide?: any; }) {
  const mask = hide ? maskFigures : (x: any) => x
  return (
    <details className="dash-insight">
      <summary>
        <span className="dash-insight-icon"><ToolIcon id={insight.toolId} size={18} /></span>
        <span className="dash-insight-title">{mask(insight.title)}</span>
        <svg className="fold-chevron" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
      </summary>
      <p className="dash-insight-fact">{mask(insight.fact)}</p>
      <Link href={insight.href} className="dash-insight-link">{insight.linkLabel} →</Link>
    </details>
  )
}

function EyeGlyph({ off }: { off?: any; }) {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
      {off && <path d="M4 4l16 16" />}
    </svg>
  )
}

/** Which home page this visitor gets: null while the store is unknown (server render, hydration). */
export function useHomeView() {
  // The React Compiler would cache loadMyNumbers() (it has no arguments, so
  // it looks constant) and the view would never see a save made in this tab,
  // such as the history point recorded below. The manual useMemo keyed on the
  // store snapshot is the real dependency, so opt this hook out.
  'use no memo'
  const snapshot = useSyncExternalStore(subscribeToNumbers, readStoreSnapshot, getServerSnapshot)
  return useMemo(() => {
    if (snapshot === SERVER) return null
    const data = loadMyNumbers()
    const summary = summarise(data)
    return { summary, cash: Number(data.flow?.liquidSavings) || 0, insights: summary.hasData ? buildInsights(data) : [], profileName: getActiveProfileName(), backup: needsBackup(summary.hasData), history: cleanHistory(data.netWorthHistory), goal: cleanGoal(data.netWorthGoal), carToCheck: needsOwnerCheck(data.drive) ? { label: data.drive.carLabel ?? null } : null }
  }, [snapshot])
}

const SIGN_MONEY = (n: number) => `${n < 0 ? '−' : '+'}S$${Math.abs(Math.round(n)).toLocaleString('en-SG')}`

/** "+S$4,200 since 12 Nov" for the hero, or null until there are two days of history. */
function netWorthDelta(history: { t: number, nw: number, cash?: number }[]) {
  const c = changeSince(history, 30, Date.now())
  if (!c) return null
  const since = new Date(c.from.t).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', timeZone: 'Asia/Singapore' })
  if (c.delta === 0) return `Unchanged since ${since}`
  const note = cashNewlyCounted(c.from, history[history.length - 1]) ? ', now counting your cash' : ''
  return `${SIGN_MONEY(c.delta)} since ${since}${note}`
}

/** The first-visit hero: what the site does, one button, and a labelled sample of the result. */
function NewVisitorHero() {
  const sample = useMemo(() => summarise(sampleNumbers()), [])
  const byId = Object.fromEntries(sample.tiles.map((t) => [t.id, t]))
  const nextStep = useMemo(() => buildInsights(sampleNumbers())[0] ?? null, [])
  const small = ['capacity', 'tdsr', 'insure', 'tax'].map((id) => byId[id]).filter(Boolean)
  return (
    <section className="dash dash--empty" aria-labelledby="dash-start-title">
      <div className="dash-pitch">
        <p className="dash-pitch-tag">Free · no account · stays in your browser</p>
        <h1 id="dash-start-title" className="dash-pitch-title">Your whole Singapore money picture, on one screen.</h1>
        <p className="dash-pitch-copy">
          Start with your age and salary to see your take-home pay and tax. Add your home, CPF
          or savings when you want your net worth and debt limit too. Only have one question?
          Go straight to a calculator.
        </p>
        <div className="dash-pitch-actions">
          <Link href="/start" className="dash-start-btn">Set up my numbers</Link>
          <a href="#tools" className="dash-pitch-skip">Just answer one question ↓</a>
        </div>
      </div>
      <div className="dash-sample" role="group" aria-labelledby="dash-sample-title">
        <div className="dash-sample-head">
          <h2 id="dash-sample-title" className="dash-sample-title">What you&apos;ll see</h2>
          <span className="dash-sample-tag">Sample household</span>
        </div>
        {byId.netWorth && (
          <div className="dash-sample-hero">
            <span className="dash-tile-label">{byId.netWorth.label}</span>
            <span className="dash-sample-value">{formatTile(byId.netWorth)}</span>
          </div>
        )}
        <div className="dash-sample-grid">
          {small.map((t) => (
            <div key={t.id} className={`dash-sample-cell${t.tone === 'warn' ? ' dash-sample-cell--warn' : ''}`}>
              <span className="dash-tile-label">{t.label}</span>
              <span className="dash-sample-cell-value">{formatTile(t)}</span>
            </div>
          ))}
        </div>
        {nextStep && <p className="dash-sample-next"><strong>Next step:</strong> {nextStep.title}</p>}
        <Link href="/town" className="me-link">See this household as a 3D town →</Link>
      </div>
    </section>
  )
}

export default function HomeDashboard() {
  const view = useHomeView()
  // Privacy mode: off by default, remembered per device (lib/shared/privacy.ts).
  const hide = useSyncExternalStore(subscribeToPrivacy, readPrivacy, () => false)

  const netWorthNow = view?.summary.tiles.find((t) => t.id === 'netWorth')?.value
  const cashNow = view?.cash ?? 0
  useEffect(() => {
    // One point a day for the history page; a no-op when nothing changed.
    if (typeof netWorthNow === 'number') snapshotNetWorth(netWorthNow, Date.now(), cashNow)
  }, [netWorthNow, cashNow])

  if (!view) {
    return <section className="dash dash--pending" aria-hidden="true" />
  }

  const { summary, insights, profileName, backup, history, goal, carToCheck } = view
  const delta = netWorthDelta(history)

  if (!summary.hasData) return <NewVisitorHero />

  const mask = hide ? maskFigures : (x: any) => x
  const netWorth = summary.tiles.find((t) => t.id === 'netWorth')
  const netValue = netWorth ? formatTile(netWorth) : null
  const goalNow = goal != null && netWorth?.value != null ? Math.max(0, Math.round((netWorth.value / goal) * 100)) : null
  const goalLine = goal != null && goalNow != null ? `${goalNow}% of your S$${goal.toLocaleString('en-SG')} goal` : null
  const rest = summary.tiles.filter((t) => t.id !== 'netWorth')
  const [nextStep, ...moreInsights] = insights

  return (
    <section className={`dash${hide ? ' dash--private' : ''}`} aria-labelledby="dash-title">
      <div className="dash-head">
        <h1 id="dash-title" className="dash-title">
          Your money{profileName ? <span className="dash-profile"> · {profileName}</span> : null}
          {hide && <span className="dash-private-tag">Numbers hidden</span>}
        </h1>
        <div className="dash-actions">
          <button
            type="button" className="dash-privacy"
            aria-pressed={hide}
            onClick={() => setPrivacy(!hide)}
          >
            <EyeGlyph off={hide} />
            {hide ? 'Show numbers' : 'Hide numbers'}
          </button>
          <Link href="/start" className="dash-update">Update my numbers</Link>
        </div>
      </div>

      <SavedNote netWorth={netWorth?.value ?? null} hide={hide} />
      <RetiredNotice />
      {carToCheck && <CarCheck label={carToCheck.label} />}
      <div className="dash-hero">
        {netWorth && (
          <div className="dash-hero-col">
          <Link href={netValue == null ? '/start' : history.length >= 2 ? '/me/history' : getTool(netWorth.toolId)!.route} className="dash-hero-worth">
            <span className="dash-hero-label">{netWorth.label}</span>
            {netValue != null
              ? <span className="dash-hero-value">{mask(netValue)}</span>
              : <span className="dash-tile-add">+ Add your balances</span>}
            {delta && <span className="dash-hero-delta" data-testid="net-worth-delta">{mask(delta)}</span>}
            {goalLine && <span className="dash-hero-delta" data-testid="net-worth-goal">{mask(goalLine)}</span>}
            <span className="dash-hero-sub">{mask(netWorth.sub)}</span>
            {netWorth.checked && <span className="dash-tile-checked">Checked {netWorth.checked}</span>}
            {history.length >= 2 && <span className="dash-hero-more">See how your net worth has moved →</span>}
          </Link>
          {!hide && (netWorth.value ?? 0) > 0 && <KopiConverter amount={netWorth.value} what="Your net worth" />}
          {goalLine && <Link href="/penalty" className="me-link"><span aria-hidden="true">⚽&nbsp;</span> Take a shot at your goal →</Link>}
          </div>
        )}
        {nextStep && (
          <div className="dash-next" role="group" aria-label="Your next step">
            <p className="dash-next-eyebrow">Your next step</p>
            <p className="dash-next-title">{mask(nextStep.title)}</p>
            <p className="dash-next-fact">{mask(nextStep.fact)}</p>
            <Link href={nextStep.href} className="dash-next-btn">{nextStep.linkLabel}</Link>
          </div>
        )}
      </div>

      <div className="dash-tiles">
        {rest.map((t) => <Tile key={t.id} t={t} hide={hide} />)}
      </div>
      {moreInsights.length > 0 && (
        <section className="dash-insights" aria-labelledby="dash-insights-title">
          <h2 className="dash-insights-title" id="dash-insights-title">Worth knowing</h2>
          {moreInsights.map((i) => <InsightRow key={i.id} insight={i} hide={hide} />)}
        </section>
      )}
      <Link href="/ledger" className="dash-plan">
        <span>
          <span className="dash-plan-title">Thinking about a big move?</span>
          <span className="dash-plan-copy">Sell the flat, buy a car, upgrade: see what each one does to these numbers first.</span>
        </span>
        <span className="dash-plan-cta">Plan it in MyLedger →</span>
      </Link>
      <Link href="/town" className="dash-plan">
        <span>
          <span className="dash-plan-title">See it all as a town</span>
          <span className="dash-plan-copy">Your home, CPF and savings as buildings in a small 3D Singapore. Just for fun.</span>
        </span>
        <span className="dash-plan-cta">Visit your money town →</span>
      </Link>
      {backup && (
        <p className="dash-backup">
          These numbers live only in this browser. <Link href="/me">Back up or send them to your phone →</Link>
        </p>
      )}
      <p className="dash-note">
        Figures come from what you entered in each tool, on this device only. Educational, not financial advice.
      </p>
    </section>
  )
}
