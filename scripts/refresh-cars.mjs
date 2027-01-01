#!/usr/bin/env node
// scripts/refresh-cars.mjs
//
// Offline counterpart to src/app/api/cars/route.js: fetches the current LTA
// Car Cost Update PDF, parses it with the same shared helpers, and merges
// matched prices/OMV/VES into public/data/cars.json on disk.
//
// Intended to run on a schedule via .github/workflows/refresh-data.yml,
// which opens a PR with the resulting diff for human review rather than
// committing directly — a bad parse should be visible and revertable, not
// silently deployed.
//
// Also upserts the same updated rows into Supabase's `cars` table (see
// supabase/migrations/0001_reference_data.sql) when SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are set — a dual write, not a cutover. The
// JSON file stays the source of truth and the PR-review safety net;
// Supabase is a read-optimized mirror that src/app/drive/api/car-catalog
// serves from when configured, falling back to this same JSON file when
// it isn't. Skipped (not failed) when Supabase env vars are absent, same
// as scripts/refresh-coe-history.mjs's own COE-history write.
//
// Usage: node scripts/refresh-cars.mjs [--dry-run]

import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
import {
  getPdfNumbers, extractPdfText, parseLTARows, buildPriceMaps, matchToId, isLowCoverage, MIN_COVERAGE,
} from '../src/lib/drive/lta-parse.ts'
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs'
import { omvToLtv } from '../src/lib/drive/calc.ts'
import { carToDbRow } from '../src/lib/drive/carCatalog.ts'
import { getSupabaseWriteClient } from '../src/lib/shared/supabase.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const CARS_JSON_PATH = path.join(__dirname, '..', 'public', 'data', 'cars.json')
// LTA publishes the Car Cost Update as statistics table "M032" and
// overwrites that one file each month — the number is a table ID, not a
// month counter. The live copy is on www.lta.gov.sg; the older OneMotoring
// path still serves a stale copy (Nov 2025 COE), which is what this script
// kept reading — and failing to parse — every week from late July to
// November 2026. Tried in order; the OneMotoring month-guess candidates
// stay as a last resort in case LTA moves the file back.
const LTA_STATS_URL = 'https://www.lta.gov.sg/content/dam/ltagov/who_we_are/statistics_and_publications/statistics/pdf/M032-Car_Cost_Update.pdf'
const ONEMOTORING_BASE = 'https://onemotoring.lta.gov.sg/content/dam/onemotoring/Buying/Car_Cost_Update'
const DRY_RUN = process.argv.includes('--dry-run')
// --rows FILE: skip the download and use rows saved by a --dry-run
// (its DRYRUN_ROWS line), e.g. where LTA's site isn't reachable.
const ROWS_FILE = process.argv.includes('--rows') ? process.argv[process.argv.indexOf('--rows') + 1] : null
// --save-pdf DIR: keep each downloaded PDF (for debugging the parser).
const SAVE_DIR = process.argv.includes('--save-pdf') ? process.argv[process.argv.indexOf('--save-pdf') + 1] : null

function candidateSources() {
  return [
    { label: 'lta.gov.sg M032', url: LTA_STATS_URL },
    ...getPdfNumbers().map((n) => ({ label: `OneMotoring ${n}`, url: `${ONEMOTORING_BASE}/${n}-Car_Cost_Update.pdf` })),
  ]
}

// "Cost (S$) For Cars Registered in Jul 2026" — the month the PDF covers.
// Logged and stored in _meta so a stale source is visible, not silent.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
/** "Nov 2026" or "November 2026" → "2026-11", else null. */
function yearMonth(label) {
  const m = typeof label === 'string' ? label.match(/^([A-Za-z]{3,9})\s+(20\d\d)$/) : null
  const i = m ? MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) : -1
  return i >= 0 ? `${m[2]}-${String(i + 1).padStart(2, '0')}` : null
}

function registrationMonth(text) {
  const m = text.match(/Cars Registered in\s+([A-Z][a-z]{2,8})\s+(20\d\d)/)
  return m ? `${m[1]} ${m[2]}` : null
}

