'use client'

import { useState, useSyncExternalStore } from 'react'
import { renderResultPng, cardFileName, type ResultCardInput } from '@/lib/shared/resultImage'

const noop = () => () => {}
function probeShare(): boolean {
  try {
    const probe = new File([new Blob(['x'])], 'x.png', { type: 'image/png' })
    return typeof navigator.canShare === 'function' && navigator.canShare({ files: [probe] })
  } catch { return false }
}
/** True where the browser can share image files (false on the server and first render). */
export function useCanShareFiles(): boolean {
  return useSyncExternalStore(noop, probeShare, () => false)
}

export type ResultCardSpec = Omit<ResultCardInput, 'dateLabel' | 'hideAmounts'>

/** "Save as image" for one result: drawn in the browser, nothing uploaded. */
export default function SaveResultImage({ card }: { card: ResultCardSpec }) {
  const [hideAmounts, setHideAmounts] = useState(false)
  const [status, setStatus] = useState<string | null>(null)
  const canShare = useCanShareFiles()

  const make = () => renderResultPng({
    ...card,
    dateLabel: new Date().toLocaleDateString('en-SG', { day: 'numeric', month: 'long', year: 'numeric' }),
    hideAmounts,
  })

  const save = async () => {
    try {
      const url = URL.createObjectURL(await make())
      const a = document.createElement('a')
      a.href = url
      a.download = cardFileName(card.tool)
      document.body.appendChild(a); a.click(); a.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      setStatus('Image saved. It was made on this device; nothing was uploaded.')
    } catch { setStatus('Could not make the image in this browser.') }
  }
  const share = async () => {
    try {
      const file = new File([await make()], cardFileName(card.tool), { type: 'image/png' })
      await navigator.share({ files: [file], title: `${card.tool}: ${card.title}` })
    } catch (e: any) {
      if (e?.name !== 'AbortError') setStatus('Sharing did not work here. Use Save as image instead.')
    }
  }

  return (
    <div className="sum-share result-image no-print" data-testid="save-result-image">
      <button type="button" className="me-btn me-btn--ghost" onClick={save}>Save as image</button>
      {canShare && <button type="button" className="me-btn me-btn--ghost" onClick={share}>Share…</button>}
      <label className="sum-share-opt">
        <input type="checkbox" checked={hideAmounts} onChange={(e) => setHideAmounts(e.target.checked)} />
        Leave out the amounts
      </label>
      {status && <p className="me-hint sum-share-status" role="status">{status}</p>}
    </div>
  )
}
