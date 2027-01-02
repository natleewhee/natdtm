// src/lib/calc.ts
// Single source of truth for all cost calculations: ARF, PARF, COE rebate,
// government costs, depreciation, loan affordability.
// Pure functions — no React, no fetch. Covered by tests/calc.test.js.
//
// KEY LTA RULES:
// - ARF tiers effective Feb 2023: 100% on first $20k of OMV, 140% on next $20k,
//   190% on next $20k, 250% on next $20k, 320% above $80k.
// - PARF rebate (car deregistered at age ≤10yr), TWO schedules chosen by when
//   the car's COE was issued — see PARF_SCHEDULES below:
//     pre2023      75% of ARF at ≤5yr, stepping down 5 pts/yr to 50% at 9–10yr,
//                  no cap (cars registered before 15 Feb 2023).
//     legacy       same percentages, capped at S$60,000 (Budget 2023; cars
//                  registered 15 Feb 2023 – before the 2026 cutover).
//     revised2026  30% at ≤5yr, stepping down 5 pts/yr to 5% at 9–10yr, capped
//                  at S$30,000, for COEs from the 2nd Feb 2026 bidding exercise
//                  onwards (Budget 2026).
//   Nil after 10yr in both.
// - COE rebate: unused months / 120 × COE paid.
// - EEAI (EV Early Adoption Incentive): 45% of ARF, capped at S$7,500 for 2026
//   registrations, pure EVs only. Ceases for registrations from 1 Jan 2027.

import { C, RATE_TIERS } from './theme.ts'
import { SGD } from '../shared/money.ts'

export { RATE_TIERS }

// ─── PARF / EEAI REGIMES ─────────────────────────────────────────────────────
// Which PARF schedule a car gets is fixed by WHEN ITS COE WAS ISSUED, not by
// the date it is sold, so every caller picks a regime per car (parfRegimeFor /
// parfRegimeForAge) and passes it down. Cars registered before the cutover
// keep the legacy schedule for life.
// Source: https://www.lta.gov.sg/content/ltagov/en/newsroom/2026/2/news-releases/revision-parf-rebate-schedule-cap.html
// (12 Feb 2026). Verified in docs/statutory-sources.md.
//
// First day of the 2nd February 2026 COE bidding exercise (16–20 Feb) — the
// first COE the revised schedule applies to. Month-level inputs make a car
// registered in Feb 2026 ambiguous; that edge is not worth modeling.
export const PARF_AS_OF = '2026-02-16'

// pcts[i] is the rebate share of ARF paid for a car deregistered at age ≤ i+5
// (so pcts[0] covers ≤5yr, pcts[5] covers 9–10yr). Nothing after 10yr.
export const PARF_SCHEDULES = {
  pre2023:     { cap: Infinity, pcts: [0.75, 0.70, 0.65, 0.60, 0.55, 0.50] },
  legacy:      { cap: 60000, pcts: [0.75, 0.70, 0.65, 0.60, 0.55, 0.50] },
  revised2026: { cap: 30000, pcts: [0.30, 0.25, 0.20, 0.15, 0.10, 0.05] },
}

// The S$60,000 cap applies to cars registered from 15 Feb 2023 (COEs from the
// Feb 2023 bidding exercise); earlier cars keep the uncapped schedule
// (OneMotoring, "Tax structure", re-verified 2026-11-30).
export const PARF_CAP_FROM = '2023-02-15'

export type ParfRegime = 'pre2023' | 'legacy' | 'revised2026'

// What a car registered today gets — the default for new-car math.
export const PARF_REGIME_CURRENT: ParfRegime = 'revised2026'

// Legacy cap, kept as a named export for existing importers.
export const PARF_CAP = PARF_SCHEDULES.legacy.cap

// EEAI ceases for vehicles registered from this date (LTA/NEA, Sep 2025:
// "extended until 31 December 2026 and ceased from 1 January 2027").
// https://www.lta.gov.sg/content/ltagov/en/newsroom/2025/9/news-releases/extension_of_ves_and_eeai_to_support_vehicle_electrification.html
export const EEAI_AS_OF = '2026-01-01'
export const EEAI_END = '2027-01-01'
// 45% of ARF, capped by registration date (OneMotoring, "Tax structure"):
// S$20,000 for 2021-23, S$15,000 for 2024-25, S$7,500 for 2026. Used EVs
// get the cap of the year they were registered.
const EEAI_RATE = 0.45
export const EEAI_CAPS = [
  { from: '2021-01-01', cap: 20_000 },
  { from: '2024-01-01', cap: 15_000 },
  { from: '2026-01-01', cap: 7_500 },
]

/**
 * EEAI cap for a registration date: the latest entry starting on or
 * before it. Registrations before 2021 got no EEAI (cap 0).
 * @param {Date|string|number} registeredOn
 */
export function eeaiCapFor(registeredOn: Date|string|number) {
  const t = new Date(registeredOn).getTime()
  if (!Number.isFinite(t)) return EEAI_CAPS[EEAI_CAPS.length - 1].cap
  let cap = 0
  for (const e of EEAI_CAPS) if (t >= new Date(e.from).getTime()) cap = e.cap
  return cap
}

