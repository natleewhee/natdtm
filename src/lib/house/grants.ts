// src/lib/house/grants.ts
// HDB housing grants for first-timer couples and families, so the home
// budget can count them. Pure functions, no React. Covered by grants.test.ts.
// Sources and dates: docs/statutory-sources.md, "HDB grants".

/** The most recent change to these grants: the Family and Singles grant income ceilings raised (S$16,000 and S$8,000) from 24 Aug 2026; before that, EHG raised to S$120,000 from 20 Aug 2024. */
export const HDB_GRANTS_AS_OF = '2026-08-24'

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

/**
 * EHG (Singles), for a first-timer single aged 35 or older, or a single child
 * of 35 or older buying with parents: [average monthly income up to, grant].
 * Half the family table on half the income. None above S$4,500.
 */
export const EHG_SINGLES_TABLE: ReadonlyArray<readonly [number, number]> = [
  [750, 60_000], [1_000, 55_000], [1_250, 52_500], [1_500, 47_500],
  [1_750, 45_000], [2_000, 40_000], [2_250, 35_000], [2_500, 32_500],
  [2_750, 27_500], [3_000, 25_000], [3_250, 20_000], [3_500, 15_000],
  [3_750, 12_500], [4_000, 10_000], [4_250, 5_000], [4_500, 2_500],
]

/** CPF Housing Grant (Family Grant), resale flats only, first-timer families (resale applications from 14 Feb 2023). */
export const FAMILY_GRANT = { upTo4Room: 80_000, fiveRoomPlus: 50_000, incomeCeiling: 16_000 }

/** The Singles Grant, the same grant for a first-timer single: resale flats only. */
export const SINGLES_GRANT = { upTo4Room: 40_000, fiveRoomPlus: 25_000, incomeCeiling: 8_000 }

/** Proximity Housing Grant, resale flats only, married couples and families. */
export const PROXIMITY_GRANT = { together: 30_000, near: 20_000 }

/** Proximity Housing Grant for a single citizen. */
export const PROXIMITY_GRANT_SINGLES = { together: 15_000, near: 10_000 }

export type FlatPurchase = 'bto' | 'resale'
export type FlatSize = 'upTo4Room' | 'fiveRoomPlus'
export type Proximity = 'none' | 'near' | 'together'

export type GrantInputs = {
  /** Both buyers (or the family nucleus) have never had a housing subsidy. */
  firstTimers: boolean
  /** A couple or family (default), or one single buyer aged 35 or older. */
  household?: 'family' | 'single'
  /** Average gross monthly household income over the last 12 months. */
  monthlyIncome: number
  purchase: FlatPurchase
  size?: FlatSize
  proximity?: Proximity
}

export type GrantResult = { ehg: number, family: number, proximity: number, total: number }

/** EHG for this average monthly income; 0 above the ceiling (S$9,000 families, S$4,500 singles). */
export function ehgFor(monthlyIncome: number, household: 'family' | 'single' = 'family'): number {
  const inc = Math.max(0, Number(monthlyIncome) || 0)
  for (const [upTo, grant] of household === 'single' ? EHG_SINGLES_TABLE : EHG_FAMILY_TABLE) if (inc <= upTo) return grant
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
  const single = i.household === 'single'
  const cpfGrant = single ? SINGLES_GRANT : FAMILY_GRANT
  const ehg = i.firstTimers ? ehgFor(income, single ? 'single' : 'family') : 0
  const family = i.firstTimers && resale && income <= cpfGrant.incomeCeiling
    ? (i.size === 'fiveRoomPlus' ? cpfGrant.fiveRoomPlus : cpfGrant.upTo4Room)
    : 0
  const proximity = resale && i.proximity && i.proximity !== 'none' ? (single ? PROXIMITY_GRANT_SINGLES : PROXIMITY_GRANT)[i.proximity] : 0
  return { ehg, family, proximity, total: ehg + family + proximity }
}
