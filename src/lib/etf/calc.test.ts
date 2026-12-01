// src/lib/etf/calc.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeTo100, generatePortfolio, encodePrefsToParams, decodePrefsFromParams,
  encodeComparePrefs, decodeComparePrefs, computeRebalance, ETFS,
  TER_SOURCES, RETURNS, RETURNS_SOURCES, ANNUAL_RETURNS, ANNUAL_RETURNS_SOURCES, BACKTEST_YEARS,
  BROKERS, BROKER_SOURCES, FEE_BENCHMARK_SOURCES, ROBO_FEE_PCT, UNIT_TRUST_FEE_PCT, computeFeeComparison,
  RETURNS_AS_OF, BROKER_DATA_AS_OF, FEE_BENCHMARK_AS_OF, dataStatus, freshnessNoteText, sourceRows, generateIllustrativePerformance,
  type DataSource,
} from './calc.ts'

function approx(a: any, b: any, eps = 0.5) {
  assert.ok(Math.abs(a - b) <= eps, `expected ${a} ≈ ${b}`)
}
function sumPct(allocations: any) {
  return allocations.reduce((s: any, a: any) => s + a.percentage, 0)
}

// ─── normalizeTo100 ────────────────────────────────────────────────────────

test('normalizeTo100 leaves an already-100% allocation unchanged', () => {
  const a = [{ etf: ETFS.VWRA, percentage: 60 }, { etf: ETFS.CSPX, percentage: 40 }]
  normalizeTo100(a)
  approx(sumPct(a), 100, 0.001)
})

test('normalizeTo100 absorbs a rounding remainder into the largest holding', () => {
  const a = [{ etf: ETFS.VWRA, percentage: 33.34 }, { etf: ETFS.CSPX, percentage: 33.33 }, { etf: ETFS.EIMI, percentage: 33.33 }]
  normalizeTo100(a)
  approx(sumPct(a), 100, 0.001)
})

// ─── generatePortfolio ───────────────────────────────────────────────────

test('generatePortfolio: 1 ETF is 100% VWRA', () => {
  const p = generatePortfolio({ simplicity: '1 ETF', risk: 'Balanced', tilts: [] })
  assert.equal(p.allocations.length, 1)
  assert.equal(p.allocations[0].etf.ticker, 'VWRA')
  approx(sumPct(p.allocations), 100)
})

test('generatePortfolio: 2-3 ETFs sums to 100 across risk profiles', () => {
  for (const risk of ['Conservative', 'Balanced', 'Growth']) {
    const p = generatePortfolio({ simplicity: '2-3 ETFs', risk, tilts: [] })
    approx(sumPct(p.allocations), 100)
  }
})

test('generatePortfolio: 2-3 ETFs splits satellite weight across multiple tilts', () => {
  const p = generatePortfolio({ simplicity: '2-3 ETFs', risk: 'Balanced', tilts: ['Japan', 'China / Hong Kong'] })
  const jp = p.allocations.find(a => a.etf.ticker === 'VJPW')
  const cn = p.allocations.find(a => a.etf.ticker === 'HMCH')
  assert.ok(jp && jp.percentage > 0, 'Japan tilt should be present')
  assert.ok(cn && cn.percentage > 0, 'China tilt should be present')
  approx(sumPct(p.allocations), 100)
})

test('generatePortfolio: Precision (4-5 ETFs) sums to 100 across risk profiles', () => {
  for (const risk of ['Conservative', 'Balanced', 'Growth']) {
    const p = generatePortfolio({ simplicity: '4-5 ETFs', risk, tilts: [] })
    approx(sumPct(p.allocations), 100)
  }
})

test('generatePortfolio: Precision honors a single tilt (regression check)', () => {
  const p = generatePortfolio({ simplicity: '4-5 ETFs', risk: 'Balanced', tilts: ['Japan'] })
  const jp = p.allocations.find(a => a.etf.ticker === 'VJPW')
  assert.ok(jp && jp.percentage > 0, 'Japan tilt should be present')
  approx(sumPct(p.allocations), 100)
})