// ─── VES (Vehicle Emissions Scheme) ──────────────────────────────────────────
// Rebate (+) or surcharge (−) on ARF by emissions band, for cars registered
// 1 Jan 2026 – 31 Dec 2027 (OneMotoring, "Tax structure"; LTA/NEA Sep 2025:
// only EVs get rebates from 2026). Band A ≤90 g/km CO2, B ≤120, C1 ≤159,
// C2 ≤182, C3 above; the worst pollutant sets the band. Sign is the app's
// convention (rebate positive), the reverse of LTA's table.
// https://onemotoring.lta.gov.sg/content/onemotoring/home/buying/upfront-vehicle-costs/tax-structure.html
export const VES_AS_OF = '2026-01-01'
export const VES_SCHEDULE = [
  { from: '2026-01-01', bands: { A: 22_500, B: 0, C1: -7_500, C2: -22_500, C3: -35_000 } },
  { from: '2027-01-01', bands: { A: 20_000, B: 0, C1: -15_000, C2: -30_000, C3: -45_000 } },
]

/**
 * VES amount for a band on a registration date, or null for an unknown
 * band. Dates before 2026 use the 2026 table (the app prices new cars);
 * dates after 2027 use the 2027 table until LTA announces the next one.
 * @param {string} band - 'A' | 'B' | 'C1' | 'C2' | 'C3'
 * @param {Date|string|number} [registeredOn=new Date()]
 * @returns {number|null}
 */
export function vesForBand(band: string, registeredOn: Date|string|number = new Date()): number|null {
  const t = new Date(registeredOn).getTime()
  let pick = VES_SCHEDULE[0]
  if (Number.isFinite(t)) for (const e of VES_SCHEDULE) if (t >= new Date(e.from).getTime()) pick = e
  const v = (pick.bands as Record<string, number>)[band]
  return v === undefined ? null : v
}

/**
 * A catalogue car after LTA's list shows a VES rebate for it. Only band A
 * earns one, so that settles the band. The printed amount isn't kept: it is
 * cut to the tax on a cheap car and changes each year, while `ves` is the
 * band's 2026 figure and the date decides the rest (vesForBand).
 */
export function withRebateBand<T extends Record<string, any>>(car: T, rebate: number | undefined): T {
  if (!((rebate ?? 0) > 0) || car.vesBand === 'A') return car
  return { ...car, vesBand: 'A', ves: VES_SCHEDULE[0].bands.A }
}

const MS_PER_YEAR = 365.25 * 86_400_000

/**
 * Which PARF schedule applies to a car whose COE was issued on a given date.
 * An unparseable date falls back to the current schedule.
 * @param {Date|string|number} coeIssuedOn - COE issue / registration date.
 * @returns {ParfRegime} The schedule key.
 */
export function parfRegimeFor(coeIssuedOn: Date|string|number): ParfRegime {
  const t = new Date(coeIssuedOn).getTime()
  if (!Number.isFinite(t)) return PARF_REGIME_CURRENT
  if (t >= new Date(PARF_AS_OF).getTime()) return 'revised2026'
  return t >= new Date(PARF_CAP_FROM).getTime() ? 'legacy' : 'pre2023'
}

/**
 * Approximate registration date of a car that is `ageYears` old today.
 * @param {number} ageYears - The car's current age in years.
 * @param {Date} [now=new Date()] - The current date.
 * @returns {Date} The registration date (invalid Date if ageYears isn't a number).
 */
export function registrationDateForAge(ageYears: number, now: Date = new Date()): Date {
  return new Date(now.getTime() - Number(ageYears) * MS_PER_YEAR)
}

/**
 * PARF schedule for a car that is `ageYears` old today — the lookup for used
 * cars and the user's existing car, where only the age is known.
 * @param {number} ageYears - The car's current age in years.
 * @param {Date} [now=new Date()] - The current date.
 * @returns {ParfRegime} The schedule key.
 */
export function parfRegimeForAge(ageYears: number, now: Date = new Date()): ParfRegime {
  return parfRegimeFor(registrationDateForAge(ageYears, now))
}

/**
 * EV Early Adoption Incentive: 45% of (post-VES) ARF, up to the cap for the
 * registration year (S$20k 2021-23, S$15k 2024-25, S$7.5k 2026), for pure EVs
 * registered before it ceases on 1 Jan 2027; nothing afterwards.
 * @param {number} arfAfterVes - ARF after any VES rebate/surcharge, in dollars.
 * @param {Date|string|number} [registeredOn=new Date()] - Registration date.
 * @returns {number} The EEAI rebate in dollars.
 */
export function calcEEAI(arfAfterVes: number, registeredOn: Date|string|number = new Date()): number {
  if (new Date(registeredOn).getTime() >= new Date(EEAI_END).getTime()) return 0
  return Math.min(arfAfterVes * EEAI_RATE, eeaiCapFor(registeredOn))
}

