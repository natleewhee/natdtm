// src/lib/retire/calc.ts
// Single source of truth for the retirement projection: CPF accumulation,
// money-market investment accumulation, the inflation-escalated
// withdrawal target, the safe-withdrawal-rate nest-egg requirement, and a
// year-by-year depletion simulation. Pure functions — no React, no
// fetch. Covered by calc.test.js.

import { fvAnnuityFactor } from '../shared/loan.ts'
import { calcCpfAccess, type CpfAccess } from './access.ts'
import { estimateCpfLife, projectRaAt55, raFromRetirementBalance, committedRa, payoutAtStartAge, CPF_LIFE_START_AGE_MIN, CPF_LIFE_START_AGE_MAX, type CpfLifeEstimate } from './cpfLife.ts'
import {
  monthlyCpfContribution, monthlyCpfInterest, splitContribution, creditWithMaOverflow,
  formRetirementAccount, creditAfter55,
  CPF_OW_CEILING, CPF_ANNUAL_CEILING, prevailingFRS, prevailingBHS, topUpCeiling,
} from './cpf.ts'

// ─── Accumulation: now → retirement age ─────────────────────────────────
// At 55 the Retirement Account is formed as CPF does it (formRetirementAccount
// in cpf.ts: SA then OA up to the FRS) and held in the `sa` slot; after 55,
// contributions meant for a full RA go to the OA (creditAfter55). The CPF
// LIFE annuity it funds is estimated separately (cpfLife.ts), and the
// retirement target check (below) treats OA+SA as part of one combined,
// self-managed portfolio alongside investments rather than modeling CPF
// LIFE's real lifetime-annuity payout mechanics (see the-math page).
// RSTU top-ups are credited to SA throughout for the same reason
// (standing in for "SA or RA, whichever applies"), gated by the
// applicable Full Retirement Sum — which, like the Basic Healthcare Sum,
// is a cohort figure: it rises with the general schedule until you hit
// the milestone age (55 for FRS, 65 for BHS), then freezes for life.
// MediSave contributions beyond the applicable BHS overflow into SA the
// same way real CPF contributions do.
/**
 * Simulates CPF (OA/SA/MA) and investment accumulation month by month
 * from now to retirement age. Salary/bonus escalate annually, RSTU
 * top-ups are credited to SA up to the applicable (cohort-frozen) FRS,
 * MediSave overflow past the applicable (cohort-frozen) BHS spills into
 * SA, and OA can be drawn down monthly for housing. At 55 the SA becomes
 * the Retirement Account (SA then OA, up to the FRS; the rest in the OA),
 * still held as `sa`. CPF LIFE's annuity mechanics are out of scope here.
 * @param {object} inputs - Accumulation inputs: currentAge, retirementAge, currentYear,
 *   salary, salaryGrowthRate, annualBonus, startingOA, startingSA, startingMA,
 *   housingOaMonthly, housingOaMonths, rstuAmount, rstuFrequency,
 *   investmentStart, investmentMonthly, investmentReturn, and optionally
 *   frozenFRS / frozenBHS to continue a prior segment's cohort sums (used
 *   only by the scenario planner's segmented driver).
 * @returns {object} months, oaFinal/saFinal/maFinal, cpfTotalFinal, investmentFinal,
 *   rstuCappedAtAge, maCappedAtAge, bhsApplicableAtEnd, oaHousingShortfallAge,
 *   frozenFRS, frozenBHS (this run's ending cohort sums), and a yearly `timeline`.
 */