test('generatePortfolio: Precision honors a Japan/China tilt under a Growth risk profile too (otW must not be zero)', () => {
  // Growth's otW used to be 0, so the `otW > 0` gate below never ran and
  // a Japan/China tilt selection was silently dropped entirely for
  // Growth users, even though the identical selection worked fine under
  // Balanced/Conservative.
  const p = generatePortfolio({ simplicity: '4-5 ETFs', risk: 'Growth', tilts: ['Japan'] })
  const jp = p.allocations.find(a => a.etf.ticker === 'VJPW')
  assert.ok(jp && jp.percentage > 0, 'Japan tilt must not be dropped under a Growth risk profile')
  approx(sumPct(p.allocations), 100)
})

test('generatePortfolio: Precision splits its tilt slice across MULTIPLE selected tilts (bug fix)', () => {
  // Previously an if/else-if chain gave the whole "other tilt" slice to
  // only the first matched tilt (priority order Japan > China > US > EM),
  // silently dropping the rest with no indication in the UI.
  const p = generatePortfolio({ simplicity: '4-5 ETFs', risk: 'Balanced', tilts: ['China / Hong Kong', 'Japan'] })
  const jp = p.allocations.find(a => a.etf.ticker === 'VJPW')
  const cn = p.allocations.find(a => a.etf.ticker === 'HMCH')
  assert.ok(jp && jp.percentage > 0, 'Japan must not be dropped when China is also selected')
  assert.ok(cn && cn.percentage > 0, 'China must not be dropped when Japan is also selected')
  approx(jp.percentage, cn.percentage, 0.01) // split evenly between the two
  approx(sumPct(p.allocations), 100)
})

test('generatePortfolio: Precision tops up existing XUS/EIMI slots for US/EM tilts rather than duplicating a line', () => {
  const base = generatePortfolio({ simplicity: '4-5 ETFs', risk: 'Balanced', tilts: [] })
  const baseUs = base.allocations.find(a => a.etf.ticker === 'XUS')!.percentage
  const tilted = generatePortfolio({ simplicity: '4-5 ETFs', risk: 'Balanced', tilts: ['United States'] })
  const xusEntries = tilted.allocations.filter(a => a.etf.ticker === 'XUS')
  assert.equal(xusEntries.length, 1, 'should top up the existing XUS line, not add a second one')
  assert.ok(xusEntries[0].percentage > baseUs)
  approx(sumPct(tilted.allocations), 100)
})

test('generatePortfolio: Precision with no tilts selected tops up the global core (VWRA)', () => {
  const p = generatePortfolio({ simplicity: '4-5 ETFs', risk: 'Balanced', tilts: [] })
  const vwra = p.allocations.find(a => a.etf.ticker === 'VWRA')
  assert.ok(vwra!.percentage > 40) // base gW=40 + otW=5 topped up
  approx(sumPct(p.allocations), 100)
})

// ─── New SGX-listed Ireland-domiciled ETFs (Oct 2026) ───────────────────────

test('ETFS: the four SGX-listed funds are present with exchange metadata', () => {
  for (const ticker of ['XUS', 'EUS', 'XND', 'XWR']) {
    assert.ok((ETFS as any)[ticker], `${ticker} should be in the ETF database`)
    assert.equal((ETFS as any)[ticker].exchange, 'SGX')
  }
  // Every pre-existing fund keeps its LSE listing, so UI code that reads
  // .exchange doesn't see `undefined` for the funds added before this field.
  for (const ticker of ['VWRA', 'CSPX', 'EIMI', 'VJPW', 'WSML', 'HMCH', 'VUSA', 'AGGU']) {
    assert.equal((ETFS as any)[ticker].exchange, 'LSE')
  }
})

test('generatePortfolio: the US building block is XUS (SGX, lower TER), not CSPX', () => {
  const twoThree = generatePortfolio({ simplicity: '2-3 ETFs', risk: 'Balanced', tilts: [] })
  assert.ok(twoThree.allocations.some(a => a.etf.ticker === 'XUS'))
  assert.ok(!twoThree.allocations.some(a => a.etf.ticker === 'CSPX'))

  const precision = generatePortfolio({ simplicity: '4-5 ETFs', risk: 'Balanced', tilts: ['United States'] })
  assert.ok(precision.allocations.some(a => a.etf.ticker === 'XUS'))
  assert.ok(!precision.allocations.some(a => a.etf.ticker === 'CSPX'))
})

// ─── URL encode/decode round-trip ──────────────────────────────────────────