// MAS Total Debt Servicing Ratio: all monthly debt obligations (this loan's
// instalment plus any existing loans/credit facilities) capped at 55% of
// gross monthly income. This is a separate, harder constraint from the
// in-app 30%-of-take-home "comfort" verdict below — TDSR is what a bank
// actually checks before approving the loan, using gross income, not
// take-home, and counting every other debt obligation the borrower has.
export const TDSR_LIMIT = 0.55

// Shared with HouseMuch — a joint loan's TDSR apportionment isn't
// vertical-specific. Re-exported here (not just imported) so existing
// `import { resolveJointSharePct } from '@/lib/drive/calc'` call sites
// keep working unchanged.
export { resolveJointSharePct } from '../shared/jointShare.ts'

// ─── COE FALLBACK CONSTANTS ──────────────────────────────────────────────────
// Updated manually after each LTA bidding (~2x/month).
// Used when the live data.gov.sg fetch hasn't completed yet or fails.
// Source: 2026-11 2nd bidding exercise (closed 18 Nov 2026), LTA results via
// data.gov.sg (public/data/coe-history.json has the full series).
export const COE_FALLBACK = { catA: 130100, catB: 125600 }
// Date this fallback pair was last updated from an actual LTA bidding result.
// Bidding happens ~2x/month, so treat this as stale after ~45 days — the UI
// uses isCoeFallbackStale() to warn when the constant above hasn't been
// refreshed in a while, since a silently-stale hardcoded number is worse
// than an explicit warning.
export const COE_FALLBACK_AS_OF = '2026-11-18' // Nov 2026 2nd bidding close date

/**
 * Whether the hardcoded COE_FALLBACK pair is stale (bidding happens
 * ~2x/month, so treated as stale after ~45 days).
 * @param {Date} [now=new Date()] - The current date to check against.
 * @returns {boolean} True if COE_FALLBACK_AS_OF is more than 45 days old.
 */
export function isCoeFallbackStale(now: Date = new Date()): boolean {
  const ageDays = (now.getTime() - new Date(COE_FALLBACK_AS_OF).getTime()) / 86400000
  return ageDays > 45
}

// ─── Upfront taxes on a new car ─────────────────────────────────────────────
// OneMotoring "Tax structure" (cars): ARF tiers for COEs from 15 Feb 2023,
// excise duty 20% of OMV, registration fee S$350. Singapore Customs levies
// import GST on the customs value plus all duties, at IRAS's prevailing 9%
// (from 1 Jan 2024). Recorded in docs/statutory-sources.md.
export const ARF_AS_OF = '2023-02-15'
export const EXCISE_DUTY_RATE = 0.2
export const GST_RATE = 0.09
export const REGISTRATION_FEE = 350

/** Excise duty plus import GST on it and the OMV: 20% + 9% × 120% = 30.8% of OMV. */
export function exciseAndGst(omv: number): number {
  const v = Math.max(0, Number(omv) || 0)
  return v * EXCISE_DUTY_RATE + v * (1 + EXCISE_DUTY_RATE) * GST_RATE
}

/**
 * Additional Registration Fee on a tiered schedule of Open Market Value
 * (effective Feb 2023): 100% on the first $20k, 140% on the next $20k,
 * 190% on the next $20k, 250% on the next $20k, 320% above $80k.
 * @param {number} omv - Open Market Value in dollars.
 * @returns {number} Gross ARF in dollars.
 */
export function calcARF(omv: number): number {
  if (omv <= 20000) return omv
  if (omv <= 40000) return 20000 + (omv - 20000) * 1.4
  if (omv <= 60000) return 20000 + 20000 * 1.4 + (omv - 40000) * 1.9
  if (omv <= 80000) return 20000 + 20000 * 1.4 + 20000 * 1.9 + (omv - 60000) * 2.5
  return 20000 + 20000 * 1.4 + 20000 * 1.9 + 20000 * 2.5 + (omv - 80000) * 3.2
}

/**
 * PARF rebate percentage by age at deregistration, stepping down 5 points a
 * year over ten years and nil after (see PARF_SCHEDULES for each regime).
 * @param {number} ageYears - Vehicle age in years at deregistration.
 * @param {ParfRegime} [regime=PARF_REGIME_CURRENT] - Schedule to use.
 * @returns {number} PARF rebate rate as a decimal (e.g. 0.30 for 30%).
 */
export function parfPct(ageYears: number, regime: ParfRegime = PARF_REGIME_CURRENT): number {
  if (!(ageYears <= 10)) return 0
  const { pcts } = PARF_SCHEDULES[regime]
  return pcts[Math.max(0, Math.ceil(ageYears) - 5)]
}

/**
 * PARF rebate in dollars, capped at the regime's cap (none before 15 Feb
 * 2023, S$60,000 legacy, S$30,000 revised).
 * @param {number} netArf - Net ARF (after VES/EEAI) in dollars.
 * @param {number} ageYears - Vehicle age in years at deregistration.
 * @param {ParfRegime} [regime=PARF_REGIME_CURRENT] - Schedule to use.
 * @returns {number} PARF rebate in dollars.
 */
