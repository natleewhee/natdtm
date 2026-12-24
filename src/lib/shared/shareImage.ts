// src/lib/shared/shareImage.ts
// A shareable picture of the money summary, drawn on a canvas in the browser
// (no upload, no image library). Always the light "cream" look so it reads the
// same wherever it is posted. Amounts can be left out: `hideAmounts` swaps
// every figure for a mask, keeping the labels, so the picture can be shared
// without saying how much.

import { formatTile, type Tile } from '../ledger/summary.ts'
import { LIGHT } from './theme.ts'
import { maskFigures } from './privacy.ts'

export const CARD_WIDTH = 1080
export const CARD_HEIGHT = 1350

export type CardInput = {
  tiles: Tile[]
  nextStep?: { title: string, fact: string } | null
  /** Shown top right, e.g. "20 December 2026". */
  dateLabel: string
  hideAmounts?: boolean
  /** Optional line under the net worth, e.g. "42% of your S$1,000,000 goal". */
  goalLine?: string | null
}

export const DISPLAY = "'Space Grotesk', 'Inter', -apple-system, 'Segoe UI', sans-serif"
export const BODY = "'Inter', -apple-system, 'Segoe UI', sans-serif"
export const MONO = "'JetBrains Mono', ui-monospace, 'SF Mono', Consolas, monospace"

/** The tile ids shown under the net worth, in order, when they have a value. */
export const CARD_TILE_ORDER = ['capacity', 'tdsr', 'retire', 'tax', 'insure']

/** The tiles the card shows: net worth first, then up to four others that have a value. */
export function pickCardTiles(tiles: Tile[]): { hero: Tile | null, rest: Tile[] } {
  const filled = tiles.filter((t) => formatTile(t) != null)
  const hero = filled.find((t) => t.id === 'netWorth') ?? null
  const rest = CARD_TILE_ORDER.map((id) => filled.find((t) => t.id === id)).filter((t): t is Tile => !!t).slice(0, 4)
  return { hero, rest }
}

/** Greedy word wrap into at most `maxLines` lines (the last gets an ellipsis if cut). */
export function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean)
  const lines: string[] = []
  let line = ''
  for (let i = 0; i < words.length; i++) {
    const next = line ? `${line} ${words[i]}` : words[i]
    if (ctx.measureText(next).width <= maxWidth || !line) { line = next; continue }
    lines.push(line)
    line = words[i]
    if (lines.length === maxLines) break
  }
  if (lines.length < maxLines && line) lines.push(line)
  const used = lines.join(' ').split(/\s+/).length
  if (used < words.length && lines.length) {
    let last = lines[lines.length - 1]
    while (last && ctx.measureText(`${last}…`).width > maxWidth) last = last.slice(0, -1).trimEnd()
    lines[lines.length - 1] = `${last}…`
  }
  return lines
}

