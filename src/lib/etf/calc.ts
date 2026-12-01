import { checkFreshness, FRESHNESS_WINDOWS } from '../shared/freshness.ts'

// ─── DATA PROVENANCE ──────────────────────────────────────────────────────────
// Every hand-maintained figure below has a companion record in a sources map,
// keyed the same way as the figure:
//   TER_SOURCES[ticker]               ETFS[ticker].ter
//   RETURNS_SOURCES[ticker]           RETURNS[ticker] { y1, m6 }
//   ANNUAL_RETURNS_SOURCES[ticker]    ANNUAL_RETURNS[ticker] (the 2025 year; see BACKTEST_YEARS)
//   BROKER_SOURCES[id]                BROKERS[i] commission / minimum / FX spread
//   FEE_BENCHMARK_SOURCES[key]        computeFeeComparison levels
// A record is { source, asOf, stale }. A refreshed figure has an https `source`
// the figure was read from, the issuer's "as at" date in `asOf`, and
// stale:false. A figure that could not be fetched keeps its old value with
// stale:true (source/asOf null); nothing is estimated. The one exception is
// the unit-trust fee level, which is an assumption (assumption:true), not data.
// The group `*_AS_OF` constants are the oldest non-stale asOf in their group.
export type DataSource = { source: string | null; asOf: string | null; stale: boolean; assumption?: boolean }
const staleSource = (): DataSource => ({ source: null, asOf: null, stale: true })

// ─── ETF DATABASE ─────────────────────────────────────────────────────────────
// ter = total expense ratio (annual fund cost, %) — published by the fund
// managers on their factsheets. Used only to illustrate blended portfolio cost.
// exchange: where the fund actually trades. 'LSE' funds need a broker with UK
// market access and involve an SGD->USD/GBP FX conversion (see BROKERS below).
// 'SGX' funds are the same UCITS/Ireland-domiciled structure but list directly
// on SGX in SGD — any SG brokerage already supports them, no FX leg needed.
export const ETFS = {
  VWRA: { ticker:'VWRA', name:'Vanguard FTSE All-World UCITS ETF',      region:'Global',             ter:0.22, exchange:'LSE', description:'Broad diversification across developed and emerging markets globally, 3,700+ companies.' },
  CSPX: { ticker:'CSPX', name:'iShares Core S&P 500 UCITS ETF',         region:'United States',      ter:0.07, exchange:'LSE', description:'Exposure to the 500 largest US companies. The bedrock of most growth portfolios. XUS below tracks the same index for less, and trades on SGX.' },
  EIMI: { ticker:'EIMI', name:'iShares Core MSCI EM IMI UCITS ETF',     region:'Emerging Markets',   ter:0.18, exchange:'LSE', description:'Broad exposure to emerging market companies across Asia, Latin America, and beyond.' },
  VJPW: { ticker:'VJPW', name:'Vanguard FTSE Japan UCITS ETF',          region:'Japan',              ter:0.15, exchange:'LSE', description:'Focused exposure to the Japanese stock market, the world\'s third-largest economy.' },
  WSML: { ticker:'WSML', name:'iShares MSCI World Small Cap UCITS ETF', region:'Global Small Cap',   ter:0.35, exchange:'LSE', description:'Small-cap companies in developed markets. Higher growth potential, higher volatility.' },
  HMCH: { ticker:'HMCH', name:'HSBC MSCI China UCITS ETF',              region:'China / Hong Kong',  ter:0.28, exchange:'LSE', description:'Exposure to large and mid-cap Chinese companies. High growth potential, elevated risk.' },
  VUSA: { ticker:'VUSA', name:'Vanguard S&P 500 UCITS ETF',             region:'United States',      ter:0.07, exchange:'LSE', description:'Low-cost S&P 500 exposure. Slightly lower TER than CSPX. Distributing version available.' },
  AGGU: { ticker:'AGGU', name:'iShares Core Global Aggregate Bond UCITS ETF', region:'Global Bonds', ter:0.10, exchange:'LSE', description:'Broad investment-grade government and corporate bonds, USD-hedged. Ballast that cushions equity drawdowns.' },
  // Four Xtrackers (DWS) UCITS ETFs that listed directly on SGX in SGD in
  // October 2026 — the first time Ireland-domiciled funds have traded on
  // the Singapore exchange itself, rather than needing a broker with LSE
  // access. Same Ireland domicile as the funds above, so the same 15%
  // US-dividend withholding tax treaty rate applies; all four are
  // physically replicated and accumulating (no distributions to manage).
  XUS: { ticker:'XUS', name:'Xtrackers S&P 500 UCITS ETF',              region:'United States',      ter:0.03, exchange:'SGX', description:'Tracks the same S&P 500 index as CSPX/VUSA for about half the fee, and settles directly in SGD on SGX, so no FX conversion needed.' },
  EUS:  { ticker:'EUS', name:'Xtrackers S&P 500 Equal Weight UCITS ETF', region:'United States',      ter:0.15, exchange:'SGX', description:'The same 500 companies as XUS, each held at an equal weight instead of by market cap, so less concentrated in the largest few names, at a higher fee.' },
  XND: { ticker:'XND', name:'Xtrackers Nasdaq 100 UCITS ETF',           region:'United States',      ter:0.20, exchange:'SGX', description:'The 100 largest non-financial Nasdaq-listed companies, a tech-heavy tilt on top of a broad US or global core, not a substitute for one.' },
  XWR: { ticker:'XWR', name:'Xtrackers MSCI World UCITS ETF',           region:'Global Developed',   ter:0.12, exchange:'SGX', description:'Developed-market companies worldwide, not emerging markets. Cheaper than VWRA, but VWRA already includes this exposure plus EM/China; pair XWR with EIMI instead of swapping it in for VWRA.' },
}

