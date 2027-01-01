// src/lib/retire/cpfLife.ts
// A rough CPF LIFE estimate from CPF Board's own published illustration, so
// RetireWell can say what the Retirement Account pays for life from 65.
// CPF publishes no payout formula, only a table of estimated payouts for the
// cohort turning 55 this year at the Basic, Full and Enhanced Retirement
// Sums. This reads the payout off that table, scaled to the user's cohort.
// Pure. Source: docs/statutory-sources.md, "CPF LIFE".

import { monthlyCpfInterest, prevailingFRS, CPF_FRS_BASE } from './cpf.ts'

/** CPF Board's "How much CPF payouts can I get every month?" (last updated 16 Jun 2026). */
export const CPF_LIFE_AS_OF = '2026-06-16'

/**
 * CPF LIFE Standard Plan, members turning 55 in 2026 (FRS S$220,400), male:
 * Retirement Account at 55 → estimated monthly payout from 65 and from 70.
 */
export const CPF_LIFE_TABLE_2026: ReadonlyArray<{ ra55: number, from65: number, from70: number }> = [
  { ra55: 110_200, from65: 950, from70: 1_280 },   // Basic Retirement Sum
  { ra55: 220_400, from65: 1_780, from70: 2_380 },  // Full Retirement Sum
  { ra55: 440_800, from65: 3_440, from70: 4_580 },  // Enhanced Retirement Sum
]

/** CPF's own projection in that table: S$220,400 at 55 becomes S$330,100 at 65. */
export const CPF_LIFE_RA_GROWTH_55_TO_65 = 330_100 / 220_400

export type CpfLifeEstimate = {
  /** Retirement Account set aside at 55, in that year's dollars. */
  raAt55: number
  /** The Full Retirement Sum for that cohort. */
  frs: number
  /** Calendar year the member turns 65. */
  year65: number
  /** Estimated monthly payout from 65 (Standard Plan), in that year's dollars. */
  monthlyFrom65: number
  /** The same if payouts start at 70 instead. */
  monthlyFrom70: number
}

/** Piecewise-linear read of the table through the origin; above the ERS it scales with the last step. */
function readTable(ra55In2026Terms: number, key: 'from65' | 'from70'): number {
  const t = CPF_LIFE_TABLE_2026
  const x = Math.max(0, ra55In2026Terms)
  let x0 = 0, y0 = 0
  for (const row of t) {
    if (x <= row.ra55) return y0 + (row[key] - y0) * (x - x0) / (row.ra55 - x0)
    x0 = row.ra55; y0 = row[key]
  }
  const last = t[t.length - 1]
  return last[key] * x / last.ra55
}

/**
 * Estimated CPF LIFE payout for a Retirement Account of `raAt55` set aside in
 * `year55`. The table is for the 2026 cohort; later cohorts' sums rise with
 * the FRS, so the account is read off the table in 2026 terms and the payout
 * scaled back up by the same ratio.
 */
export function estimateCpfLife(raAt55: number, year55: number): CpfLifeEstimate {
  const frs = prevailingFRS(year55)
  const scale = frs / CPF_FRS_BASE
  const ra = Math.max(0, Number(raAt55) || 0)
  return {
    raAt55: ra, frs, year65: year55 + 10,
    monthlyFrom65: Math.round(readTable(ra / scale, 'from65') * scale),
    monthlyFrom70: Math.round(readTable(ra / scale, 'from70') * scale),
  }
}

/** CPF LIFE payouts can start in any year from 65 to 70. */
export const CPF_LIFE_START_AGE_MIN = 65
export const CPF_LIFE_START_AGE_MAX = 70

/**
 * The monthly payout if CPF LIFE starts at `startAge` (65 to 70, rounded and
 * clamped), read between CPF's own from-65 and from-70 figures at a steady
 * yearly step: the table's figures rise about 6% for each year deferred.
 */