test('encodePrefsToParams / decodePrefsFromParams round-trips a full prefs object', () => {
  const prefs = { risk: 'Growth', simplicity: '4-5 ETFs', tilts: ['Japan', 'United States'], monthlyInvestment: '1500' }
  const decoded = decodePrefsFromParams(encodePrefsToParams(prefs))
  assert.deepEqual(decoded, prefs)
})

test('encodePrefsToParams / decodePrefsFromParams round-trips zero tilts', () => {
  const prefs = { risk: 'Conservative', simplicity: '1 ETF', tilts: [], monthlyInvestment: '' }
  const decoded = decodePrefsFromParams(encodePrefsToParams(prefs))
  assert.deepEqual(decoded!.tilts, [])
  assert.equal(decoded!.risk, 'Conservative')
})

test('decodePrefsFromParams returns null for missing/garbage params', () => {
  assert.equal(decodePrefsFromParams(new URLSearchParams()), null)
  assert.equal(decodePrefsFromParams(new URLSearchParams('r=zz&s=2')), null)
})

test('encodeComparePrefs / decodeComparePrefs round-trips two independent prefs objects', () => {
  const a = { risk: 'Balanced', simplicity: '2-3 ETFs', tilts: ['Emerging Markets'], monthlyInvestment: '500' }
  const b = { risk: 'Growth', simplicity: '4-5 ETFs', tilts: [], monthlyInvestment: '2000' }
  const decoded = decodeComparePrefs(encodeComparePrefs(a, b))
  assert.deepEqual(decoded!.a, a)
  assert.deepEqual(decoded!.b, b)
})

// ─── computeRebalance ──────────────────────────────────────────────────────

test('computeRebalance buys only underweight funds, proportional to their gap', () => {
  const allocations = [{ etf: ETFS.VWRA, percentage: 70 }, { etf: ETFS.CSPX, percentage: 30 }]
  const currentValues = { VWRA: 5000, CSPX: 5000 } // both equal, but target is 70/30
  const { rows } = computeRebalance(allocations, currentValues, 1000)
  const vwraRow = rows.find(r => r.ticker === 'VWRA')
  const cspxRow = rows.find(r => r.ticker === 'CSPX')
  assert.ok(vwraRow!.buy > cspxRow!.buy, 'VWRA is more underweight and should get more of the contribution')
  approx(vwraRow!.buy + cspxRow!.buy, 1000, 0.01)
})

test('computeRebalance never suggests buying a negative amount', () => {
  const allocations = [{ etf: ETFS.VWRA, percentage: 50 }, { etf: ETFS.CSPX, percentage: 50 }]
  const currentValues = { VWRA: 9000, CSPX: 1000 } // VWRA already way overweight
  const { rows } = computeRebalance(allocations, currentValues, 500)
  rows.forEach(r => assert.ok(r.buy >= 0, `${r.ticker} buy amount should never be negative`))
})

test('computeRebalance with zero gap (already at target) splits by target weight', () => {
  const allocations = [{ etf: ETFS.VWRA, percentage: 60 }, { etf: ETFS.CSPX, percentage: 40 }]
  const currentValues = { VWRA: 6000, CSPX: 4000 } // exactly at target already
  const { rows } = computeRebalance(allocations, currentValues, 1000)
  const vwraRow = rows.find(r => r.ticker === 'VWRA')
  approx(vwraRow!.buy, 600, 1)
})