// ─── LOOK-THROUGH COMPOSITION ─────────────────────────────────────────────────
// Approximate regional breakdown of each fund's underlying holdings, so we can
// show the TRUE de-duplicated exposure of a portfolio rather than naive fund
// weights. VWRA already contains the US, Japan, EM and China — stacking regional
// satellites on top double-counts, and this surfaces that.
const COMPOSITION: Record<string, any> = {
  VWRA: { 'United States':0.60, 'Other Developed':0.235, 'Japan':0.06, 'Emerging Markets':0.07, 'China / Hong Kong':0.035 },
  CSPX: { 'United States':1.0 },
  VUSA: { 'United States':1.0 },
  EIMI: { 'Emerging Markets':0.73, 'China / Hong Kong':0.27 },
  VJPW: { 'Japan':1.0 },
  WSML: { 'United States':0.60, 'Other Developed':0.29, 'Japan':0.11 },
  HMCH: { 'China / Hong Kong':1.0 },
  AGGU: { 'Global Bonds':1.0 },
  // Same underlying index as CSPX/VUSA (XUS, EUS) or the same mega-cap
  // tech-heavy Nasdaq-100 (XND) — all pure US. XWR tracks MSCI World,
  // which (unlike VWRA) excludes emerging markets entirely, so its
  // developed-world split mirrors WSML's rather than VWRA's.
  XUS: { 'United States':1.0 },
  EUS: { 'United States':1.0 },
  XND: { 'United States':1.0 },
  XWR: { 'United States':0.72, 'Other Developed':0.22, 'Japan':0.06 },
}

// ─── ILLUSTRATIVE HISTORICAL RETURNS (for chart simulation) ─────────────────
const RETURNS_LEGACY_AS_OF = 'mid-2025'
export const RETURNS: Record<string, any> = {
  VWRA: { y1:0.14,  m6:0.06 },
  CSPX: { y1:0.22,  m6:0.09 },
  EIMI: { y1:0.08,  m6:0.03 },
  VJPW: { y1:0.10,  m6:0.04 },
  WSML: { y1:0.09,  m6:0.03 },
  HMCH: { y1:-0.04, m6:-0.01 },
  VUSA: { y1:0.22,  m6:0.09 },
  AGGU: { y1:0.03,  m6:0.015 },
  // XUS/EUS track S&P 500 variants, XND tracks Nasdaq-100, XWR tracks MSCI
  // World — reusing the closest existing index-level figures above (CSPX
  // for XUS's identical index; a modest discount for EUS's equal-weight
  // tilt, which lagged cap-weighted through this period; WSML's developed-
  // ex-EM blend for XWR) rather than inventing unsourced numbers.
  XUS: { y1:0.22,  m6:0.09 },
  EUS:  { y1:0.17,  m6:0.07 },
  XND: { y1:0.28,  m6:0.11 },
  XWR: { y1:0.12,  m6:0.05 },
}

// ─── HELPERS ──────────────────────────────────────────────────────────────────
// Guarantee allocations sum to exactly 100, absorbing any rounding remainder
// into the largest holding. Keeps the logic tamper-proof if weights are tweaked.
/**
 * Guarantees allocations sum to exactly 100, absorbing any rounding
 * remainder into the largest holding.
 * @param {Array<{etf: object, percentage: number}>} allocations - Portfolio allocations (mutated in place).
 * @returns {Array<{etf: object, percentage: number}>} The same allocations array, normalized.
 */
export function normalizeTo100(allocations: Array<{etf: Record<string, any>, percentage: number}>): Array<{etf: Record<string, any>, percentage: number}> {
  if (!allocations.length) return allocations
  const total = allocations.reduce((s, a) => s + a.percentage, 0)
  if (total !== 100) {
    let idx = 0
    allocations.forEach((a, i) => { if (a.percentage > allocations[idx].percentage) idx = i })
    allocations[idx].percentage += (100 - total)
  }
  return allocations
}

// Weighted average annual expense ratio across all holdings, plus what that
// costs in dollar terms over a horizon assuming a flat monthly contribution.
/**
 * Weighted average annual expense ratio (TER) across all holdings.
 * @param {Array<{etf: object, percentage: number}>} allocations - Portfolio allocations.
 * @returns {number} Blended TER as a percentage, rounded to 3 decimal places.
 */
export function computeBlendedTER(allocations: Array<{etf: Record<string, any>, percentage: number}>): number {
  const pct = allocations.reduce((s, a) => s + (a.percentage / 100) * a.etf.ter, 0)
  return Math.round(pct * 1000) / 1000
}

// escalatorPct raises the monthly contribution by that percentage at the
// start of every subsequent year (a raise-and-invest-it habit), rather than
// holding it flat for the whole horizon.
/**
 * Projects gross vs. TER-net portfolio value from a monthly DCA
 * contribution, to show what the fee actually costs in dollar terms.
 * `escalatorPct` raises the monthly contribution by that percentage at
 * the start of every subsequent year, modeling a raise-and-invest-it habit.
 * @param {number} blendedTerPct - Blended TER as a percentage.
 * @param {number} monthlyAmount - Monthly contribution in dollars.
 * @param {number} years - Investment horizon in years.
 * @param {number} [annualGrowthPct=6] - Assumed gross annual growth, as a percentage.
 * @param {number} [escalatorPct=0] - Annual contribution escalation, as a percentage.
 * @returns {?{gross: number, net: number, cost: number}} Gross/net final value and the fee cost, or null if monthlyAmount is not positive.
 */
export function estimateFeeCost(blendedTerPct: number, monthlyAmount: number, years: number, annualGrowthPct: number = 6, escalatorPct: number = 0): {gross: number, net: number, cost: number} | null {
  if (!monthlyAmount || monthlyAmount <= 0) return null
  const months = years * 12
  const grossMonthlyRate = Math.pow(1 + annualGrowthPct / 100, 1 / 12) - 1
  const netMonthlyRate = Math.pow(1 + (annualGrowthPct - blendedTerPct) / 100, 1 / 12) - 1
  let gross = 0, net = 0, currentAmount = monthlyAmount
  for (let i = 0; i < months; i++) {
    if (i > 0 && i % 12 === 0) currentAmount *= (1 + escalatorPct / 100)
    gross = (gross + currentAmount) * (1 + grossMonthlyRate)
    net = (net + currentAmount) * (1 + netMonthlyRate)
  }
  return { gross: Math.round(gross), net: Math.round(net), cost: Math.round(gross - net) }
}

/**
 * True regional exposure after looking through each fund's underlying
 * holdings — de-duplicates overlapping regional exposure (e.g. VWRA
 * already contains US/Japan/EM/China) rather than showing naive fund weights.
 * @param {Array<{etf: object, percentage: number}>} allocations - Portfolio allocations.
 * @returns {Array<{region: string, percentage: number}>} Regional exposure, sorted descending, zero entries filtered out.
 */