export function calcPARF(netArf: number, ageYears: number, regime: ParfRegime = PARF_REGIME_CURRENT): number {
  return Math.min(netArf * parfPct(ageYears, regime), PARF_SCHEDULES[regime].cap)
}

/**
 * COE rebate for the unused portion of a COE's 120-month term.
 * @param {number} coePaid - COE premium paid, in dollars.
 * @param {number} monthsRemaining - Months remaining on the COE.
 * @returns {number} COE rebate in dollars, floored at 0.
 */
export function calcCOERebate(coePaid: number, monthsRemaining: number): number {
  return Math.max(0, (monthsRemaining / 120) * coePaid)
}

// Type labels that contain "Electric" but describe a car that does NOT
// qualify for EEAI. A bare `type.includes('Electric')` would wrongly
// grant a hybrid up to $7,500 of rebate — today's dataset happens to
// label hybrids "SUV · Hybrid" so nothing misfires, but a single entry
// typed "Petrol-Electric Hybrid" (a common phrasing) would silently
// understate that car's ARF and its true cost.
const NON_EV_MARKERS = /hybrid|phev|e-power|plug-?in|mild/i

/**
 * Whether a car qualifies as a pure EV for EEAI purposes (fully electric
 * only — NOT hybrids, PHEVs, or e-Power). Tesla is always treated as pure
 * EV; otherwise the type field is checked against NON_EV_MARKERS to
 * avoid a bare "Electric" substring match wrongly granting EEAI to a
 * mislabeled hybrid.
 * @param {{rateTier?: string, type?: string}} car - The car record.
 * @returns {boolean} True if the car is a pure EV.
 */
export function isPureEV(car: {rateTier?: string, type?: string}): boolean {
  // EEAI applies to fully electric vehicles only — NOT hybrids, PHEVs, or e-Power
  // Tesla is always pure EV. Otherwise check the type field.
  if (car.rateTier === 'tesla') return true
  const type = car.type ?? ''
  if (NON_EV_MARKERS.test(type)) return false
  return type.includes('Electric')
}

// The loan limit and the COE category are two different rules. MAS sets the
// loan limit by OMV (S$20,000 or less: 70%, above: 60%), so it is always
// worked out here and never trusted from a stored field. LTA sets the COE
// category by engine size and power (Cat A: up to 1,600cc and 97kW, or up to
// 110kW for a fully electric car), so a S$45,000-OMV electric SUV can be
// Cat A. The category comes from LTA's price list; OMV only gives a guess
// for a car whose category isn't known.
/**
 * The maximum loan percentage for an OMV, and a guess at the COE category
 * for a car whose real one isn't known. Use withCategoryAndLoan() for a car
 * from the catalogue.
 * @param {?number} omv - Open Market Value in dollars.
 * @returns {{coe: string, loanCap: number}} The guessed category and the loan limit (70% up to $20,000 OMV, else 60%).
 */
export function omvToLtv(omv: number | null): {coe: string, loanCap: number} {
  const catA = (omv ?? 0) <= 20000
  return { coe: catA ? 'Cat A' : 'Cat B', loanCap: catA ? 70 : 60 }
}

/**
 * A car with its real COE category (a guess from OMV when it has none) and
 * the loan limit for its OMV.
 */
export function withCategoryAndLoan<T extends Record<string, any>>(car: T): T & { coe: string, loanCap: number } {
  const byOmv = omvToLtv(car.omv)
  const coe = car.coe === 'Cat A' || car.coe === 'Cat B' ? car.coe : byOmv.coe
  return { ...car, coe, loanCap: byOmv.loanCap }
}

// Minimum downpayment for a car at its own loanCap, rounded to cents rather
// than left as price × (1 − cap/100) — that form evaluates to
// 60000.00000000001 for a $200k car at 70%, which reads as "insufficient"
// for a downpayment of exactly the minimum. calc() and calcUsed() each
// inline this same rounding themselves (their return shape carries more
// than just this number), but every OTHER minDown check in the app —
// CarPicker's budget filter, coe-explained's demo — should call this
// instead of re-deriving the un-rounded, untoleranced version.
/**
 * Minimum downpayment for a car at a given loan cap, rounded to cents so
 * a downpayment of exactly the minimum doesn't read as insufficient due
 * to float arithmetic (e.g. 60000.00000000001).
 * @param {number} price - Car price in dollars.
 * @param {number} loanCap - Maximum loan percentage (e.g. 70 for 70%).
 * @returns {number} Minimum downpayment in dollars, rounded to cents.
 */
export function minDownFor(price: number, loanCap: number): number {
  const maxLoan = price * (loanCap / 100)
  return Math.round((price - maxLoan) * 100) / 100
}

/**
 * Net ARF: gross ARF minus VES rebate/surcharge minus EEAI (EV Early
 * Adoption Incentive, pure EVs only — see calcEEAI).
 * @param {number} omv - Open Market Value in dollars.
 * @param {number} ves - VES rebate (positive) or surcharge (negative), in dollars.
 * @param {boolean} pureEV - Whether the car qualifies for EEAI.
 * @param {Date|string|number} [registeredOn=new Date()] - Registration date, which decides whether EEAI still exists.
 * @returns {{grossArf: number, vesAmount: number, eeai: number, netArf: number, parfArf: number}} The ARF breakdown.
 *   `parfArf` is what a PARF rebate is a share of: ARF net of rebates, but without a VES
 *   surcharge, which LTA leaves out of the PARF rebate.
 */