// pdf.js reads what the hand-rolled extractor can't: LTA's current file is
// PDF 1.7 with object streams and font-encoded text, which extractPdfText
// turns into 0 rows. Text items are regrouped into lines by y position and
// sorted left to right, giving the "row number, name, numbers…" lines that
// parseLTARows expects. The hand-rolled extractor stays as a fallback.
async function pdfjsText(bytes) {
  const doc = await getDocument({ data: new Uint8Array(bytes), disableFontFace: true, verbosity: 0 }).promise
  const lines = []
  for (let p = 1; p <= doc.numPages; p++) {
    const { items } = await (await doc.getPage(p)).getTextContent()
    const rows = new Map()
    for (const it of items) {
      if (!it.str || !it.str.trim()) continue
      const y = Math.round(it.transform[5])
      if (!rows.has(y)) rows.set(y, [])
      rows.get(y).push({ x: it.transform[4], s: it.str.trim() })
    }
    for (const y of [...rows.keys()].sort((a, b) => b - a)) {
      lines.push(rows.get(y).sort((a, b) => a.x - b.x).map((r) => r.s).join(' '))
    }
  }
  // LTA prints thousands separators ("36,233"); parseLTARows reads bare
  // digits, so strip the commas inside numbers.
  return lines.join('\n').replace(/(\d),(?=\d{3}\b)/g, '$1')
}

async function fetchAndParse(url, label = 'source') {
  const res = await fetch(url, {
    headers: { Accept: 'application/pdf,*/*' },
    signal: AbortSignal.timeout(30000),
  })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  const buf = await res.arrayBuffer()
  if (DRY_RUN) {
    const raw = Buffer.from(buf).toString('latin1')
    const count = (re) => (raw.match(re) || []).length
    console.log(`--dry-run: ${label}: ${buf.byteLength} bytes, header ${raw.slice(0, 8)}, FlateDecode ${count(/FlateDecode/g)}, ObjStm ${count(/\/ObjStm/g)}, ToUnicode ${count(/\/ToUnicode/g)}, Type0 ${count(/\/Type0/g)}, Identity-H ${count(/Identity-H/g)}`)
  }
  if (SAVE_DIR) await writeFile(path.join(SAVE_DIR, `${label.replace(/\W+/g, '_')}.pdf`), Buffer.from(buf))
  let text = ''
  try {
    text = await pdfjsText(Buffer.from(buf))
  } catch (err) {
    console.log(`${label}: pdf.js failed (${err.message}); using the built-in extractor`)
  }
  if (DRY_RUN) console.log(`--dry-run: ${label}: pdf.js gave ${text.length} chars, ${parseLTARows(text).length} rows. First lines:\n${text.split('\n').slice(20, 26).join('\n')}`)
  if (parseLTARows(text).length < 5) text = extractPdfText(buf)
  if (text.length < 500) throw new Error(`PDF text extraction too short (${text.length} chars)`)
  return text
}