export function simulateAccumulation(inputs: Record<string, any>): Record<string, any> {
  const {
    currentAge = 0, retirementAge = 0,
    currentYear = new Date().getFullYear(),
    salary = 0, salaryGrowthRate = 0, annualBonus = 0,
    startingOA = 0, startingSA = 0, startingMA = 0,
    housingOaMonthly = 0, housingOaMonths = Infinity,
    rstuAmount = 0, rstuFrequency = 'monthly',
    investmentStart = 0, investmentMonthly = 0, investmentReturn = 0,
    // Optional continuation inputs for a segmented projection: carry a
    // prior segment's frozen cohort sums forward instead of re-deriving
    // them from this call's (later) start year. Every standalone caller
    // omits both, and `null` then reproduces the original "freeze the
    // first time age crosses 55 / 65" behaviour exactly. Used only by the
    // scenario planner's segmented driver (src/lib/ledger/scenario/project.ts).
    frozenFRS: frozenFRSIn = null, frozenBHS: frozenBHSIn = null,
  } = inputs

  const months = Math.max(0, Math.round((retirementAge - currentAge) * 12))
  const balances = { oa: Number(startingOA) || 0, sa: Number(startingSA) || 0, ma: Number(startingMA) || 0 }
  let investment = Number(investmentStart) || 0
  let currentSalary = Number(salary) || 0
  let currentBonus = Number(annualBonus) || 0
  const monthlyInvReturn = (Number(investmentReturn) || 0) / 100 / 12
  const housingMonths = Number.isFinite(housingOaMonths) ? housingOaMonths : Infinity
  const growthRate = (Number(salaryGrowthRate) || 0) / 100
  const rstuMonthlyAmount = rstuFrequency === 'annual' ? 0 : (Number(rstuAmount) || 0)
  const rstuAnnualAmount = rstuFrequency === 'annual' ? (Number(rstuAmount) || 0) : 0

  const timeline = []
  let ordinaryWagesThisYear = 0
  let rstuCappedAtAge = null
  let maCappedAtAge = null
  let oaHousingShortfallAge = null
  // Once you turn 65, your Basic Healthcare Sum locks in for life at
  // whatever the prevailing figure was that year — it doesn't keep
  // rising with the general schedule the way it did before 65. Your
  // Retirement Sum (FRS) works the same way, but locks in at 55 instead
  // (when your Retirement Account would be created) — both modeled with
  // the same freeze pattern.
  let frozenBHS = Number.isFinite(frozenBHSIn) ? Number(frozenBHSIn) : null
  let frozenFRS = Number.isFinite(frozenFRSIn) ? Number(frozenFRSIn) : null
  let bhsApplicableAtEnd = prevailingBHS(currentYear)
  // Someone past 55 already has an RA (held in `sa`); otherwise it is formed in
  // the first month at 55 (so a projection, or a segment, starting at exactly 55 forms it).
  let raFormed = currentAge > 55
  const credit = (c: {oa: number, sa: number, ma: number}, bhs: number, frs: number) =>
    raFormed ? creditAfter55(balances, c, bhs, frs) : creditWithMaOverflow(balances, c, bhs)

  for (let m = 0; m < months; m++) {
    const ageNow = currentAge + m / 12
    const yearNow = currentYear + Math.floor(m / 12)
    if (ageNow >= 65 && frozenBHS == null) frozenBHS = prevailingBHS(yearNow)
    if (ageNow >= 55 && frozenFRS == null) frozenFRS = prevailingFRS(yearNow)
    const effectiveBHS = frozenBHS ?? prevailingBHS(yearNow)
    const effectiveFRS = frozenFRS ?? prevailingFRS(yearNow)
    bhsApplicableAtEnd = effectiveBHS
    if (!raFormed && ageNow >= 55) {
      formRetirementAccount(balances, effectiveFRS)
      raFormed = true
    }

    // Salary and bonus both escalate once per year (not on month 0,
    // which uses the starting figures as given) — bonuses are typically
    // proportional to salary, so grown at the same assumed rate.
    if (m > 0 && m % 12 === 0) {
      currentSalary *= (1 + growthRate)
      currentBonus *= (1 + growthRate)
    }

    const contrib = monthlyCpfContribution(currentSalary, ageNow, yearNow)
    if (contrib.ma > Math.max(0, effectiveBHS - balances.ma) && maCappedAtAge == null) {
      maCappedAtAge = Math.round(ageNow * 10) / 10
    }
    credit(contrib, effectiveBHS, effectiveFRS)
    ordinaryWagesThisYear += Math.min(Math.max(0, currentSalary), CPF_OW_CEILING)

    // Bonus/AWS and an annual RSTU top-up are both credited once a year.
    const isYearEnd = (m + 1) % 12 === 0 || m === months - 1
    if (isYearEnd && currentBonus > 0) {
      const awCeiling = Math.max(0, CPF_ANNUAL_CEILING - ordinaryWagesThisYear)
      const bonusSubjectToCpf = Math.min(currentBonus, awCeiling)
      const bonusContrib = splitContribution(bonusSubjectToCpf, ageNow, yearNow)
      if (bonusContrib.ma > Math.max(0, effectiveBHS - balances.ma) && maCappedAtAge == null) {
        maCappedAtAge = Math.round(ageNow * 10) / 10
      }
      credit(bonusContrib, effectiveBHS, effectiveFRS)
    }
    if (isYearEnd) ordinaryWagesThisYear = 0

    if (m < housingMonths && (Number(housingOaMonthly) || 0) > 0) {
      if (balances.oa < housingOaMonthly && oaHousingShortfallAge == null) {
        oaHousingShortfallAge = Math.round(ageNow * 10) / 10
      }
      balances.oa = Math.max(0, balances.oa - housingOaMonthly)
    }

    const rstuThisMonth = rstuMonthlyAmount > 0 ? rstuMonthlyAmount : (isYearEnd ? rstuAnnualAmount : 0)
    if (rstuThisMonth > 0) {
      const room = Math.max(0, topUpCeiling(ageNow, yearNow) - balances.sa)
      const credited = Math.min(rstuThisMonth, room)
      balances.sa += credited
      if (credited < rstuThisMonth && rstuCappedAtAge == null) rstuCappedAtAge = Math.round(ageNow * 10) / 10
    }

    const interest = monthlyCpfInterest(balances, ageNow)
    balances.oa += interest.oa
    balances.sa += interest.sa
    balances.ma += interest.ma

    investment = investment * (1 + monthlyInvReturn) + (Number(investmentMonthly) || 0)

    if ((m + 1) % 12 === 0 || m === months - 1) {
      timeline.push({
        age: Math.round((currentAge + (m + 1) / 12) * 10) / 10,
        oa: balances.oa, sa: balances.sa, ma: balances.ma,
        cpfTotal: balances.oa + balances.sa + balances.ma, investment,
      })
    }
  }

  return {
    months,
    oaFinal: balances.oa, saFinal: balances.sa, maFinal: balances.ma,
    cpfTotalFinal: balances.oa + balances.sa + balances.ma,
    investmentFinal: investment,
    rstuCappedAtAge,
    maCappedAtAge, bhsApplicableAtEnd,
    oaHousingShortfallAge,
    // The frozen cohort sums this run ended on (null before the relevant
    // milestone age). A segmented driver feeds these back in as the next
    // segment's frozenFRS / frozenBHS.
    frozenFRS, frozenBHS,
    timeline,
  }
}