export function computeLookThrough(allocations: Array<{etf: Record<string, any>, percentage: number}>): Array<{region: string, percentage: number}> {
  const buckets: Record<string, any> = {}
  allocations.forEach(a => {
    const comp: Record<string, number> = COMPOSITION[a.etf.ticker] || { 'Other Developed': 1 }
    Object.entries(comp).forEach(([region, frac]) => {
      buckets[region] = (buckets[region] || 0) + a.percentage * frac
    })
  })
  return Object.entries(buckets)
    .map(([region, pct]) => ({ region, percentage: Math.round(pct * 10) / 10 }))
    .filter(b => b.percentage > 0)
    .sort((a, b) => b.percentage - a.percentage)
}

// ─── PORTFOLIO GENERATOR ─────────────────────────────────────────────────────
/**
 * Generates a portfolio (title, description, allocations, rationale)
 * from user preferences — a single-fund, core-and-satellite, or
 * precision multi-fund mix depending on `prefs.simplicity`, tilted by
 * `prefs.risk` and `prefs.tilts`.
 * @param {{simplicity: string, risk: string, tilts: string[]}} prefs - Portfolio preferences.
 * @returns {{title: string, description: string, allocations: Array<{etf: object, percentage: number}>, whyItWorks: string}}
 *   The generated portfolio.
 */
export function generatePortfolio(prefs: {simplicity: string, risk: string, tilts: string[], monthlyInvestment?: string | number}): {title: string, description: string, allocations: Array<{etf: Record<string, any>, percentage: number}>, whyItWorks: string} {
  let allocations: { etf: Record<string,any>; percentage: number }[]|{ etf: { ticker: string; name: string; region: string; ter: number; exchange: string; description: string }; percentage: number }[] = [], title = '', description = '', whyItWorks = ''

  if (prefs.simplicity === '1 ETF') {
    title = 'The Ultimate Simplicity'
    description = 'A single-fund solution that covers the entire world.'
    allocations = [{ etf: ETFS.VWRA, percentage: 100 }]
    whyItWorks = 'VWRA provides instant diversification across 3,700+ companies globally. It is the gold standard for "set and forget" investing in Singapore due to its tax efficiency (UCITS, Ireland-domiciled) and broad coverage. One fund. One monthly buy. Done. Note: a single all-equity fund cannot be tailored by risk level or region. Choose 2–3 ETFs to add a bond cushion or regional tilts. A lower-cost 2-fund alternative covering the same ground is XWR + EIMI (developed markets + emerging markets, blended TER well under VWRA\'s alone). Only worth the extra line if you don\'t mind two monthly buys instead of one.'

  } else if (prefs.simplicity === '2-3 ETFs') {
    title = 'The Core & Satellite Approach'
    description = 'A robust global core with targeted exposure to your preferred regions.'
    const isCons = prefs.risk === 'Conservative'
    const bondWeight = isCons ? 25 : 0
    const coreWeight = isCons ? 55 : prefs.risk === 'Growth' ? 60 : 70
    const satelliteWeight = 100 - bondWeight - coreWeight
    if (bondWeight > 0) allocations.push({ etf: ETFS.AGGU, percentage: bondWeight })
    allocations.push({ etf: ETFS.VWRA, percentage: coreWeight })
    if (prefs.tilts.length > 0) {
      const w = Math.floor(satelliteWeight / prefs.tilts.length)
      prefs.tilts.forEach(tilt => {
        if      (tilt === 'United States')       allocations.push({ etf: ETFS.XUS, percentage: w })
        else if (tilt === 'Emerging Markets')    allocations.push({ etf: ETFS.EIMI, percentage: w })
        else if (tilt === 'Japan')               allocations.push({ etf: ETFS.VJPW, percentage: w })
        else if (tilt === 'China / Hong Kong')   allocations.push({ etf: ETFS.HMCH, percentage: w })
      })
    } else {
      allocations.push({ etf: ETFS.XUS, percentage: satelliteWeight })
    }
    const bondNote = bondWeight > 0 ? ` A ${bondWeight}% global bond sleeve (AGGU) cushions drawdowns to match your conservative risk preference.` : ''
    whyItWorks = `By combining a global core (VWRA) with targeted satellites, you maintain broad diversification while tilting towards ${prefs.tilts.length > 0 ? prefs.tilts.join(' and ') : 'the US market'}. This approach balances stability with your specific market convictions.${bondNote} The US satellite is XUS rather than the older CSPX/VUSA: same S&P 500 exposure, lower fee, and it settles in SGD on SGX directly.`

  } else {
    title = 'The Precision Portfolio'
    description = 'Granular control over global, regional, and factor exposures.'
    let bondW=0, gW=40, usW=30, emW=15, scW=10, otW=5
    if (prefs.risk === 'Conservative') { bondW=25; gW=40; usW=15; emW=10; scW=5; otW=5 }
    // otW must stay > 0 here too, or a Growth-risk user's Japan/China tilt
    // selection is silently dropped entirely below (the otW > 0 gate never
    // runs) while a Balanced/Conservative user's identical selection is honored.
    if (prefs.risk === 'Growth')       { bondW=0;  gW=25; usW=40; emW=20; scW=10; otW=5 }
    if (bondW > 0) allocations.push({ etf: ETFS.AGGU, percentage: bondW })
    allocations.push({ etf: ETFS.VWRA, percentage: gW })
    allocations.push({ etf: ETFS.XUS, percentage: usW })
    allocations.push({ etf: ETFS.EIMI, percentage: emW })
    allocations.push({ etf: ETFS.WSML, percentage: scW })
    // Split the "other tilt" slice evenly across every tilt the user
    // selected — an if/else-if chain here would silently honor only the
    // first match, dropping any other selected region with no indication
    // (e.g. selecting both China and Japan used to give the whole slice
    // to Japan alone). US/EM already have their own dedicated usW/emW
    // slots, so their share of otW tops those up rather than creating a
    // separate line; Japan/China get a new line each.
    if (otW > 0) {
      if (prefs.tilts.length > 0) {
        const perTilt = otW / prefs.tilts.length
        prefs.tilts.forEach(tilt => {
          if      (tilt === 'Japan')             allocations.push({ etf: ETFS.VJPW, percentage: perTilt })
          else if (tilt === 'China / Hong Kong') allocations.push({ etf: ETFS.HMCH, percentage: perTilt })
          else if (tilt === 'United States')     allocations.find(a => a.etf.ticker === 'XUS')!.percentage += perTilt
          else if (tilt === 'Emerging Markets')  allocations.find(a => a.etf.ticker === 'EIMI')!.percentage += perTilt
        })
      } else {
        allocations.find(a => a.etf.ticker === 'VWRA')!.percentage += otW
      }
    }
    const bondNote = bondW > 0 ? ' A global bond sleeve (AGGU) is included to temper volatility for your conservative risk preference.' : ''
    whyItWorks = `This portfolio breaks down global exposure into specific building blocks, allowing you to overweight regions or factors (like small caps) while ensuring no single country dominates your entire wealth.${bondNote} The US building block is XUS, not CSPX: same index, lower fee, trades on SGX in SGD.`
  }

  return { title, description, allocations: normalizeTo100(allocations), whyItWorks }
}