export function calcNetARF(omv: number, ves: number, pureEV: boolean, registeredOn: Date|string|number = new Date()): {grossArf: number, vesAmount: number, eeai: number, netArf: number, parfArf: number} {
  // Gross ARF → minus VES rebate/surcharge → minus EEAI for pure EVs only
  const grossArf = calcARF(omv || 0)
  const vesAmount = (ves ?? 0)
  const afterVES = Math.max(0, grossArf - vesAmount)
  const eeai = pureEV ? calcEEAI(afterVES, registeredOn) : 0
  return {
    grossArf, vesAmount, eeai, netArf: Math.max(0, afterVES - eeai),
    parfArf: Math.max(0, grossArf - Math.max(0, vesAmount) - eeai),
  }
}

/**
 * The registration month a catalogue price was quoted for, when a car
 * carries none (`pricedFor`, 'YYYY-MM'). Every price in cars.json before
 * 2027 came from 2026 dealer lists or LTA's Car Cost Update for 2026
 * registrations, so it already counts 2026's VES and EEAI.
 */
export const CATALOGUE_DEFAULT_PRICED_FOR = '2026-12'

/** The middle of a 'YYYY-MM' month, or null if the text isn't one. */
function midMonth(ym: unknown): Date | null {
  const m = typeof ym === 'string' ? ym.match(/^(20\d\d)-(0[1-9]|1[0-2])$/) : null
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 15)) : null
}

/**
 * How much a catalogue price moves between the registration month it was
 * quoted for and `registeredOn`, because the VES rebate or surcharge and
 * the EEAI changed in between (both are date-gated). A dealer's price
 * passes these straight to the buyer: an EV quoted for 2026 costs about
 * S$10,000 more to register in 2027, when the EEAI has ended and the
 * top-band VES rebate falls to S$20,000; a C-band car pays the larger
 * 2027 surcharge. Positive means dearer now. OMV, excise and COE are left
 * as quoted.
 */
export function incentiveRepricing(car: Record<string, any>, registeredOn: Date|string|number = new Date()): number {
  const then = midMonth(car.pricedFor) ?? midMonth(CATALOGUE_DEFAULT_PRICED_FOR)!
  const now = new Date(registeredOn)
  if (!Number.isFinite(now.getTime()) || now.getTime() <= then.getTime() || !(Number(car.omv) > 0)) return 0
  const pureEV = isPureEV(car)
  const vesThen = (car.vesBand ? vesForBand(car.vesBand, then) : null) ?? car.ves ?? 0
  const vesNow = (car.vesBand ? vesForBand(car.vesBand, now) : null) ?? car.ves ?? 0
  const arfThen = calcNetARF(car.omv, vesThen, pureEV, then).netArf
  const arfNow = calcNetARF(car.omv, vesNow, pureEV, now).netArf
  return Math.round(arfNow - arfThen)
}

/**
 * A catalogue car with its price moved to `registeredOn`'s VES and EEAI
 * (see incentiveRepricing). `listPrice` keeps the quoted figure and
 * `priceAdjust` the difference, so a page can say why the two differ.
 */
export function repriceForToday<T extends Record<string, any>>(car: T, registeredOn: Date|string|number = new Date()): T & { listPrice: number, priceAdjust: number } {
  const listPrice = Number(car.price) || 0
  const priceAdjust = listPrice > 0 ? incentiveRepricing(car, registeredOn) : 0
  return { ...car, price: listPrice + priceAdjust, listPrice, priceAdjust }
}

/**
 * Resolves the COE premium to use — the live value when given, otherwise
 * the hardcoded COE_FALLBACK by the car's COE category.
 * @param {{coe: string}} car - The car record (needs its coe category).
 * @param {?number} liveCOEPremium - Live COE premium, or null/undefined to use the fallback.
 * @returns {number} COE premium in dollars.
 */
export function getCOEPremium(car: Record<string, any>, liveCOEPremium: number | null): number {
  // Use live value if available, else use hardcoded fallback
  if (liveCOEPremium !== null && liveCOEPremium !== undefined) return liveCOEPremium
  return car.coe === 'Cat A' ? COE_FALLBACK.catA : COE_FALLBACK.catB
}

/**
 * VES amount for a NEW car: from its band and today's schedule, so a
 * scheduled change (2027's amounts) applies automatically; the stored `ves`
 * is the fallback. Every new-car figure must use this one lookup, or two
 * numbers on the same screen can disagree about the car's ARF.
 */
export function newCarVes(car: Record<string, any>): number {
  return (car.vesBand ? vesForBand(car.vesBand) : null) ?? car.ves ?? 0
}