// ─── Data provenance ──────────────────────────────────────────────────────
// Frozen copy of the figures as they stood before the sourcing pass (mid-2025).
// A figure may change only together with a sources record that cites a page.
const FROZEN_TER: Record<string, number> = {
  VWRA: 0.22, CSPX: 0.07, EIMI: 0.18, VJPW: 0.15, WSML: 0.35, HMCH: 0.28, VUSA: 0.07, AGGU: 0.10,
  XUS: 0.03, EUS: 0.15, XND: 0.20, XWR: 0.12,
}
const FROZEN_RETURNS: Record<string, { y1: number; m6: number }> = {
  VWRA: { y1: 0.14, m6: 0.06 }, CSPX: { y1: 0.22, m6: 0.09 }, EIMI: { y1: 0.08, m6: 0.03 },
  VJPW: { y1: 0.10, m6: 0.04 }, WSML: { y1: 0.09, m6: 0.03 }, HMCH: { y1: -0.04, m6: -0.01 },
  VUSA: { y1: 0.22, m6: 0.09 }, AGGU: { y1: 0.03, m6: 0.015 }, XUS: { y1: 0.22, m6: 0.09 },
  EUS: { y1: 0.17, m6: 0.07 }, XND: { y1: 0.28, m6: 0.11 }, XWR: { y1: 0.12, m6: 0.05 },
}
const FROZEN_BROKERS: Record<string, { commissionPct: number; commissionMin: number; fxSpreadPct: number }> = {
  ibkr: { commissionPct: 0.05, commissionMin: 1, fxSpreadPct: 0.03 },
  moomoo: { commissionPct: 0.03, commissionMin: 0, fxSpreadPct: 0.05 },
  tiger: { commissionPct: 0.08, commissionMin: 2.88, fxSpreadPct: 0.05 },
  saxo: { commissionPct: 0.08, commissionMin: 5, fxSpreadPct: 0.05 },
}