export function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** Draw the card into `canvas` (sized here). */
export function drawSummaryCard(canvas: HTMLCanvasElement, input: CardInput) {
  canvas.width = CARD_WIDTH
  canvas.height = CARD_HEIGHT
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas is not available')
  const C = LIGHT
  const show = (s: string | null | undefined) => (input.hideAmounts ? (maskFigures(s ?? '') as string) : (s ?? ''))
  const { hero, rest } = pickCardTiles(input.tiles)
  const PAD = 72

  ctx.fillStyle = C.bg
  ctx.fillRect(0, 0, CARD_WIDTH, CARD_HEIGHT)
  ctx.textBaseline = 'alphabetic'

  // Brand row.
  ctx.fillStyle = C.primary
  ctx.font = `700 34px ${DISPLAY}`
  ctx.textAlign = 'left'
  ctx.fillText('nat does the math', PAD, 112)
  ctx.fillStyle = C.muted
  ctx.font = `400 26px ${MONO}`
  ctx.textAlign = 'right'
  ctx.fillText(input.dateLabel, CARD_WIDTH - PAD, 112)

  // Net worth.
  ctx.textAlign = 'left'
  ctx.fillStyle = C.muted
  ctx.font = `600 32px ${BODY}`
  ctx.fillText(hero ? hero.label : 'My money picture', PAD, 232)
  if (hero) {
    ctx.fillStyle = C.primary
    let size = 140
    const value = show(formatTile(hero))
    do { ctx.font = `700 ${size}px ${DISPLAY}`; size -= 4 } while (ctx.measureText(value).width > CARD_WIDTH - PAD * 2 && size > 60)
    ctx.fillText(value, PAD, 232 + 40 + size + 4)
    ctx.fillStyle = C.muted
    ctx.font = `400 28px ${BODY}`
    ctx.fillText(show(hero.sub), PAD, 232 + 40 + 140 + 56)
    if (input.goalLine) {
      ctx.fillStyle = C.accentText
      ctx.font = `600 28px ${BODY}`
      ctx.fillText(show(input.goalLine), PAD, 232 + 40 + 140 + 56 + 44)
    }
  }

  // Tiles, two across.
  const gridTop = 560
  const gap = 28
  const tileW = (CARD_WIDTH - PAD * 2 - gap) / 2
  const tileH = 190
  rest.forEach((t, i) => {
    const x = PAD + (i % 2) * (tileW + gap)
    const y = gridTop + Math.floor(i / 2) * (tileH + gap)
    ctx.fillStyle = C.surface
    roundRect(ctx, x, y, tileW, tileH, 24)
    ctx.fill()
    ctx.strokeStyle = C.border
    ctx.lineWidth = 2
    ctx.stroke()
    ctx.fillStyle = C.muted
    ctx.font = `600 24px ${BODY}`
    ctx.fillText(t.label, x + 32, y + 56)
    ctx.fillStyle = t.tone === 'warn' ? C.red : C.primary
    ctx.font = `700 52px ${DISPLAY}`
    const v = show(formatTile(t))
    let size = 52
    while (ctx.measureText(v).width > tileW - 64 && size > 28) { size -= 2; ctx.font = `700 ${size}px ${DISPLAY}` }
    ctx.fillText(v, x + 32, y + 126)
  })

  // Next step.
  const stepTop = gridTop + 2 * (tileH + gap) + 8
  if (input.nextStep) {
    const h = CARD_HEIGHT - stepTop - 150
    ctx.fillStyle = C.accentBg
    roundRect(ctx, PAD, stepTop, CARD_WIDTH - PAD * 2, h, 28)
    ctx.fill()
    ctx.fillStyle = C.accentText
    ctx.font = `600 22px ${MONO}`
    ctx.fillText('NEXT STEP', PAD + 36, stepTop + 56)
    ctx.fillStyle = C.primary
    ctx.font = `700 36px ${DISPLAY}`
    const title = wrap(ctx, show(input.nextStep.title), CARD_WIDTH - PAD * 2 - 72, 2)
    title.forEach((l, i) => ctx.fillText(l, PAD + 36, stepTop + 108 + i * 46))
    ctx.fillStyle = C.text
    ctx.font = `400 26px ${BODY}`
    const room = Math.max(1, Math.floor((h - 108 - title.length * 46 - 20) / 36))
    wrap(ctx, show(input.nextStep.fact), CARD_WIDTH - PAD * 2 - 72, Math.min(room, 4))
      .forEach((l, i) => ctx.fillText(l, PAD + 36, stepTop + 108 + title.length * 46 + 8 + i * 36))
  }

  // Footer.
  ctx.fillStyle = C.muted
  ctx.font = `400 24px ${BODY}`
  ctx.textAlign = 'left'
  ctx.fillText('Educational calculations, not financial advice.', PAD, CARD_HEIGHT - 84)
  ctx.textAlign = 'right'
  ctx.fillStyle = C.accentText
  ctx.font = `600 26px ${MONO}`
  ctx.fillText('natdtm.vercel.app', CARD_WIDTH - PAD, CARD_HEIGHT - 84)
}

/** Render the card and return it as a PNG. */
export async function renderSummaryPng(input: CardInput): Promise<Blob> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    try { await document.fonts.ready } catch { /* draw with fallback fonts */ }
  }
  const canvas = document.createElement('canvas')
  drawSummaryCard(canvas, input)
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not make the image'))), 'image/png')
  })
}