/**
 * All government-mandated costs for a car: net ARF, excise duty, COE,
 * and registration fee.
 * @param {object} car - The car record (omv, ves, coe, rateTier, type).
 * @param {?number} [liveCOEPremium=null] - Live COE premium override.
 * @returns {{grossArf: number, vesAmount: number, eeai: number, netArf: number, duty: number, regFee: number, coe: number, total: number}}
 *   The government-cost breakdown.
 */
export function calcGovtCosts(car: Record<string, any>, liveCOEPremium: number | null = null): {grossArf: number, vesAmount: number, eeai: number, netArf: number, duty: number, regFee: number, coe: number, total: number} {
  const pureEV = isPureEV(car)
  const ves = newCarVes(car)
  const { grossArf, vesAmount, eeai, netArf } = calcNetARF(car.omv, ves, pureEV)
  const duty = exciseAndGst(car.omv)
  const regFee = REGISTRATION_FEE
  const coe = getCOEPremium(car, liveCOEPremium)
  return { grossArf, vesAmount, eeai, netArf, duty, regFee, coe,
           total: car.omv + netArf + duty + regFee + coe }
}


/**
 * Estimated distributor margin: car price minus all known government
 * costs. Teslas are handled specially (their published subtotal ex-COE
 * is shown as a fraction of price, not a margin). If price is at or
 * below government costs — typically because a seeded sticker price
 * predates the current COE level — flags the estimate as unreliable
 * rather than showing a misleading S$0.
 * @param {object} car - The car record (price, omv, ves, coe, rateTier, type, subtotalExCOE).
 * @param {?number} [liveCOEPremium=null] - Live COE premium override.
 * @returns {object} gap, gapPct, isTesla, govtCosts, label, sublabel, and (non-Tesla) unreliable,
 *   or (Tesla) isSubtotal.
 */
export function calcPriceGap(car: Record<string, any>, liveCOEPremium: number | null = null): Record<string, any> {
  const isTesla = car.rateTier === 'tesla'
  const govtCosts = calcGovtCosts(car, liveCOEPremium)

  if (isTesla && car.subtotalExCOE) {
    // Tesla's vehicle subtotal (ex-COE) is their published price incl. GST.
    // It does NOT include excise duty, ARF, VES, EEAI — those are listed separately.
    // So we show it as a fraction of total car price, not as a "margin".
    const subtotalPct = (car.subtotalExCOE / car.price) * 100
    const govtPct = 100 - subtotalPct
    return {
      gap: car.subtotalExCOE, gapPct: subtotalPct, isTesla: true, govtCosts,
      label: 'Tesla vehicle price (ex-govt costs)',
      sublabel: `Tesla sells direct at a fixed global price. Vehicle subtotal ${SGD(car.subtotalExCOE)} (${subtotalPct.toFixed(0)}% of total price); the remaining ${govtPct.toFixed(0)}% is ARF, COE, duty, and registration.`,
      isSubtotal: true,
    }
  }

  // Standard distributor margin calculation.
  //
  // When the listed price is BELOW total known government costs, the margin
  // can't be estimated — it would clamp to a misleading S$0. That happens
  // because our seeded sticker prices were captured when COE was lower than
  // the ~S$129-131k figure subtracted here, so price − govtCosts goes
  // negative. Rather than show a false S$0, flag it as not-estimable and
  // point the user at the price field (a real dealer quote at today's COE
  // makes the estimate work).
  const rawGap = car.price - govtCosts.total
  const unreliable = rawGap <= 0
  const gap = Math.max(0, rawGap)
  const gapPct = (gap / car.price) * 100
  return {
    gap, gapPct, unreliable, isTesla, govtCosts,
    label: isTesla ? 'Est. price above govt costs' : 'Est. distributor margin',
    sublabel: unreliable
      ? `This car's seeded price predates the current ${SGD(govtCosts.coe)} ${car.coe} COE, so a margin can't be estimated from it. Enter your actual dealer quote above to see it.`
      : isTesla
      ? 'Tesla sells direct. No local distributor. Calculated from car price minus all known government costs.'
      : 'Estimated as car price minus OMV, ARF (net of EEAI for EVs), excise duty, GST, COE, and registration fee.',
  }
}

/**
 * Depreciation figures for a car at a given ownership year: PARF rebate,
 * COE rebate, resulting "paper value", and total/annual/monthly
 * depreciation. Returns a zeroed object if any input produces NaN (e.g. missing car fields).
 * @param {object} car - The car record (price, omv, ves, coe, rateTier, type).
 * @param {number} y - Ownership year to evaluate.
 * @param {?number} [liveCOEPremium=null] - Live COE premium override.
 * @returns {{grossArf: number, netArf: number, eeai: number, coePaid: number, parf: number, coeRebate: number, paperValue: number, totalDepr: number, annualDepr: number, monthlyDepr: number}}
 *   The depreciation breakdown.
 */