// A record is either a real citation (https source, ISO as-of not in the future,
// not stale) or stale; a stale record's figure must be the unchanged old one.
function assertRecord(name: string, r: DataSource | undefined, unchanged: () => void) {
  assert.ok(r, `${name} has no sources record`)
  if (r.stale) {
    assert.equal(r.source, null, `${name}: a stale record cites no source`)
    unchanged()
    return
  }
  assert.match(r.source ?? '', /^https:\/\//, `${name}: source must be an https URL`)
  assert.match(r.asOf ?? '', /^\d{4}-\d{2}-\d{2}$/, `${name}: asOf must be an ISO date`)
  assert.ok((r.asOf as string) <= new Date().toISOString().slice(0, 10), `${name}: asOf is in the future`)
}

test('every TER has a sources record; a stale one keeps its pre-sourcing value', () => {
  assert.deepEqual(Object.keys(TER_SOURCES).sort(), Object.keys(ETFS).sort())
  for (const t of Object.keys(ETFS)) assertRecord(`${t} TER`, TER_SOURCES[t], () => assert.equal((ETFS as any)[t].ter, FROZEN_TER[t], `${t} TER changed without a source`))
})

test('every RETURNS entry has a sources record; a stale one keeps y1 and m6', () => {
  assert.deepEqual(Object.keys(RETURNS_SOURCES).sort(), Object.keys(RETURNS).sort())
  for (const t of Object.keys(RETURNS)) {
    assertRecord(`${t} returns`, RETURNS_SOURCES[t], () => {
      assert.equal(RETURNS[t].y1, FROZEN_RETURNS[t].y1, `${t} y1 changed without a source`)
      assert.equal(RETURNS[t].m6, FROZEN_RETURNS[t].m6, `${t} m6 changed without a source`)
    })
    assert.ok(!('w1' in RETURNS[t]), `${t}: the 1-week figure is dropped`)
  }
})

test('every annual-return series has a sources record; the series stays 2015 to 2024 until 2025 is sourced', () => {
  assert.deepEqual(Object.keys(ANNUAL_RETURNS_SOURCES).sort(), Object.keys(ANNUAL_RETURNS).sort())
  const all2025Sourced = Object.values(ANNUAL_RETURNS_SOURCES).every((r) => !r.stale)
  if (!all2025Sourced) assert.deepEqual(BACKTEST_YEARS, [2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024])
  for (const [t, series] of Object.entries(ANNUAL_RETURNS)) assert.equal(series.length, BACKTEST_YEARS.length, `${t} series length matches BACKTEST_YEARS`)
})

test('every broker has a sources record; a stale one keeps its pre-sourcing fees', () => {
  assert.deepEqual(Object.keys(BROKER_SOURCES).sort(), BROKERS.map((b) => b.id).sort())
  for (const b of BROKERS) {
    assertRecord(`${b.id} broker fees`, BROKER_SOURCES[b.id], () => {
      const f = FROZEN_BROKERS[b.id]
      assert.deepEqual({ commissionPct: b.commissionPct, commissionMin: b.commissionMin, fxSpreadPct: b.fxSpreadPct }, f, `${b.id} fees changed without a source`)
    })
  }
})

test('fee levels: robo is sourced or unchanged; unit trust is a labelled assumption, not data', () => {
  assertRecord('robo fee', FEE_BENCHMARK_SOURCES.robo, () => assert.equal(ROBO_FEE_PCT, 0.75))
  const ut = FEE_BENCHMARK_SOURCES.unittrust
  assert.equal(ut.assumption, true)
  assert.equal(ut.source, null)
  assert.equal(ut.stale, false)
  assert.equal(UNIT_TRUST_FEE_PCT, 1.75)
  const levels = computeFeeComparison(0.2, 500, 20)!
  assert.equal(levels.find((l) => l.key === 'unittrust')!.assumption, true)
  assert.equal(levels.find((l) => l.key === 'robo')!.assumption, undefined)
})

test('the group *_AS_OF constants equal the oldest non-stale asOf in their group', () => {
  const oldest = (m: Record<string, DataSource>, legacy: string) =>
    Object.values(m).filter((r) => !r.stale && !r.assumption && r.asOf).map((r) => r.asOf as string).sort()[0] ?? legacy
  assert.equal(RETURNS_AS_OF, oldest(RETURNS_SOURCES, 'mid-2025'))
  assert.equal(BROKER_DATA_AS_OF, oldest(BROKER_SOURCES, 'mid-2025'))
  assert.equal(FEE_BENCHMARK_AS_OF, oldest(FEE_BENCHMARK_SOURCES, 'mid-2025'))
})

test('dataStatus reports stale figures, and source rows cover every figure on the page', () => {
  const s = dataStatus(['VWRA', 'XUS'])
  assert.equal(s.stale, s.staleCount > 0)
  // VWRA + XUS: 2 x (TER, returns, annual) + 4 brokers + robo, all stale in this pass.
  assert.equal(s.staleCount, 11)
  assert.equal(s.oldestAsOf, null)
  const rows = sourceRows(['VWRA'])
  assert.ok(rows.some((r) => r.label === 'VWRA expense ratio'))
  assert.ok(rows.some((r) => r.label === 'Unit-trust fee level'))
  assert.equal(rows.filter((r) => /commission and FX/.test(r.label)).length, BROKERS.length)
})

test('the 1W chart is derived from the 6-month return (no 1-week figure is stored)', () => {
  const alloc = [{ etf: ETFS.VWRA, percentage: 100 }]
  const pts = generateIllustrativePerformance(alloc, '1w')
  const weekly = Math.pow(1 + RETURNS.VWRA.m6, 1 / 26) - 1
  // The chart is scaled so its last point hits the target end value.
  const end = pts[pts.length - 1].value
  assert.equal(end, Math.round(10000 * (1 + weekly)))
})

test('freshness note: all stale, some stale, none stale', () => {
  const now = new Date('2026-12-01T00:00:00Z')
  const t = ['VWRA']
  // 1 Jul 2025 to 1 Dec 2026 is 17 whole months.
  assert.equal(freshnessNoteText(t, now), '\u26A0 These figures are from mid-2025 (about 17 months old) and have not been refreshed.')
  const saved = { ...TER_SOURCES.VWRA }
  try {
    TER_SOURCES.VWRA = { source: 'https://example.com/f', asOf: '2026-11-20', stale: false }
    assert.equal(freshnessNoteText(t, now), '\u26A0 7 of 8 figures could not be refreshed and are from mid-2025 (about 17 months old); the rest are as of 20 Nov 2026.')
    for (const rec of [RETURNS_SOURCES.VWRA, ANNUAL_RETURNS_SOURCES.VWRA, ...Object.values(BROKER_SOURCES), FEE_BENCHMARK_SOURCES.robo]) Object.assign(rec, { source: 'https://example.com/f', asOf: '2026-11-20', stale: false })
    assert.equal(freshnessNoteText(t, now), 'Fund data as of 20 Nov 2026.')
  } finally {
    // restore every record to its stale state for the tests that follow
    TER_SOURCES.VWRA = saved
    for (const rec of [RETURNS_SOURCES.VWRA, ANNUAL_RETURNS_SOURCES.VWRA, ...Object.values(BROKER_SOURCES), FEE_BENCHMARK_SOURCES.robo]) Object.assign(rec, { source: null, asOf: null, stale: true })
  }
})
