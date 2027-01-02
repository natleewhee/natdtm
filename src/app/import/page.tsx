'use client'

// /import#v1.<payload> — the receiving end of "Send to my phone"
// (super-app plan U11). Reads the fragment in the browser only, shows what
// it would bring over, and replaces this device's profiles on confirm.

import Link from 'next/link'
import { useEffect, useState, type ReactPortal, type ReactNode, type ReactElement, type Key, type JSXElementConstructor } from 'react'
import { useRouter } from 'next/navigation'
import ShellHeader from '@/components/shared/ShellHeader'
import { importProfiles, previewImport } from '@/lib/shared/profile'
import { decodeTransfer, describeTransfer } from '@/lib/shared/transfer'
import { getTool } from '@/lib/shared/tools'

const SLOT_NAMES: Record<string, string> = { flow: 'Capacity', afford: 'Home budget', renew: 'Renew or Replace' }
const toolName = (id: string) => SLOT_NAMES[id] ?? getTool(id)?.name ?? id

const quoted = (names: string[]) => new Intl.ListFormat('en-SG').format(names.map((n) => `“${n}”`))

export default function ImportPage() {
  const router = useRouter()
  const [state, setState] = useState<{ status: string; json?: any; summary?: any[]; plan?: ReturnType<typeof previewImport>; error?: string }>({ status: 'reading' })

  useEffect(() => {
    let live = true
    const hash = window.location.hash
    decodeTransfer(hash)
      .then((json) => {
        if (!live) return
        // Decoded into memory: now drop the numbers from the address bar
        // and this tab's history, before any confirm. (Done here, not
        // before decoding, so a remount re-running this effect still
        // finds the fragment.)
        window.history.replaceState(null, '', '/import')
        const plan = previewImport(json)
        setState(plan.kind === 'full' ? { status: 'full', error: plan.error } : { status: 'ready', json, summary: describeTransfer(json), plan })
      })
      .catch((err) => { if (live) setState({ status: 'error', error: (err as Error).message }) })
    return () => { live = false }
  }, [])

  const confirm = () => {
    // Another tab may have changed this device since the link opened; what
    // the person agreed to must still be what happens.
    const plan = previewImport(state.json)
    if (plan.kind === 'full') { setState({ status: 'full', error: plan.error }); return }
    if (JSON.stringify(plan) !== JSON.stringify(state.plan)) { setState({ ...state, plan }); return }
    const res = importProfiles(state.json)
    if (!res.ok) { setState({ status: 'error', error: res.error ?? undefined }); return }
    router.push('/')
  }

  return (
    <>
      <ShellHeader title="Import my numbers" />
      <div className="me-wrap">
        <h1 className="me-title">Import my numbers</h1>
        {state.status === 'reading' && <p className="me-hint" aria-busy="true">Reading the link…</p>}
        {state.status === 'error' && (
          <>
            <p className="me-msg me-msg--error" role="alert">{state.error}</p>
            <Link href="/me" className="me-link">Make a new link →</Link>
          </>
        )}
        {state.status === 'full' && <p className="me-msg me-msg--error" role="alert">{state.error}</p>}
        {state.status === 'ready' && (
          <section className="me-card">
            <p className="me-hint">This link carries:</p>
            <ul className="me-profiles">
              {state.summary!.map((p: any, i: number) => (
                <li key={i}>
                  <span>{p.name}</span>
                  <span className="me-hint">{p.tools.length ? p.tools.map(toolName).join(', ') : p.other ? 'net worth goal or history' : 'no numbers yet'}</span>
                </li>
              ))}
            </ul>
            {state.plan!.kind === 'replace' && state.plan!.replaces.length > 0 && (
              <p className="me-warn">Importing replaces what is on this device now: {quoted(state.plan!.replaces)}.</p>
            )}
            {state.plan!.kind === 'update' && <p className="me-warn">This replaces the numbers in {quoted([state.plan!.updates])} on this device. Other profiles stay as they are.</p>}
            {state.plan!.kind === 'add' && <p className="me-hint">This is added to the device. Profiles already here stay as they are.</p>}
            <div className="me-row">
              <button type="button" className="me-btn" onClick={confirm}>{state.plan!.kind === 'replace' && state.plan!.replaces.length > 0 ? 'Replace and import' : 'Import'}</button>
              <Link href="/" className="me-btn me-btn--ghost">Cancel</Link>
            </div>
          </section>
        )}
      </div>
    </>
  )
}