// Extra monthly contribution needed, from today, to have `amount` more by
// retirement — future-value-of-an-ordinary-annuity, inverted for the
// payment: C = FV × r / [(1+r)^n − 1]. Solved against your investment
// return specifically, since topping up investments is the lever you
// control most directly (CPF contributions are largely mandatory or
// RSTU-capped). null when there is nothing to close or no time to do it.
function monthlyToReach(amount: number, investmentReturn: number, months: number): number | null {
  if (!(amount > 0) || !(months > 0)) return null
  const r = (Number(investmentReturn) || 0) / 100 / 12
  return r > 0 ? amount / fvAnnuityFactor(r, months) : amount / months
}

// ─── Retirement target: how big a nest egg do you need? ─────────────────
// The classic safe-withdrawal-rate approach: withdraw a fixed % of the
// nest egg in year 1, then escalate that DOLLAR amount by inflation each
// year after — same mechanics the 3-4% "rule" is built around. Checked
// against your combined portfolio (money-market investments + CPF
// Ordinary + Special Account) rather than a separate CPF LIFE payout —
// simpler to reason about, at the cost of not modeling CPF LIFE's actual
// lifetime-annuity mechanics (see the-math page). MediSave is excluded:
// it's earmarked for healthcare premiums, not everyday withdrawals.
/**
 * Determines the required nest egg using the classic safe-withdrawal-rate
 * approach (withdraw a fixed % of the nest egg in year 1, then escalate
 * that dollar amount by inflation thereafter), checked against the
 * combined investment + CPF OA/SA portfolio (MediSave excluded, as it's
 * earmarked for healthcare). Also solves for the extra monthly
 * investment contribution, from today, needed to close any gap.
 * @param {object} inputs - Target inputs: currentAge, retirementAge,
 *   desiredMonthlyWithdrawal, inflationRate, swr, investmentReturn.
 * @param {object} accumulation - The result of {@link simulateAccumulation}.
 * @returns {object} desiredMonthlyWithdrawal, swr, yearsToRetirement,
 *   inflatedMonthlyWithdrawal, requiredNestEgg, projectedPortfolio, gap,
 *   onTrack, extraMonthlyNeeded.
 */
