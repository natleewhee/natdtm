// src/lib/house/grants.ts
// HDB housing grants for first-timer couples and families, so the home
// budget can count them. Pure functions, no React. Covered by grants.test.ts.
// Sources and dates: docs/statutory-sources.md, "HDB grants".

/** The most recent change to these grants: EHG raised to S$120,000 for resale applications from 20 Aug 2024. */
export const HDB_GRANTS_AS_OF = '2024-08-20'

/**
 * Enhanced CPF Housing Grant (EHG) for first-timer couples and families, new
 * or resale flats: [average monthly household income up to, grant]. Above
 * S$9,000 there is no EHG. HDB table of Aug 2024.
 */
export const EHG_FAMILY_TABLE: ReadonlyArray<readonly [number, number]> = [
  [1_500, 120_000], [2_000, 110_000], [2_500, 105_000], [3_000, 95_000],
  [3_500, 90_000], [4_000, 80_000], [4_500, 70_000], [5_000, 65_000],
  [5_500, 55_000], [6_000, 50_000], [6_500, 40_000], [7_000, 30_000],
  [7_500, 25_000], [8_000, 20_000], [8_500, 10_000], [9_000, 5_000],
]

/** CPF Housing Grant (Family Grant), resale flats only, first-timer families (resale applications from 14 Feb 2023). */
export const FAMILY_GRANT = { upTo4Room: 80_000, fiveRoomPlus: 50_000, incomeCeiling: 16_000 }

/** Proximity Housing Grant, resale flats only, married couples and families. */
export const PROXIMITY_GRANT = { together: 30_000, near: 20_000 }

export type FlatPurchase = 'bto' | 'resale'
export type FlatSize = 'upTo4Room' | 'fiveRoomPlus'
export type Proximity = 'none' | 'near' | 'together'

export type GrantInputs = {
  /** Both buyers (or the family nucleus) have never had a housing subsidy. */
  firstTimers: boolean
  /** Average gross monthly household income over the last 12 months. */
  monthlyIncome: number
  purchase: FlatPurchase
  size?: FlatSize
  proximity?: Proximity
}

export type GrantResult = { ehg: number, family: number, proximity: number, total: number }

/** EHG for this average monthly household income; 0 above the S$9,000 ceiling. */
export function ehgFor(monthlyIncome: number): number {
  const inc = Math.max(0, Number(monthlyIncome) || 0)
  for (const [upTo, grant] of EHG_FAMILY_TABLE) if (inc <= upTo) return grant
  return 0
}

/**
 * The HDB grants a first-timer couple or family could get. EHG needs a buyer
 * in continuous work for the 12 months before applying (not checked here);
 * the Family and Proximity grants are for resale flats only. The Proximity
 * grant does not need first-timer status.
 */
export function calcHdbGrants(i: GrantInputs): GrantResult {
  const income = Math.max(0, Number(i.monthlyIncome) || 0)
  const resale = i.purchase === 'resale'
  const ehg = i.firstTimers ? ehgFor(income) : 0
  const family = i.firstTimers && resale && income <= FAMILY_GRANT.incomeCeiling
    ? (i.size === 'fiveRoomPlus' ? FAMILY_GRANT.fiveRoomPlus : FAMILY_GRANT.upTo4Room)
    : 0
  const proximity = resale && i.proximity && i.proximity !== 'none' ? PROXIMITY_GRANT[i.proximity] : 0
  return { ehg, family, proximity, total: ehg + family + proximity }
}
