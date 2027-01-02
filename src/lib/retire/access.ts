// src/lib/retire/access.ts
// When can you actually spend your CPF? The nest-egg check in calc.ts adds
// OA + SA to your investments whatever age you retire at, but CPF can't be
// touched before 55, and from 55 to 65 only what is left after setting aside
// the Full Retirement Sum can be withdrawn. Someone retiring at 45 can have
// "enough" on paper and still run out of money at 57. This module walks the
// years from retirement to 65 on spendable money only. Pure.
//
// Rules: CPF Board, recorded in docs/statutory-sources.md.
import { monthlyCpfInterest, prevailingFRS } from './cpf.ts'

export const CPF_ACCESS_AS_OF = '2026-01-01'
/** Age from which CPF above the Full Retirement Sum can be withdrawn. */
export const CPF_WITHDRAWAL_AGE = 55
/** Payout eligibility age: Retirement Account savings start paying out. */
export const CPF_PAYOUT_AGE = 65
/** Withdrawable from 55 even without the Full Retirement Sum. */
export const CPF_MIN_WITHDRAWAL = 5_000

export type CpfAccess = {
  /** First age, up to 65, at which spendable money runs out; null when it lasts. */
  shortfallAge: number | null
  /** Extra investments needed at retirement to reach 65 without running out. */
  extraAtRetirement: number
  /** Investments plus any CPF that can be withdrawn on the day you retire. */
  spendableAtRetirement: number
  /** OA + SA that can't be withdrawn on the day you retire. */
  lockedAtRetirement: number
}

/** How much of an OA + SA(RA) total can be withdrawn from 55, given the Full Retirement Sum. */
export function withdrawableAt55(oaPlusSa: number, frs: number): number {
  return Math.min(oaPlusSa, Math.max(CPF_MIN_WITHDRAWAL, oaPlusSa - frs))
}

/**
 * How much can be withdrawn once the Retirement Account exists (after 55). What
 * the RA holds stays there, its interest and top-ups too, until payouts start;
 * the OA is free once the RA holds the Full Retirement Sum.
 */
export function withdrawableAfter55(oa: number, ra: number, frs: number): number {
  return Math.min(oa, Math.max(CPF_MIN_WITHDRAWAL, oa - Math.max(0, frs - ra)))
}

/**
 * Walks from retirement to 65 on money that can really be spent. Uses the
 * same yearly step as simulateDepletion (grow, then withdraw; withdrawals
 * escalate with inflation) so the two checks are comparable.
 * @param inputs - retirementAge, lifeExpectancy, inflationRate, investmentReturn and
 *   retirementYear (the calendar year of retirement, which sets the FRS cohort).
 * @param accumulation - simulateAccumulation's result at retirement.
 * @param firstYearMonthlyWithdrawal - Year-1 monthly withdrawal, in that year's dollars.
 */
export function calcCpfAccess(inputs: Record<string, any>, accumulation: Record<string, any>, firstYearMonthlyWithdrawal: number): CpfAccess {
  const { retirementAge = 0, lifeExpectancy = 90, inflationRate = 2.5, investmentReturn = 0, retirementYear = new Date().getFullYear() } = inputs
  const growth = 1 + (Number(investmentReturn) || 0) / 100
  const inflation = 1 + (Number(inflationRate) || 0) / 100
  const cpf = { oa: accumulation.oaFinal || 0, sa: accumulation.saFinal || 0, ma: accumulation.maFinal || 0 }
  const investments = accumulation.investmentFinal || 0

  if (retirementAge >= CPF_PAYOUT_AGE) {
    return { shortfallAge: null, extraAtRetirement: 0, spendableAtRetirement: investments + cpf.oa + cpf.sa, lockedAtRetirement: 0 }
  }

  const release = (age: number, year: number) => {
    const frs = accumulation.frozenFRS ?? prevailingFRS(year - Math.max(0, Math.floor(age - CPF_WITHDRAWAL_AGE)))
    return retirementAge > CPF_WITHDRAWAL_AGE ? withdrawableAfter55(cpf.oa, cpf.sa, frs) : withdrawableAt55(cpf.oa + cpf.sa, frs)
  }
  let released = retirementAge >= CPF_WITHDRAWAL_AGE
  const atOnce = released ? release(retirementAge, retirementYear) : 0
  const spendableAtRetirement = investments + atOnce
  const lockedAtRetirement = cpf.oa + cpf.sa - atOnce

  // `pool` is allowed to go negative: the deepest shortfall, discounted back
  // to retirement, is exactly the extra investment that would have covered it.
  let pool = spendableAtRetirement
  let withdrawal = (Number(firstYearMonthlyWithdrawal) || 0) * 12
  let shortfallAge: number | null = null
  let extraAtRetirement = 0
  const years = Math.max(0, Math.ceil(Math.min(CPF_PAYOUT_AGE, lifeExpectancy) - retirementAge))
  for (let y = 0; y < years; y++) {
    const age = retirementAge + y
    if (!released && age >= CPF_WITHDRAWAL_AGE) {
      pool += release(age, retirementYear + y)
      released = true
    }
    pool = pool * growth - withdrawal
    if (pool < 0) {
      shortfallAge ??= age + 1
      extraAtRetirement = Math.max(extraAtRetirement, -pool / Math.pow(growth, y + 1))
    }
    withdrawal *= inflation
    if (!released) {
      for (let m = 0; m < 12; m++) {
        const i = monthlyCpfInterest(cpf, age + m / 12)
        cpf.oa += i.oa; cpf.sa += i.sa; cpf.ma += i.ma
      }
    }
  }
  return { shortfallAge, extraAtRetirement, spendableAtRetirement, lockedAtRetirement }
}