export function calcRetirementTarget(inputs: Record<string, any>, accumulation: Record<string, any>, cpfLife: CpfLifeResult | null = null): Record<string, any> {
  const {
    currentAge = 0, retirementAge = 0,
    desiredMonthlyWithdrawal = 0, inflationRate = 2.5, swr = 3,
    investmentReturn = 0,
  } = inputs

  const yearsToRetirement = Math.max(0, retirementAge - currentAge)
  const inflationMultiplier = Math.pow(1 + (Number(inflationRate) || 0) / 100, yearsToRetirement)
  const inflatedMonthlyWithdrawal = (Number(desiredMonthlyWithdrawal) || 0) * inflationMultiplier

  // CPF LIFE, when there is one, pays part of the withdrawal for life, so the
  // nest egg only has to cover the rest, and the Retirement Account that buys
  // it is no longer in the pot you draw down yourself.
  const cpfLifeMonthly = cpfLife ? cpfLife.valueInRetirementDollars : 0
  const netMonthlyWithdrawal = Math.max(0, inflatedMonthlyWithdrawal - cpfLifeMonthly)
  const annualWithdrawal = netMonthlyWithdrawal * 12
  const swrRate = (Number(swr) || 0) / 100
  const requiredNestEgg = swrRate > 0 ? annualWithdrawal / swrRate : null

  const projectedPortfolio = Math.max(0, (accumulation.investmentFinal || 0) + (accumulation.oaFinal || 0) + (accumulation.saFinal || 0) - (cpfLife?.committedAtRetirement ?? 0))
  const gap = requiredNestEgg != null ? requiredNestEgg - projectedPortfolio : null
  const onTrack = gap != null ? gap <= 0 : null

  const extraMonthlyNeeded = gap != null ? monthlyToReach(gap, investmentReturn, accumulation.months) : null

  return {
    desiredMonthlyWithdrawal: Number(desiredMonthlyWithdrawal) || 0,
    swr: Number(swr) || 0,
    yearsToRetirement, inflatedMonthlyWithdrawal, netMonthlyWithdrawal, cpfLifeMonthly,
    requiredNestEgg, projectedPortfolio, gap, onTrack, extraMonthlyNeeded,
  }
}

// ─── Depletion simulation ────────────────────────────────────────────────
// Given your projected combined portfolio at retirement, simulate the
// drawdown year by year: withdraw the inflation-escalated amount, grow
// the remainder at your assumed money-market return. Applying that same
// rate to the CPF portion too is a simplifying, conservative assumption —
// CPF's guaranteed rates typically run higher — see the-math page. This
// whole simulation is the more honest check than the safe-withdrawal-rate
// framing above, which assumes indefinite sustainability that a
// money-market-heavy portfolio may not actually deliver.
/**
 * Simulates portfolio drawdown year by year from retirement age: withdraw
 * the inflation-escalated amount, grow the remainder at the assumed
 * money-market return (applied to the whole balance, including the CPF
 * portion, as a simplifying and conservative assumption since CPF's
 * guaranteed rates typically run higher).
 * @param {object} inputs - retirementAge, lifeExpectancy, inflationRate, investmentReturn.
 * @param {number} startingBalance - Portfolio balance at retirement, in dollars.
 * @param {number} firstYearMonthlyWithdrawal - Monthly withdrawal in the first year, in dollars.
 * @returns {{depletedAtAge: (number|null), rows: Array<{age: number, balance: number}>, lastsToLifeExpectancy: boolean}}
 *   The age the portfolio hits zero (if it does), the year-by-year balances, and whether it lasted.
 */