export function calcDepr(car: Record<string, any>, y: number, liveCOEPremium: number | null = null): {grossArf: number, netArf: number, eeai: number, coePaid: number, parf: number, coeRebate: number, paperValue: number, totalDepr: number, annualDepr: number, monthlyDepr: number} {
  const pureEV = isPureEV(car)
  const ves = newCarVes(car)
  const { grossArf, netArf, eeai, parfArf } = calcNetARF(car.omv, ves, pureEV)
  const coe = getCOEPremium(car, liveCOEPremium)
  // A car bought today is registered today, so it gets the current schedule
  // unless the caller pins one (car.parfRegime).
  const parf = calcPARF(parfArf, y, car.parfRegime)
  const coeR = calcCOERebate(coe, Math.max(0, 120 - y * 12))
  const paper = parf + coeR
  const totalDepr = car.price - paper
  // Safety: if any value is NaN (e.g. missing car fields), return zeroed object
  if (isNaN(totalDepr) || isNaN(parf) || isNaN(coeR)) {
    return { grossArf:0, netArf:0, eeai:0, coePaid:0, parf:0, coeRebate:0, paperValue:0,
             totalDepr:car.price||0, annualDepr:(car.price||0)/y, monthlyDepr:(car.price||0)/y/12 }
  }
  return { grossArf, netArf, eeai, coePaid:coe, parf, coeRebate:coeR, paperValue:paper,
           totalDepr, annualDepr:totalDepr/y, monthlyDepr:totalDepr/y/12 }
}

/**
 * Full affordability calculation for a car: loan sizing, monthly
 * instalment, comfort verdict (based on 80% take-home), TDSR (based on
 * gross salary plus existing debt), and a year-by-year cost-of-ownership
 * curve. Returns null on invalid inputs.
 * @param {number} salary - Gross monthly salary in dollars.
 * @param {number} down - Downpayment offered, in dollars.
 * @param {number} tenure - Loan tenure in years (1-10).
 * @param {object} car - The car record (price, loanCap, rateTier, coe, omv, ves, type).
 * @param {?object} [liveCOE=null] - Live COE premiums {catA, catB}, or null to use the fallback.
 * @param {number} [existingDebt=0] - Existing monthly debt obligations, in dollars.
 * @param {number} [mySharePct=100] - Your share (0-100) of this loan's instalment for TDSR purposes — see resolveJointSharePct(). 100 (the default) means you alone service the full instalment.
 * @returns {?object} The full affordability breakdown, or null if inputs are invalid.
 */
export function calc(salary: number, down: number, tenure: number, car: Record<string, any>, liveCOE: Record<string, any> | null = null, existingDebt: number = 0, mySharePct: number = 100): Record<string, any> | null {
  // Coerce and validate inputs — reject non-numeric, non-positive, or absurd values
  salary = Number(salary)
  down   = Number(down)
  tenure = Number(tenure)
  existingDebt = Number(existingDebt)
  if (!Number.isFinite(existingDebt) || existingDebt < 0) existingDebt = 0
  mySharePct = Number(mySharePct)
  if (!Number.isFinite(mySharePct) || mySharePct < 0 || mySharePct > 100) mySharePct = 100
  if (!car || !Number.isFinite(salary) || !Number.isFinite(down) || !Number.isFinite(tenure)) return null
  if (salary <= 0 || down < 0 || tenure < 1 || tenure > 10) return null
  if (!Number.isFinite(car.price) || car.price <= 0) return null

  const tier = RATE_TIERS.find(t => t.id === car.rateTier) ?? RATE_TIERS[0]
  const maxLoan = car.price * (car.loanCap / 100)
  const minDown = minDownFor(car.price, car.loanCap)
  // Half-a-cent tolerance: nobody can be short by less than a cent, and
  // without it a downpayment derived by float arithmetic upstream can
  // land a fraction below the minimum and read as insufficient.
  const canDown = down >= minDown - 0.005
  const loan = canDown ? Math.min(Math.max(0, car.price - down), maxLoan) : maxLoan
  const reqDown = minDown
  const months = tenure * 12
  const interest = loan * tier.rate * tenure
  const repay = loan + interest
  const monthly = repay / months
  const takeHome = salary * 0.80
  const ratio = monthly / takeHome
  const saving = loan * 0.026 * tenure - interest
  const liveCOEPremium = liveCOE ? (car.coe === 'Cat A' ? liveCOE.catA : liveCOE.catB) : null
  const deprAtTenure = calcDepr(car, tenure, liveCOEPremium)
  const totalCoo = (canDown ? down : reqDown) + repay
  const extraDown = canDown ? Math.max(0, down - reqDown) : 0
  // Generate a point for every year 1..tenure for the ownership curve
  const allYears = Array.from({length: tenure}, (_, i) => i + 1)
  const coo = allYears.map(y => {
    const d = calcDepr(car, y, liveCOEPremium)
    const lp = monthly * y * 12
    const ip = (interest / months) * y * 12
    const du = canDown ? down : reqDown
    const cashOut = du + lp
    const paperValue = d.paperValue
    const sunkCost = cashOut - paperValue  // true money gone (can be negative early on)
    return { year:y, cashOut, downUsed:du, loanPaid:lp, interestPaid:ip,
             principalPaid:lp-ip, paperValue, parfNow:d.parf,
             coeRebateNow:d.coeRebate, sunkCost }
  })
  let verdict, vc, vcText, vbg, vborder
  if (!canDown)         { verdict='Insufficient Downpayment'; vc=C.red;    vcText=C.redText;   vbg=C.redBg;    vborder=C.red }
  else if (ratio<=0.30) { verdict='Affordable';               vc=C.green;  vcText=C.greenText; vbg=C.greenBg;  vborder=C.green }
  else if (ratio<=0.45) { verdict='Stretch';                  vc=C.amber;  vcText=C.amberText; vbg=C.amberBg;  vborder=C.amber }
  else                  { verdict='Out of Range';              vc=C.red;    vcText=C.redText;   vbg=C.redBg;    vborder=C.red }

  // TDSR uses GROSS monthly income (salary), not the 80%-take-home figure
  // the comfort verdict above is based on — and counts existing debt
  // obligations on top of only YOUR share of this loan's instalment
  // (mySharePct=100 unless it's a joint loan — see resolveJointSharePct()).
  const myMonthlyShare = monthly * (mySharePct / 100)
  const tdsr = (existingDebt + myMonthlyShare) / salary
  const tdsrExceeded = tdsr > TDSR_LIMIT

  return { car, tier, loan, maxLoan, reqDown, canDown, extraDown,
           shortfall:Math.max(0, reqDown-down),
           monthly, interest, repay, takeHome, ratio, months,
           verdict, vc, vcText, vbg, vborder,
           saving, coo, totalCoo, lcPct:car.loanCap/100, deprAtTenure,
           liveCOE: liveCOE !== null, liveCOEPremium,
           salary, down, tenure, existingDebt, mySharePct, myMonthlyShare, tdsr, tdsrExceeded }
}