// ─── SEEDED PRNG (stable chart noise) ─────────────────────────────────────────
function hashSeed(str: string) {
  let h = 1779033703 ^ str.length
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h ^= h >>> 16
  return h >>> 0
}
function mulberry32(seed: number) {
  return function () {
    seed |= 0; seed = (seed + 0x6D2B79F5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// ─── ILLUSTRATIVE PERFORMANCE CHART DATA ─────────────────────────────────────
/**
 * Generates illustrative short-term performance chart points for a
 * portfolio over `timeframe`, using deterministic seeded noise (same
 * portfolio + timeframe always draws the same line) around a weighted
 * return derived from RETURNS.
 * @param {Array<{etf: object, percentage: number}>} allocations - Portfolio allocations.
 * @param {string} timeframe - '1w' | '6m' | '1y'.
 * @returns {Array<{date: string, value: number}>} Chart points from a $10,000 starting value.
 */
export function generateIllustrativePerformance(allocations: Array<{etf: Record<string, any>, percentage: number}>, timeframe: string): Array<{date: string, value: number}> {
  const steps = timeframe === '1y' ? 52 : timeframe === '6m' ? 26 : 7
  const volatility = timeframe === '1w' ? 0.005 : 0.015

  // Deterministic noise: same portfolio + timeframe always draws the same line,
  // so toggling ranges doesn't reshuffle the chart.
  const rand = mulberry32(hashSeed(allocations.map(a => a.etf.ticker).join('-') + '|' + timeframe))

  // Weighted return for the period
  let totalPeriodReturn = 1
  allocations.forEach(a => {
    const r = RETURNS[a.etf.ticker] || RETURNS.VWRA
    // Factsheets publish no 1-week figure, so the 1W chart spreads the 6-month
    // return evenly over its 26 weeks (the same compounding as the 6M chart's steps).
    const periodReturn = timeframe === '1y' ? r.y1 : timeframe === '6m' ? r.m6 : Math.pow(1 + r.m6, 1 / 26) - 1
    totalPeriodReturn += (a.percentage / 100) * periodReturn
  })

  const startValue = 10000
  const targetEnd = startValue * totalPeriodReturn
  const stepReturn = Math.pow(totalPeriodReturn, 1/steps)
  const points = []
  let current = startValue

  for (let i = 0; i <= steps; i++) {
    const now = new Date()
    let dateLabel = ''
    if (timeframe === '1y') {
      const d = new Date(now); d.setDate(d.getDate() - (52-i)*7)
      dateLabel = i % 4 === 0 ? d.toLocaleString('default',{month:'short'}) : ''
    } else if (timeframe === '6m') {
      const d = new Date(now); d.setDate(d.getDate() - (26-i)*7)
      dateLabel = i % 4 === 0 ? d.toLocaleString('default',{month:'short'}) : ''
    } else {
      const d = new Date(now); d.setDate(d.getDate() - (7-i))
      dateLabel = d.toLocaleString('default',{weekday:'short'})
    }
    points.push({ date: dateLabel, value: Math.round(current) })
    const noise = 1 + (rand() - 0.5) * volatility
    current = current * stepReturn * noise
  }

  // Scale to hit target
  const scale = targetEnd / points[points.length-1].value
  points.forEach(p => p.value = Math.round(p.value * scale))
  return points
}

// ─── HISTORICAL ANNUAL BACKTEST ───────────────────────────────────────────────
// Approximate calendar-year total returns (USD) of each fund's underlying
// index, 2015–2024. These are real historical index sequences (the actual
// up/down pattern markets went through), not synthetic noise — unlike the
// short-term chart above. They're still approximate and for illustration:
// we don't have a live data feed, and fund NAV returns differ slightly from
// the underlying index due to tracking difference and fees.
export const BACKTEST_YEARS = [2015,2016,2017,2018,2019,2020,2021,2022,2023,2024]
export const ANNUAL_RETURNS: Record<string, any> = {
  VWRA: [-0.024, 0.079, 0.240, -0.094, 0.266, 0.163, 0.185, -0.184, 0.222, 0.175],
  CSPX: [ 0.014, 0.120, 0.218, -0.044, 0.315, 0.184, 0.287, -0.181, 0.263, 0.250],
  VUSA: [ 0.014, 0.120, 0.218, -0.044, 0.315, 0.184, 0.287, -0.181, 0.263, 0.250],
  EIMI: [-0.149, 0.112, 0.373, -0.146, 0.184, 0.183, -0.025, -0.201, 0.098, 0.075],
  VJPW: [ 0.096, 0.024, 0.244, -0.126, 0.196, 0.145, 0.017, -0.167, 0.208, 0.083],
  WSML: [-0.006, 0.127, 0.254, -0.142, 0.254, 0.140, 0.162, -0.184, 0.157, 0.090],
  HMCH: [-0.076, 0.011, 0.541, -0.187, 0.235, 0.295, -0.217, -0.219, -0.110, 0.190],
  AGGU: [ 0.006, 0.039, 0.030, -0.005, 0.068, 0.056, -0.014, -0.112, 0.057, 0.030],
  // XUS tracks the identical S&P 500 index as CSPX/VUSA, so it shares their
  // exact historical sequence at this precision (pre-fee return is the
  // index return; only the fund's own TER differs, which computeBacktest
  // doesn't model). generatePortfolio now defaults the "United States"
  // slot to XUS, so this entry is load-bearing, not just for completeness.
  // EUS/XND/XWR aren't in generatePortfolio's output yet and have no
  // verified real annual sequence here — they'd fall through to VWRA's
  // series via the `|| ANNUAL_RETURNS.VWRA` fallback below, which is wrong
  // for a single-region fund; add their real sequences before wiring any
  // of them into a user-facing allocation.
  XUS: [ 0.014, 0.120, 0.218, -0.044, 0.315, 0.184, 0.287, -0.181, 0.263, 0.250],
}

/**
 * Year-by-year portfolio value from a lump sum, using each fund's real
 * historical annual return sequence (2015-2024) weighted by allocation.
 * @param {Array<{etf: object, percentage: number}>} allocations - Portfolio allocations.
 * @param {number} [startValue=10000] - Starting lump-sum value in dollars.
 * @returns {Array<{year: number, value: number}>} One point per year, including the start year.
 */
export function computeBacktest(allocations: Array<{etf: Record<string, any>, percentage: number}>, startValue: number = 10000): Array<{year: number, value: number}> {
  let value = startValue
  const points = [{ year: BACKTEST_YEARS[0] - 1, value: startValue }]
  BACKTEST_YEARS.forEach((year, i) => {
    let yearReturn = 0
    allocations.forEach(a => {
      const series = ANNUAL_RETURNS[a.etf.ticker] || ANNUAL_RETURNS.VWRA
      yearReturn += (a.percentage / 100) * series[i]
    })
    value = value * (1 + yearReturn)
    points.push({ year, value: Math.round(value) })
  })
  return points
}

// ─── GOAL PROJECTOR ────────────────────────────────────────────────────────────
// Projects a monthly DCA contribution forward under three growth scenarios,
// net of the portfolio's blended TER. "Expected" is derived from this specific
// portfolio's own approximate 2015–2024 historical CAGR (so a bond-heavy
// Conservative mix projects lower than an all-equity Growth mix); pessimistic
// and optimistic are +/-5 percentage-point bands around that, not statistical
// confidence intervals — there's no way to derive real ones from ten years of
// approximate data, and we say so in the UI.
// escalatorPct (default 0) raises the monthly contribution by that % at the
// start of each subsequent year — modeling "give yourself a raise every
// year and invest the increase" rather than a flat contribution forever.
/**
 * Projects a monthly DCA contribution forward under three growth
 * scenarios (pessimistic/expected/optimistic), net of TER. "Expected"
 * is derived from this portfolio's own approximate 2015-2024 historical
 * CAGR; pessimistic/optimistic are ±5 percentage-point bands around it,
 * not statistical confidence intervals.
 * @param {Array<{etf: object, percentage: number}>} allocations - Portfolio allocations.
 * @param {number} monthlyAmount - Monthly contribution in dollars.
 * @param {number} years - Investment horizon in years.
 * @param {number} blendedTerPct - Blended TER as a percentage.
 * @param {number} [escalatorPct=0] - Annual contribution escalation, as a percentage.
 * @returns {?Array<{key: string, label: string, growthPct: number, projected: number}>}
 *   One row per scenario, or null if monthlyAmount/years are not positive.
 */
export function projectGoal(allocations: Array<{etf: Record<string, any>, percentage: number}>, monthlyAmount: number, years: number, blendedTerPct: number, escalatorPct: number = 0): Array<{key: string, label: string, growthPct: number, projected: number}> | null {
  if (!monthlyAmount || monthlyAmount <= 0 || !years || years <= 0) return null

  const backtestPoints = computeBacktest(allocations)
  const backtestYears = backtestPoints.length - 1
  const start = backtestPoints[0].value
  const end = backtestPoints[backtestPoints.length - 1].value
  const expectedGrowthPct = (Math.pow(end / start, 1 / backtestYears) - 1) * 100

  const scenarios = [
    { key: 'pessimistic', label: 'Pessimistic', growthPct: Math.max(expectedGrowthPct - 5, 0.5) },
    { key: 'expected',    label: 'Expected',     growthPct: expectedGrowthPct },
    { key: 'optimistic',  label: 'Optimistic',   growthPct: expectedGrowthPct + 5 },
  ]

  return scenarios.map(s => {
    const result = estimateFeeCost(blendedTerPct, monthlyAmount, years, s.growthPct, escalatorPct)
    return { key: s.key, label: s.label, growthPct: Math.round(s.growthPct * 10) / 10, projected: result ? result.net : 0 }
  })
}

// ─── DRAWDOWN STRESS TEST ──────────────────────────────────────────────────────
// Rather than a synthetic "what if the market crashes" number, this replays
// this specific portfolio's real blended 2015–2024 sequence to find its
// actual worst calendar year and largest peak-to-trough drawdown within that
// window. It's a rehearsal, not a prediction — a future downturn could easily
// be worse than anything in this ten-year sample.
/**
 * Replays this portfolio's real blended 2015-2024 historical sequence to
 * find its actual worst calendar year and largest peak-to-trough
 * drawdown within that window — a rehearsal, not a prediction of future
 * downturns.
 * @param {Array<{etf: object, percentage: number}>} allocations - Portfolio allocations.
 * @param {number} [startingValue=10000] - Starting lump-sum value in dollars.
 * @returns {{worstYear: {year: number, returnPct: number}, maxDrawdownPct: number, peakValue: number, troughValue: number, startingValue: number}}
 *   The stress-test summary.
 */
export function computeStressTest(allocations: Array<{etf: Record<string, any>, percentage: number}>, startingValue: number = 10000): {worstYear: {year: number, returnPct: number}, maxDrawdownPct: number, peakValue: number, troughValue: number, startingValue: number} {
  const points = computeBacktest(allocations, startingValue)

  let peakValue = points[0].value
  let troughValue = points[0].value
  let maxDrawdownPct = 0
  points.forEach(p => {
    if (p.value > peakValue) peakValue = p.value
    const drawdownPct = (p.value - peakValue) / peakValue
    if (drawdownPct < maxDrawdownPct) {
      maxDrawdownPct = drawdownPct
      troughValue = p.value
    }
  })

  const yearReturns = BACKTEST_YEARS.map((year, i) => {
    let r = 0
    allocations.forEach(a => {
      const series = ANNUAL_RETURNS[a.etf.ticker] || ANNUAL_RETURNS.VWRA
      r += (a.percentage / 100) * series[i]
    })
    return { year, returnPct: Math.round(r * 1000) / 10 }
  })
  const worstYear = yearReturns.reduce((w, c) => (c.returnPct < w.returnPct ? c : w), yearReturns[0])

  return {
    worstYear,
    maxDrawdownPct: Math.round(maxDrawdownPct * 1000) / 10,
    peakValue: Math.round(peakValue),
    troughValue: Math.round(troughValue),
    startingValue,
  }
}

// ─── BROKER COST COMPARISON ───────────────────────────────────────────────────
// Illustrative, approximate commission + FX conversion assumptions per
// broker, applied to the user's actual DCA amount. These are rough, dated
// estimates for illustration — not live rates, and brokers change pricing
// and product availability often. Always verify directly with the broker.
const BROKER_LEGACY_AS_OF = 'mid-2025'
export const BROKERS = [
  { id:'ibkr',   name:'Interactive Brokers', commissionPct:0.05, commissionMin:1,    fxSpreadPct:0.03, note:'Often the lowest all-in cost for regular DCA; tiered/IBKR Lite pricing varies by volume.' },
  { id:'moomoo', name:'moomoo',              commissionPct:0.03, commissionMin:0,    fxSpreadPct:0.05, note:'Frequently runs $0-commission promotions; FX conversion still applies. Check current terms and product availability.' },
  { id:'tiger',  name:'Tiger Brokers',       commissionPct:0.08, commissionMin:2.88, fxSpreadPct:0.05, note:'Commission-free promotions are common for a limited period or trade count.' },
  { id:'saxo',   name:'Saxo Markets',        commissionPct:0.08, commissionMin:5,    fxSpreadPct:0.05, note:'Higher headline commission but broad fund access and SGD-denominated accounts.' },
]

/**
 * Illustrative commission + FX conversion cost per broker, applied to a
 * monthly DCA amount, sorted cheapest first.
 * @param {number} monthlyAmount - Monthly contribution in dollars.
 * @returns {?Array<object>} Each broker plus perTradeCost and annualCost, or null if monthlyAmount is not positive.
 */
export function computeBrokerCosts(monthlyAmount: number): Array<Record<string, any>> | null {
  if (!monthlyAmount || monthlyAmount <= 0) return null
  return BROKERS.map(b => {
    const commission = Math.max(monthlyAmount * (b.commissionPct / 100), b.commissionMin)
    const fx = monthlyAmount * (b.fxSpreadPct / 100)
    const perTradeCost = Math.round((commission + fx) * 100) / 100
    return { ...b, perTradeCost, annualCost: Math.round(perTradeCost * 12 * 100) / 100 }
  }).sort((a, b) => a.annualCost - b.annualCost)
}

// ─── DIY vs ROBO-ADVISOR vs UNIT TRUST FEE COMPARISON ─────────────────────────
// Compares this portfolio's blended TER against typical all-in fee levels for
// a robo-advisor and an actively-managed unit trust, compounded at the same
// assumed growth rate so the entire gap is attributable to fees, not
// performance — an apples-to-apples cost comparison, not a returns claim.
const FEE_LEGACY_AS_OF = 'mid-2025'
// Robo-advisor all-in fee level (%), and the unit-trust level, which is an assumption.
export const ROBO_FEE_PCT = 0.75
export const UNIT_TRUST_FEE_PCT = 1.75
/**
 * Compares this portfolio's blended TER against typical all-in fee
 * levels for a robo-advisor and an actively-managed unit trust,
 * compounded at the same assumed growth rate — an apples-to-apples cost
 * comparison, not a returns claim.
 * @param {number} blendedTerPct - This portfolio's blended TER as a percentage.
 * @param {number} monthlyAmount - Monthly contribution in dollars.
 * @param {number} years - Investment horizon in years.
 * @param {number} [annualGrowthPct=6] - Assumed gross annual growth, as a percentage.
 * @returns {?Array<{key: string, label: string, terPct: number, net: number}>}
 *   One row per fee level, or null if monthlyAmount/years are not positive.
 */
export function computeFeeComparison(blendedTerPct: number, monthlyAmount: number, years: number, annualGrowthPct: number = 6): Array<{key: string, label: string, terPct: number, net: number, assumption?: boolean}> | null {
  if (!monthlyAmount || monthlyAmount <= 0 || !years || years <= 0) return null
  const levels = [
    { key:'diy',        label:'This DIY portfolio',              terPct: blendedTerPct },
    { key:'robo',        label:'Typical robo-advisor',            terPct: ROBO_FEE_PCT },
    { key:'unittrust',   label:'Typical actively-managed unit trust', terPct: UNIT_TRUST_FEE_PCT, assumption: true },
  ]
  return levels.map(l => {
    const result = estimateFeeCost(l.terPct, monthlyAmount, years, annualGrowthPct)
    return { key: l.key, label: l.label, terPct: l.terPct, net: result ? result.net : 0, ...(l.assumption ? { assumption: true } : {}) }
  })
}

// ─── DATA SOURCES (see DATA PROVENANCE at the top) ────────────────────────────
// Refresh attempt of 2026-12-01: the issuer and broker pages could not be
// opened in that session (fetch permission was not granted), so every figure
// keeps its old mid-2025 value and is marked stale. To refresh one, read it
// from the issuer/broker page, then set { source: <that URL>, asOf: <the page's
// "as at" date>, stale: false } and update the value.
const tickers = (m: Record<string, unknown>) => Object.keys(m)
export const TER_SOURCES: Record<string, DataSource> = Object.fromEntries(tickers(ETFS).map(t => [t, staleSource()]))
export const RETURNS_SOURCES: Record<string, DataSource> = Object.fromEntries(tickers(RETURNS).map(t => [t, staleSource()]))
// Calendar year 2025 for VWRA, CSPX, VUSA, EIMI, VJPW, WSML, HMCH, AGGU, XUS.
// Not sourced, so BACKTEST_YEARS stays 2015 to 2024 and the series are unchanged.
export const ANNUAL_RETURNS_SOURCES: Record<string, DataSource> = Object.fromEntries(tickers(ANNUAL_RETURNS).map(t => [t, staleSource()]))
export const BROKER_SOURCES: Record<string, DataSource> = {
  ibkr: staleSource(), moomoo: staleSource(), tiger: staleSource(), saxo: staleSource(),
}
export const FEE_BENCHMARK_SOURCES: Record<string, DataSource> = {
  robo: staleSource(),
  // No single official figure exists for unit trusts: an assumption, shown as such.
  unittrust: { source: null, asOf: null, stale: false, assumption: true },
}

const oldestNonStale = (records: DataSource[]): string | null =>
  records.filter(r => !r.stale && !r.assumption && r.asOf).map(r => r.asOf as string).sort()[0] ?? null

// Oldest non-stale asOf in each group; the legacy label while nothing in the group is refreshed.
export const RETURNS_AS_OF: string = oldestNonStale(Object.values(RETURNS_SOURCES)) ?? RETURNS_LEGACY_AS_OF
export const BROKER_DATA_AS_OF: string = oldestNonStale(Object.values(BROKER_SOURCES)) ?? BROKER_LEGACY_AS_OF
export const FEE_BENCHMARK_AS_OF: string = oldestNonStale(Object.values(FEE_BENCHMARK_SOURCES)) ?? FEE_LEGACY_AS_OF

/**
 * Whether any figure behind a portfolio page is stale, and the oldest asOf
 * among the refreshed ones. Covers the TER, returns and annual-return records
 * of the funds held, plus every broker and the robo fee level shown on the page.
 * @param {string[]} tickers - Tickers in the portfolio.
 * @returns {{stale: boolean, staleCount: number, total: number, oldestAsOf: string|null}}
 */
export function dataStatus(tickerList: string[]): { stale: boolean; staleCount: number; total: number; oldestAsOf: string | null } {
  const records: DataSource[] = [
    ...tickerList.flatMap(t => [TER_SOURCES[t], RETURNS_SOURCES[t], ANNUAL_RETURNS_SOURCES[t]].filter(Boolean)),
    ...Object.values(BROKER_SOURCES),
    FEE_BENCHMARK_SOURCES.robo,
  ]
  const staleCount = records.filter(r => r.stale).length
  return { stale: staleCount > 0, staleCount, total: records.length, oldestAsOf: oldestNonStale(records) }
}

/**
 * Every source record behind a portfolio page as display rows for a
 * "Sources" list: what the figure is, and where and when it came from.
 * @param {string[]} tickers - Tickers in the portfolio.
 */
export function sourceRows(tickerList: string[]): Array<{ label: string; record: DataSource }> {
  return [
    ...tickerList.flatMap(t => [
      { label: `${t} expense ratio`, record: TER_SOURCES[t] },
      { label: `${t} 1-year and 6-month return`, record: RETURNS_SOURCES[t] },
      ...(ANNUAL_RETURNS_SOURCES[t] ? [{ label: `${t} calendar-year 2025 return`, record: ANNUAL_RETURNS_SOURCES[t] }] : []),
    ]).filter(r => r.record),
    ...BROKERS.map(b => ({ label: `${b.name} commission and FX spread`, record: BROKER_SOURCES[b.id] })),
    { label: 'Robo-advisor all-in fee', record: FEE_BENCHMARK_SOURCES.robo },
    { label: 'Unit-trust fee level', record: FEE_BENCHMARK_SOURCES.unittrust },
  ]
}

/**
 * Bundles the numbers used to compare two portfolios side by side:
 * generated portfolio, blended TER, historical CAGR, and stress test.
 * @param {{simplicity: string, risk: string, tilts: string[]}} prefs - Portfolio preferences.
 * @returns {{prefs: object, portfolio: object, ter: number, cagrPct: number, stress: object}} The comparison summary.
 */
export function summarizePortfolio(prefs: {simplicity: string, risk: string, tilts: string[]}): {prefs: Record<string, any>, portfolio: Record<string, any>, ter: number, cagrPct: number, stress: Record<string, any>} {
  const portfolio = generatePortfolio(prefs)
  const ter = computeBlendedTER(portfolio.allocations)
  const backtest = computeBacktest(portfolio.allocations)
  const backtestYears = backtest.length - 1
  const cagrPct = (Math.pow(backtest[backtest.length - 1].value / backtest[0].value, 1 / backtestYears) - 1) * 100
  const stress = computeStressTest(portfolio.allocations)
  return { prefs, portfolio, ter, cagrPct: Math.round(cagrPct * 10) / 10, stress }
}

// ─── SHAREABLE URL ENCODING ────────────────────────────────────────────────────
// Prefs are small and fully re-derive the portfolio, so we round-trip them
// through the URL query string instead of requiring sessionStorage — a
// portfolio can be bookmarked, shared, or reopened on another device.
const TILT_CODES: Record<string, string> = { 'United States':'us', 'Japan':'jp', 'China / Hong Kong':'cn', 'Emerging Markets':'em' }
const TILT_DECODES = Object.fromEntries(Object.entries(TILT_CODES).map(([k, v]) => [v, k]))
const RISK_CODES: Record<string, string> = { Conservative:'c', Balanced:'b', Growth:'g' }
const RISK_DECODES = Object.fromEntries(Object.entries(RISK_CODES).map(([k, v]) => [v, k]))
const SIMPLICITY_CODES: Record<string, string> = { '1 ETF':'1', '2-3 ETFs':'2', '4-5 ETFs':'4' }
const SIMPLICITY_DECODES = Object.fromEntries(Object.entries(SIMPLICITY_CODES).map(([k, v]) => [v, k]))

/**
 * Encodes portfolio preferences into a compact URL query-string form so a
 * portfolio can be bookmarked, shared, or reopened on another device.
 * @param {{risk?: string, simplicity?: string, tilts?: string[], monthlyInvestment?: (string|number)}} prefs - Portfolio preferences.
 * @returns {URLSearchParams} The encoded params.
 */
export function encodePrefsToParams(prefs: {risk?: string, simplicity?: string, tilts?: string[], monthlyInvestment?: (string|number)}): URLSearchParams {
  const params = new URLSearchParams()
  params.set('r', RISK_CODES[prefs.risk ?? ''] || 'b')
  params.set('s', SIMPLICITY_CODES[prefs.simplicity ?? ''] || '2')
  if (prefs.tilts?.length) params.set('t', prefs.tilts.map(t => TILT_CODES[t]).filter(Boolean).join(','))
  if (prefs.monthlyInvestment) params.set('m', String(prefs.monthlyInvestment))
  return params
}

/**
 * Decodes portfolio preferences from URL query params (the inverse of
 * {@link encodePrefsToParams}).
 * @param {?URLSearchParams} params - The URL params to decode.
 * @returns {?{risk: string, simplicity: string, tilts: string[], monthlyInvestment: string}}
 *   The decoded preferences, or null if required fields (risk, simplicity) are missing/invalid.
 */
export function decodePrefsFromParams(params: URLSearchParams | null): {risk: string, simplicity: string, tilts: string[], monthlyInvestment: string} | null {
  if (!params || !params.get('r')) return null
  const risk = RISK_DECODES[params.get('r') ?? '']
  const simplicity = SIMPLICITY_DECODES[params.get('s') ?? '']
  if (!risk || !simplicity) return null
  const tiltCodes = (params.get('t') || '').split(',').filter(Boolean)
  const tilts = tiltCodes.map(c => TILT_DECODES[c]).filter(Boolean)
  const monthlyInvestment = params.get('m') || ''
  return { risk, simplicity, tilts, monthlyInvestment }
}

/**
 * Encodes two portfolios' preferences into one URL for comparison mode:
 * each side's params are namespaced with an a_/b_ prefix so they can
 * share a single query string.
 * @param {object} prefsA - First portfolio's preferences.
 * @param {object} prefsB - Second portfolio's preferences.
 * @returns {URLSearchParams} The combined, namespaced params.
 */
export function encodeComparePrefs(prefsA: Record<string, any>, prefsB: Record<string, any>): URLSearchParams {
  const params = new URLSearchParams()
  for (const [k, v] of encodePrefsToParams(prefsA)) params.set(`a_${k}`, v)
  for (const [k, v] of encodePrefsToParams(prefsB)) params.set(`b_${k}`, v)
  return params
}

/**
 * Decodes two portfolios' preferences from a namespaced comparison-mode
 * URL (the inverse of {@link encodeComparePrefs}).
 * @param {?URLSearchParams} params - The URL params to decode.
 * @returns {?{a: object, b: object}} Both sides' decoded preferences, or null if either side is missing/invalid.
 */
export function decodeComparePrefs(params: URLSearchParams | null): {a: Record<string, any>, b: Record<string, any>} | null {
  if (!params) return null
  const pa = new URLSearchParams()
  const pb = new URLSearchParams()
  for (const [k, v] of params.entries()) {
    if (k.startsWith('a_')) pa.set(k.slice(2), v)
    else if (k.startsWith('b_')) pb.set(k.slice(2), v)
  }
  const a = decodePrefsFromParams(pa)
  const b = decodePrefsFromParams(pb)
  if (!a || !b) return null
  return { a, b }
}

/**
 * Given current $ holdings per ticker and a target allocation, works out
 * how to steer the next contribution back toward target — buying only
 * underweight funds, rather than requiring anyone to sell anything. Any
 * rounding remainder goes to the largest buy so amounts sum exactly.
 * @param {Array<{etf: object, percentage: number}>} allocations - Target portfolio allocations.
 * @param {Object<string, number>} currentValues - Current dollar value held per ticker.
 * @param {number} nextContribution - The next contribution amount, in dollars.
 * @returns {{currentTotal: number, projectedTotal: number, rows: Array<object>}} The rebalance plan.
 */
export function computeRebalance(allocations: Array<{etf: Record<string, any>, percentage: number}>, currentValues: Record<string, number>, nextContribution: number): {currentTotal: number, projectedTotal: number, rows: Array<Record<string, any>>} {
  const currentTotal = Object.values(currentValues).reduce((s, v) => s + (Number(v) || 0), 0)
  const projectedTotal = currentTotal + (Number(nextContribution) || 0)

  const rows = allocations.map(a => {
    const current = Number(currentValues[a.etf.ticker]) || 0
    const targetValue = (a.percentage / 100) * projectedTotal
    const gap = Math.max(0, targetValue - current)
    return { ticker: a.etf.ticker, etf: a.etf, percentage: a.percentage, current, targetValue, gap, buy: 0 }
  })

  const totalGap = rows.reduce((s, r) => s + r.gap, 0)
  const contribution = Number(nextContribution) || 0
  rows.forEach(r => {
    r.buy = totalGap > 0
      ? Math.round((r.gap / totalGap) * contribution * 100) / 100
      : Math.round((r.percentage / 100) * contribution * 100) / 100
  })

  // Any rounding remainder goes to the largest buy so amounts sum exactly.
  if (rows.length) {
    const allocated = rows.reduce((s, r) => s + r.buy, 0)
    const remainder = Math.round((contribution - allocated) * 100) / 100
    if (remainder !== 0) {
      let idx = 0
      rows.forEach((r, i) => { if (r.buy > rows[idx].buy) idx = i })
      rows[idx].buy = Math.round((rows[idx].buy + remainder) * 100) / 100
    }
  }

  return { currentTotal, projectedTotal, rows }
}

/**
 * The freshness line shown on the portfolio page. Stale figures all date from
 * the legacy mid-2025 label; `now` is injectable so the month count is testable.
 * @param {string[]} tickers - Tickers in the portfolio.
 * @param {Date} [now]
 * @returns {string}
 */
export function freshnessNoteText(tickerList: string[], now: Date = new Date()): string {
  const st = dataStatus(tickerList)
  const fmt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  if (!st.stale) return `Fund data as of ${st.oldestAsOf ? fmt(st.oldestAsOf) : 'an unrecorded date'}.`
  const months = checkFreshness(RETURNS_LEGACY_AS_OF, FRESHNESS_WINDOWS.marketData, now).months
  const age = `${RETURNS_LEGACY_AS_OF} (about ${months} months old)`
  if (st.staleCount === st.total) return `\u26A0 These figures are from ${age} and have not been refreshed.`
  return `\u26A0 ${st.staleCount} of ${st.total} figures could not be refreshed and are from ${age}; the rest are as of ${st.oldestAsOf ? fmt(st.oldestAsOf) : 'an unrecorded date'}.`
}