export function simulateDepletion(inputs: Record<string, any>, startingBalance: number, firstYearMonthlyWithdrawal: number, income: { monthly: number, fromAge: number } | null = null): {depletedAtAge: (number|null), rows: Array<{age: number, balance: number}>, lastsToLifeExpectancy: boolean} {
  const {
    retirementAge = 0, lifeExpectancy = 90, inflationRate = 2.5, investmentReturn = 0,
  } = inputs

  let balance = Number(startingBalance) || 0
  let monthlyWithdrawal = Number(firstYearMonthlyWithdrawal) || 0
  const annualReturn = (Number(investmentReturn) || 0) / 100
  const inflation = (Number(inflationRate) || 0) / 100
  const maxYears = Math.max(0, Math.round(lifeExpectancy - retirementAge))

  const rows = []
  let depletedAtAge = null

  for (let y = 0; y < maxYears; y++) {
    // A level lifetime income (CPF LIFE) pays in from its start age, in nominal dollars.
    const paid = income && retirementAge + y >= income.fromAge ? (Number(income.monthly) || 0) * 12 : 0
    const need = Math.max(0, monthlyWithdrawal * 12 - paid)
    balance = balance * (1 + annualReturn) - need
    const age = retirementAge + y + 1
    // With nothing left to draw (income covers it all), an empty pot isn't a shortfall.
    if (balance <= 0 && need > 0 && depletedAtAge == null) {
      depletedAtAge = age
      balance = 0
    }
    rows.push({ age, balance: Math.max(0, balance) })
    monthlyWithdrawal *= (1 + inflation)
    if (depletedAtAge != null) break
  }

  return { depletedAtAge, rows, lastsToLifeExpectancy: depletedAtAge == null }
}

// ─── Orchestrator ─────────────────────────────────────────────────────────
/**
 * Orchestrates the full retirement projection: accumulation to
 * retirement age, the nest-egg target check, the post-retirement
 * depletion simulation, and whether the money can be spent when it is
 * needed (CPF is locked until 55, mostly until 65). "On track" needs both
 * a big enough nest egg and no gap before 65.
 * @param {object} inputs - Retirement inputs, including currentAge, retirementAge,
 *   lifeExpectancy, housingOaUntilAge, and every field accepted by
 *   {@link simulateAccumulation} and {@link calcRetirementTarget}. `isForeigner` stops CPF
 *   contributions: they are only made for citizens and PRs.
 * @returns {{currentAge: number, retirementAge: number, lifeExpectancy: number, accumulation: object, target: object, depletion: object, access: object}}
 *   The combined accumulation, target, depletion and CPF-access results.
 */
export type CpfLifeResult = CpfLifeEstimate & {
  /** Age payouts start: 65 to 70 (`inputs.cpfLifeStartAge`, default 65). */
  startAge: number
  /** Calendar year payouts start. */
  yearStart: number
  /** Estimated monthly payout from `startAge`, in that year's dollars. */
  monthlyAtStart: number
  /** The desired withdrawal at the start age, in that year's dollars, for comparison. */
  withdrawalAtStart: number
  /** Share of that withdrawal the Standard Plan payout would cover, 0 to 1+. */
  shareOfWithdrawal: number
  /** The OA + SA (or RA) at retirement that goes into CPF LIFE, so isn't in the drawdown pot. */
  committedAtRetirement: number
  /**
   * What the payout is worth against the withdrawal at retirement, in that
   * year's dollars: moved to the retirement year for inflation, then averaged
   * over the years it pays, because the Standard Plan doesn't rise with prices.
   */
  valueInRetirementDollars: number
}

/**
 * CPF LIFE from the chosen start age (65 to 70), estimated from CPF Board's
 * published table (see cpfLife.ts). Counted in the verdict: the money that
 * buys it leaves the drawdown pot and its payout covers part of the need.
 */