/**
 * Reverse-solves the maximum affordable car price, given salary,
 * downpayment, and tenure, under both the comfort limit (30% of
 * take-home) and the TDSR limit, whichever binds, for cars with a 70% loan
 * limit (OMV up to $20,000) and a 60% one (above).
 * @param {number} salary - Gross monthly salary in dollars.
 * @param {number} down - Downpayment available, in dollars.
 * @param {number} tenure - Loan tenure in years.
 * @param {number} [existingDebt=0] - Existing monthly debt obligations, in dollars.
 * @param {number} [mySharePct=100] - Your share (0-100) of the loan-to-be's instalment for TDSR purposes — see resolveJointSharePct(). 100 (the default) means you alone service the full instalment.
 * @returns {?{loan70: number, loan60: number, takeHome: number, maxMonthly: number, maxMonthlyComfort: number, maxMonthlyTdsr: number, tdsrBinding: boolean}}
 *   Affordable price ceilings for each loan limit (rounded down to the nearest $1,000), or null if inputs are invalid.
 */
export function calcCeiling(salary: number, down: number, tenure: number, existingDebt: number = 0, mySharePct: number = 100): {loan70: number, loan60: number, takeHome: number, maxMonthly: number, maxMonthlyComfort: number, maxMonthlyTdsr: number, tdsrBinding: boolean} | null {
  salary = Number(salary); down = Number(down); tenure = Number(tenure)
  existingDebt = Number(existingDebt)
  if (!Number.isFinite(existingDebt) || existingDebt < 0) existingDebt = 0
  mySharePct = Number(mySharePct)
  if (!Number.isFinite(mySharePct) || mySharePct < 0 || mySharePct > 100) mySharePct = 100
  if (!salary || salary <= 0 || !tenure || tenure < 1) return null
  const takeHome = salary * 0.80
  const maxMonthlyComfort = takeHome * 0.30
  // My TDSR budget (salary*TDSR_LIMIT - existingDebt) only has to cover MY
  // share of this loan's instalment, so the full instalment it buys can be
  // proportionally larger — divide back up by mySharePct to convert "my
  // share of the budget" into "full instalment this budget affords".
  const myTdsrBudget = Math.max(0, salary * TDSR_LIMIT - existingDebt)
  const maxMonthlyTdsr = myTdsrBudget / (mySharePct / 100)
  const maxMonthly = Math.min(maxMonthlyComfort, maxMonthlyTdsr)
  const tdsrBinding = maxMonthlyTdsr < maxMonthlyComfort
  const months = tenure * 12
  // The dearest car-loan rate, so a price under the ceiling is never rated
  // above 30% of take-home when the car turns out to be petrol.
  const rate = Math.max(...RATE_TIERS.map(t => t.rate))
  const maxLoan = maxMonthly * months / (1 + rate * tenure)
  // Two limits on price: the cash must cover the minimum downpayment, and the
  // cash plus the largest loan you can service must cover the whole price.
  // With no cash given yet, assume the smallest downpayment allowed.
  const afford = (ltv: number) => down > 0 ? Math.min(down / (1 - ltv), down + maxLoan) : maxLoan / ltv
  const afford70 = afford(0.70), afford60 = afford(0.60)
  return { loan70:Math.floor(afford70/1000)*1000, loan60:Math.floor(afford60/1000)*1000,
           takeHome, maxMonthly, maxMonthlyComfort, maxMonthlyTdsr, tdsrBinding }
}