export function payoutAtStartAge(from65: number, from70: number, startAge: number): number {
  const s = Math.min(CPF_LIFE_START_AGE_MAX, Math.max(CPF_LIFE_START_AGE_MIN, Math.round(Number(startAge) || CPF_LIFE_START_AGE_MIN)))
  if (!(from65 > 0) || !(from70 > 0)) return 0
  return Math.round(from65 * Math.pow(from70 / from65, (s - CPF_LIFE_START_AGE_MIN) / (CPF_LIFE_START_AGE_MAX - CPF_LIFE_START_AGE_MIN)))
}

/**
 * The Retirement Account a projection would set aside at 55: OA + SA at 55,
 * up to the cohort's Full Retirement Sum (the default without a property
 * pledge or a top-up to the Enhanced sum). Needs the balances at 55 or, for
 * someone who stops work earlier, at retirement (grown to 55 on CPF interest
 * alone). For someone already 55 or older, `saNow` is read as their RA and
 * discounted back to 55 on CPF's own growth. Returns null past 65, when
 * payouts have already started.
 */
export function projectRaAt55(p: {
  currentAge: number, currentYear: number,
  /** OA and SA at 55, when the projection reaches 55 while working. */
  at55?: { oa: number, sa: number } | null
  /** OA and SA at retirement, when retiring before 55. */
  atRetirement?: { oa: number, sa: number, ma: number, age: number } | null
  /** Current SA (read as the Retirement Account from 55). */
  saNow?: number
}): { raAt55: number, year55: number } | null {
  const { currentAge, currentYear } = p
  if (currentAge >= 65) return null
  if (currentAge >= 55) {
    const yearsSince55 = currentAge - 55
    const raAt55 = (Number(p.saNow) || 0) / Math.pow(CPF_LIFE_RA_GROWTH_55_TO_65, yearsSince55 / 10)
    return { raAt55, year55: currentYear - Math.floor(yearsSince55) }
  }
  const year55 = currentYear + Math.ceil(55 - currentAge)
  const frs = prevailingFRS(year55)
  let total: number
  if (p.at55) total = p.at55.oa + p.at55.sa
  else if (p.atRetirement) {
    const b = { oa: p.atRetirement.oa, sa: p.atRetirement.sa, ma: p.atRetirement.ma }
    const months = Math.max(0, Math.round((55 - p.atRetirement.age) * 12))
    for (let m = 0; m < months; m++) {
      const i = monthlyCpfInterest(b, p.atRetirement.age + m / 12)
      b.oa += i.oa; b.sa += i.sa; b.ma += i.ma
    }
    total = b.oa + b.sa
  } else return null
  return { raAt55: Math.min(total, frs), year55 }
}

/**
 * CPF LIFE from OA / SA balances at retirement, for callers that have no
 * month-by-month timeline (the MyLedger scenario planner). Retiring at 55 or
 * later, `sa` is already the RA (see formRetirementAccount) and is read back
 * to 55 on CPF's own growth; retiring earlier, OA + SA are grown to 55 and
 * capped at the FRS. `committed` is what leaves the drawdown pot: the RA, or
 * the part of OA + SA that will form it, in retirement-year dollars.
 */
export function cpfLifeFromRetirementBalances(p: {
  currentAge: number, retirementAge: number, currentYear: number,
  oa: number, sa: number, ma: number,
}): { monthlyFrom65: number, committed: number } | null {
  const { currentAge, retirementAge, currentYear } = p
  const oa = Math.max(0, Number(p.oa) || 0), sa = Math.max(0, Number(p.sa) || 0)
  if (currentAge >= 65) return null
  const yearAtRetirement = currentYear + Math.round(retirementAge - currentAge)
  const ra = retirementAge >= 55
    ? projectRaAt55({ currentAge: Math.min(retirementAge, 64.99), currentYear: yearAtRetirement, saNow: sa })
    : projectRaAt55({ currentAge, currentYear, atRetirement: { oa, sa, ma: Number(p.ma) || 0, age: retirementAge } })
  if (!ra || !(ra.raAt55 > 0)) return null
  const committed = retirementAge >= 55 ? sa : Math.min(oa + sa, ra.raAt55 / Math.pow(1.04, 55 - retirementAge))
  return { monthlyFrom65: estimateCpfLife(ra.raAt55, ra.year55).monthlyFrom65, committed }
}