export function calcCpfLifeFor(inputs: Record<string, any>, accumulation: Record<string, any>): CpfLifeResult | null {
  const { currentAge = 0, retirementAge = 0, currentYear = new Date().getFullYear(), inflationRate = 2.5, desiredMonthlyWithdrawal = 0 } = inputs
  if (inputs.isForeigner) return null
  const tl: any[] = accumulation.timeline || []
  // Working past 55, contributions, top-ups and interest keep building the RA
  // (held in `sa`), so the payout follows what it holds when work stops, or at
  // 65 when that comes first. The same reading as MyLedger's planner.
  const at65 = retirementAge > 65 ? tl.find((t) => t.age >= 65 - 0.05) : null
  const ra = currentAge >= 55 || retirementAge > 55 ? raFromRetirementBalance({
    currentAge, currentYear, age: Math.min(65, retirementAge), sa: at65 ? at65.sa : accumulation.saFinal || 0,
  }) : projectRaAt55({
    currentAge, currentYear,
    atRetirement: currentAge < 55
      ? { oa: accumulation.oaFinal || 0, sa: accumulation.saFinal || 0, ma: accumulation.maFinal || 0, age: retirementAge }
      : null,
  })
  if (!ra || !(ra.raAt55 > 0)) return null
  const est = estimateCpfLife(ra.raAt55, ra.year55)
  const startAge = Math.min(CPF_LIFE_START_AGE_MAX, Math.max(CPF_LIFE_START_AGE_MIN, Math.round(Number(inputs.cpfLifeStartAge) || CPF_LIFE_START_AGE_MIN)))
  const monthlyAtStart = payoutAtStartAge(est.monthlyFrom65, est.monthlyFrom70, startAge)
  const infl = 1 + (Number(inflationRate) || 0) / 100
  const withdrawalAtStart = (Number(desiredMonthlyWithdrawal) || 0) * Math.pow(infl, Math.max(0, startAge - currentAge))

  // Retiring after 55, the RA (held in `sa`) is what CPF LIFE is bought
  // with. Retiring by 55, the part of OA + SA that will form it at 55, taken
  // back to retirement on the RA's 4%.
  const oaSa = (accumulation.oaFinal || 0) + (accumulation.saFinal || 0)
  const committedAtRetirement = retirementAge > 55 || currentAge >= 55
    ? Math.min(oaSa, committedRa(accumulation.saFinal || 0, at65?.sa, retirementAge, startAge))
    : Math.min(oaSa, ra.raAt55 / Math.pow(1.04, 55 - retirementAge))

  // The payout in retirement-year dollars, then its average real value over the
  // years it pays (from the start age or retirement, whichever is later, to
  // the plan-until age).
  const lifeExpectancy = Number(inputs.lifeExpectancy) || 90
  const paysFrom = Math.max(startAge, retirementAge)
  const inRetirementDollars = monthlyAtStart / Math.pow(infl, Math.max(0, startAge - retirementAge))
  const years = Math.max(1, Math.round(lifeExpectancy - paysFrom))
  let avg = 0
  for (let t = 0; t < years; t++) avg += 1 / Math.pow(infl, t)
  avg /= years
  // Starting after retirement: it also covers fewer years of the plan.
  const share = retirementAge < startAge ? Math.max(0, lifeExpectancy - startAge) / Math.max(1, lifeExpectancy - retirementAge) : 1
  return {
    ...est, startAge, yearStart: ra.year55 + (startAge - 55), monthlyAtStart,
    withdrawalAtStart, shareOfWithdrawal: withdrawalAtStart > 0 ? monthlyAtStart / withdrawalAtStart : 0,
    committedAtRetirement, valueInRetirementDollars: inRetirementDollars * avg * share,
  }
}

export function calcRetirement(inputs: Record<string, any>): {currentAge: number, retirementAge: number, lifeExpectancy: number, accumulation: Record<string, any>, target: Record<string, any>, depletion: Record<string, any>, access: CpfAccess, cpfLife: CpfLifeResult | null} {
  const {
    currentAge = 0, retirementAge = 0, lifeExpectancy = 90,
    housingOaUntilAge = null,
  } = inputs

  const housingOaMonths = housingOaUntilAge != null
    ? Math.max(0, Math.round((housingOaUntilAge - currentAge) * 12))
    : Infinity

  const contributions = inputs.isForeigner ? { salary: 0, annualBonus: 0, rstuAmount: 0 } : {}
  const accumulation = simulateAccumulation({ ...inputs, ...contributions, housingOaMonths })
  const cpfLife = calcCpfLifeFor(inputs, accumulation)
  const target = calcRetirementTarget(inputs, accumulation, cpfLife)
  const depletion = simulateDepletion(
    { retirementAge, lifeExpectancy, inflationRate: inputs.inflationRate, investmentReturn: inputs.investmentReturn },
    target.projectedPortfolio,
    target.inflatedMonthlyWithdrawal,
    cpfLife ? { monthly: cpfLife.monthlyAtStart, fromAge: cpfLife.startAge } : null,
  )

  const access = calcCpfAccess(
    {
      retirementAge, lifeExpectancy, inflationRate: inputs.inflationRate, investmentReturn: inputs.investmentReturn,
      retirementYear: (inputs.currentYear ?? new Date().getFullYear()) + Math.floor(target.yearsToRetirement),
    },
    accumulation, target.inflatedMonthlyWithdrawal,
  )
  if (access.shortfallAge != null && target.onTrack != null) {
    target.onTrack = false
    target.extraMonthlyNeeded = monthlyToReach(Math.max(target.gap ?? 0, access.extraAtRetirement), inputs.investmentReturn, accumulation.months)
  }

  return {
    currentAge, retirementAge, lifeExpectancy,
    accumulation, target, depletion, access, cpfLife,
  }
}