async function main() {
  // Take the first source that both downloads AND parses into enough
  // rows — a reachable-but-unparseable stale copy must not stop the
  // search the way it did before (it returned 0 rows and aborted).
  let rows = []
  let pdfUsed = ''
  let regMonth = null
  const errors = []
  if (ROWS_FILE) {
    const saved = JSON.parse(await readFile(ROWS_FILE, 'utf-8'))
    rows = saved.rows
    pdfUsed = saved.source
    regMonth = saved.regMonth
  }
  for (const src of ROWS_FILE ? [] : candidateSources()) {
    try {
      const text = await fetchAndParse(src.url, src.label)
      const parsed = parseLTARows(text)
      const month = registrationMonth(text)
      console.log(`${src.label}: ${text.length} chars, ${parsed.length} rows, covers ${month ?? 'unknown month'}`)
      if (parsed.length < 5) {
        errors.push(`${src.label}: parsed only ${parsed.length} rows`)
        continue
      }
      rows = parsed
      pdfUsed = src.label
      regMonth = month
      break
    } catch (err) {
      errors.push(`${src.label}: ${err.message}`)
    }
  }

  if (rows.length === 0) {
    console.error('No LTA Car Cost Update source gave usable rows — parser likely needs an update. Aborting without writing.\n' + errors.join('\n'))
    process.exit(1)
  }

  // Shared with the live /drive/api/cars route rather than hand-rolled here:
  // buildPriceMaps DELETES a car's omv/ves entry whenever a cheaper trim
  // becomes the matched row for that car and that trim has no OMV/VES of
  // its own — a hand-rolled version that skips the delete leaves the
  // PREVIOUS (more expensive) trim's OMV attached to the new cheapest
  // price, which is how cars.json ended up with loanCap/coe fields that
  // disagreed with their own omv (see omvToLtv's comment in calc.ts).
  const { priceMap, omvMap, vesMap } = buildPriceMaps(rows)

  const matchedCars = Object.keys(priceMap).length
  console.log(`Parsed ${pdfUsed}: ${rows.length} rows, matched ${matchedCars} cars (${((matchedCars / rows.length) * 100).toFixed(0)}% coverage).`)

  if (isLowCoverage(matchedCars)) {
    console.error(`Matched only ${matchedCars} cars — below the ${MIN_COVERAGE}-car sanity threshold. This usually means MATCH_TERMS in src/lib/drive/lta-parse.ts needs updating for new model names. Aborting without writing cars.json.`)
    process.exit(1)
  }

  if (DRY_RUN) {
    console.log('--dry-run: sample matches (id: price / omv / ves):')
    for (const id of Object.keys(priceMap).slice(0, 25)) console.log(`  ${id}: ${priceMap[id]} / ${omvMap[id] ?? '-'} / ${vesMap[id] ?? '-'}`)
    console.log(`--dry-run: every parsed row (id <- name = price / omv):\n  ${rows.map((r) => `${matchToId(r.name) ?? '-'} <- ${r.name} = ${r.sellingPrice} / ${r.omv}`).join('\n  ')}`)
    const unmatched = rows.filter((r) => !matchToId(r.name)).map((r) => `${r.name} = ${r.sellingPrice}`)
    console.log(`--dry-run: ${unmatched.length} unmatched LTA rows:\n  ${unmatched.join('\n  ')}`)
    console.log(`DRYRUN_ROWS ${JSON.stringify({ source: pdfUsed, regMonth, rows })}`)
    console.log('--dry-run: not writing cars.json or Supabase.')
    return
  }

  const raw = await readFile(CARS_JSON_PATH, 'utf-8')
  const data = JSON.parse(raw)

  let updatedCount = 0
  for (const car of data.cars) {
    let changed = false
    if (priceMap[car.id] && priceMap[car.id] !== car.price) {
      car.price = priceMap[car.id]
      changed = true
    }
    // The registration month this price is for, so the app can move it to
    // today's VES and EEAI (incentiveRepricing in src/lib/drive/calc.ts).
    const pricedFor = priceMap[car.id] ? yearMonth(regMonth) : null
    if (pricedFor && car.pricedFor !== pricedFor) {
      car.pricedFor = pricedFor
      changed = true
    }
    if (omvMap[car.id] && omvMap[car.id] !== car.omv) {
      car.omv = omvMap[car.id]
      changed = true
    }
    if (vesMap[car.id] !== undefined && vesMap[car.id] !== car.ves) {
      car.ves = vesMap[car.id]
      changed = true
    }
    // loanCap/coe are DERIVED from omv, not independently editable — an
    // omv update that crosses the S$20,000 Cat A/B threshold without this
    // is exactly how cars.json ended up with a loanCap that disagreed
    // with the car's own omv (some cars over-lent by 10 percentage
    // points as a result). Recomputed on every run, not just when omv
    // changed, so a car whose fields already drifted apart self-heals
    // the next time this script runs rather than staying wrong forever.
    const ltv = omvToLtv(car.omv)
    if (car.loanCap !== ltv.loanCap || car.coe !== ltv.coe) {
      car.loanCap = ltv.loanCap
      car.coe = ltv.coe
      changed = true
    }
    if (changed) updatedCount++
  }

  data._meta = {
    ...data._meta,
    updated: new Date().toISOString().slice(0, 10),
    count: data.cars.length,
    note: `${data._meta?.note?.split(' Prices updated from')[0] ?? ''} Prices updated from LTA ${pdfUsed}${regMonth ? ` (cars registered in ${regMonth})` : ''} where available.`.trim(),
  }

  await writeFile(CARS_JSON_PATH, JSON.stringify(data, null, 2) + '\n', 'utf-8')
  console.log(`Updated ${updatedCount} of ${data.cars.length} cars in ${CARS_JSON_PATH}.`)

  const supabase = getSupabaseWriteClient()
  if (!supabase) {
    console.log('SUPABASE_URL/SUPABASE_SERVICE_ROLE_KEY not set — skipping the Supabase mirror write.')
    return
  }
  const { error } = await supabase.from('cars').upsert(data.cars.map(carToDbRow), { onConflict: 'id' })
  if (error) {
    // Non-fatal: the JSON file above is already written and is the real
    // source of truth. A failed mirror write means car-catalog/route.ts
    // falls back to that JSON (or a stale Supabase row) until the next run.
    console.error(`Supabase upsert failed (JSON file was still written successfully): ${error.message}`)
    return
  }
  console.log(`Upserted ${data.cars.length} cars into Supabase.`)
}

main().catch(err => {
  console.error(err)
  process.exit(1)
})
