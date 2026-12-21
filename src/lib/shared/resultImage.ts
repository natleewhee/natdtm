// src/lib/shared/resultImage.ts
// A shareable picture of one calculator's result: the tool, a verdict, the one
// big number, a sentence and up to six supporting figures. Drawn in the
// browser (no upload) in the same light "cream" look as the summary card.
// `hideAmounts` masks every figure and keeps the labels.

import { LIGHT } from './theme.ts'
import { maskFigures } from './privacy.ts'
import { CARD_WIDTH, CARD_HEIGHT, DISPLAY, BODY, MONO, wrap, roundRect } from './shareImage.ts'

export type ResultTone = 'good' | 'bad' | 'neutral'

export type ResultCardInput = {
  /** Tool name, e.g. "TaxWise". */
  tool: string
  /** What was worked out, e.g. "Income tax, YA 2026". */
  title: string
  /** Short verdict word shown in a pill, e.g. "On track". */
  verdict?: string
  tone?: ResultTone
  headline: { label: string, value: string }
  sentence?: string
  rows: { label: string, value: string }[]
  dateLabel: string
  hideAmounts?: boolean
}

export const MAX_RESULT_ROWS = 6

export function drawResultCard(canvas: HTMLCanvasElement, input: ResultCardInput) {
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')
  const C = LIGHT
  const show = (s: string | null | undefined) => (input.hideAmounts ? (maskFigures(s ?? '') as string) : (s ?? ''))
  const PAD = 72
  const W = CARD_WIDTH - PAD * 2

  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'

  // Brand row.
  ctx.fillStyle = C.primary
  ctx.font = `700 34px ${DISPLAY}`
  ctx.fillText('nat does the math', PAD, 112)
  ctx.fillStyle = C.muted
  ctx.font = `400 26px ${MONO}`
  ctx.textAlign = 'right'
  ctx.fillText(input.dateLabel, CARD_WIDTH - PAD, 112)
  ctx.textAlign = 'left'

  // Tool and title.
  ctx.fillStyle = C.accentText
  ctx.font = `600 24px ${MONO}`
  ctx.fillText(input.tool.toUpperCase(), PAD, 208)
  ctx.fillStyle = C.primary
  ctx.font = `700 46px ${DISPLAY}`
  const titleLines = wrap(ctx, input.title, W, 2)
  titleLines.forEach((l, i) => ctx.fillText(l, PAD, 266 + i * 56))
  let y = 266 + (titleLines.length - 1) * 56 + 96

  // Verdict pill.
  const tone = input.tone ?? 'neutral'
  if (input.verdict) {
    ctx.font = `700 28px ${BODY}`
    const w = ctx.measureText(input.verdict).width + 56
    ctx.fillStyle = tone === 'good' ? C.greenBg : tone === 'bad' ? C.redBg : C.accentBg
    roundRect(ctx, PAD, y - 40, w, 64, 32)
    ctx.fill()
    ctx.fillStyle = tone === 'good' ? C.greenText : tone === 'bad' ? C.redText : C.accentText
    ctx.fillText(input.verdict, PAD + 28, y + 4)
  }
  y += 80

  // Headline number.
  ctx.fillStyle = C.muted
  ctx.font = `600 30px ${BODY}`
  ctx.fillText(input.headline.label, PAD, y)
  ctx.fillStyle = tone === 'bad' ? C.redText : C.primary
  let size = 120
  const value = show(input.headline.value)
  do { ctx.font = `700 ${size}px ${DISPLAY}`; size -= 4 } while (ctx.measureText(value).width > W && size > 56)
  ctx.fillText(value, PAD, y + size + 24)
  y += size + 24 + 64

  // Sentence.
  if (input.sentence) {
    ctx.fillStyle = C.text
    ctx.font = `400 28px ${BODY}`
    const lines = wrap(ctx, show(input.sentence), W, 2)
    lines.forEach((l, i) => ctx.fillText(l, PAD, y + i * 40))
    y += lines.length * 40
  }

  // Supporting rows, pinned so six always clear the footer.
  const rows = input.rows.slice(0, MAX_RESULT_ROWS)
  const rowH = 66
  const top = Math.max(y + 24, 740)
  rows.forEach((r, i) => {
    const ry = top + i * rowH
    ctx.strokeStyle = C.border
    ctx.lineWidth = 2
    ctx.beginPath(); ctx.moveTo(PAD, ry); ctx.lineTo(CARD_WIDTH - PAD, ry); ctx.stroke()
    ctx.fillStyle = C.muted
    ctx.font = `500 27px ${BODY}`
    ctx.textAlign = 'left'
    ctx.fillText(r.label, PAD, ry + 44)
    ctx.fillStyle = C.primary
    ctx.font = `700 30px ${DISPLAY}`
    ctx.textAlign = 'right'
    ctx.fillText(show(r.value), CARD_WIDTH - PAD, ry + 44)
  })

  // Footer.
  ctx.textAlign = 'left'
  ctx.fillStyle = C.muted
  ctx.font = `400 24px ${BODY}`
  ctx.fillText('Educational calculations, not financial advice.', PAD, CARD_HEIGHT - 84)
  ctx.textAlign = 'right'
  ctx.fillStyle = C.accentText
  ctx.font = `600 26px ${MONO}`
  ctx.fillText('natdtm.vercel.app', CARD_WIDTH - PAD, CARD_HEIGHT - 84)
}

export async function renderResultPng(input: ResultCardInput): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try { await document.fonts.ready } catch { /* fallback fonts */ }
  }
  const canvas = document.createElement('canvas')
  drawResultCard(canvas, input)
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image'))), 'image/png')
  })
}

/** "net-worth" style file name stem. */
export function cardFileName(tool: string, now = new Date()): string {
  const slug = tool.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  return `natdtm-${slug}-${now.toISOString().slice(0, 10)}.png`
}
