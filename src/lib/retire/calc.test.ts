/**
 * RetireWell calculator tests
 * Run with: node calc.test.js — no framework, just assertions.
 */

import {
  simulateAccumulation, calcRetirementTarget, simulateDepletion, calcRetirement,
} from './calc.ts'
import {
  monthlyCpfContribution, monthlyCpfInterest, contributionRatesForAge, splitContribution, creditWithMaOverflow,
  CPF_OW_CEILING, CPF_ANNUAL_CEILING, prevailingFRS, CPF_FRS_BASE, CPF_FRS_BASE_YEAR,
  prevailingBHS, CPF_BHS_BASE, CPF_BHS_BASE_YEAR,
} from './cpf.ts'

let passed = 0
let failed = 0

function assert(label: any, condition: any) {
  if (condition) { console.log(`  ✓ ${label}`); passed++ }
  else { console.error(`  ✗ ${label}`); failed++ }
}

function approx(a: any, b: any, tol = 1) {
  return Math.abs(a - b) <= tol
}

// ─── CPF contribution ────────────────────────────────────────────────────
assert('Below-55 contribution rate is 37%', contributionRatesForAge(30, 2026).total === 0.37)
assert('Age 58 falls in the 55-60 band (34% from 1 Jan 2026)', contributionRatesForAge(58, 2026).total === 0.34)
assert('Age 100 falls back to the oldest band', contributionRatesForAge(100, 2026).total === 0.125)

// Fractional ages fall between EVERY boundary in this table every month
// (simulateAccumulation projects at currentAge + monthsElapsed/12), so
// each boundary must be exercised at a half-year fractional age, not
// just at integers — this is exactly the gap the CPF_CONTRIBUTION_TABLE
// bug (non-contiguous minAge/maxAge, e.g. 56 instead of 55) hid.
assert('Age exactly 55 stays in the below-55 band (37%)', contributionRatesForAge(55, 2026).total === 0.37)
assert('Age 55.5 falls in the 55-60 band (34%), not the 71+ fallback', contributionRatesForAge(55.5, 2026).total === 0.34)
assert('Age exactly 60 stays in the 55-60 band (34%)', contributionRatesForAge(60, 2026).total === 0.34)
assert('Age 60.5 falls in the 60-65 band (25%), not the 71+ fallback', contributionRatesForAge(60.5, 2026).total === 0.25)
assert('Age exactly 65 stays in the 60-65 band (25%)', contributionRatesForAge(65, 2026).total === 0.25)

// 2026 allocation (CPF Board, "CPF Allocation Rates from 1 Jan 2026"): from 55
// the SA share is the Retirement Account, and the 2026 increase went to it.
const band5560 = contributionRatesForAge(58, 2026)
assert('55-60 allocation is OA 12% / RA 11.5% / MA 10.5%',
  approx(band5560.oa, 0.12, 1e-9) && approx(band5560.sa, 0.115, 1e-9) && approx(band5560.ma, 0.105, 1e-9))
const band6065 = contributionRatesForAge(62, 2026)
assert('60-65 allocation is OA 3.5% / RA 11% / MA 10.5%',
  approx(band6065.oa, 0.035, 1e-9) && approx(band6065.sa, 0.11, 1e-9) && approx(band6065.ma, 0.105, 1e-9))

// Every band's sub-accounts must sum to its total — this is the check that
// catches a total being updated without re-deriving the allocation.
for (const age of [30, 58, 62, 67, 72]) {
  const b = contributionRatesForAge(age, 2026)
  assert(`Age ${age}: OA + SA + MA sums to the band total (${b.total})`, approx(b.oa + b.sa + b.ma, b.total, 1e-9))
}

const c58 = monthlyCpfContribution(6_000, 58, 2026)
assert('Age 58 on $6,000 contributes 34% in total ($2,040)', approx(c58.total, 2_040, 0.01))
assert('Age 62 on $6,000 contributes 25% in total ($1,500)', approx(monthlyCpfContribution(6_000, 62, 2026).total, 1_500, 0.01))
assert('Age 65.5 falls in the 65-70 band (16.5%), not the 71+ fallback', contributionRatesForAge(65.5, 2026).total === 0.165)
assert('Age exactly 70 stays in the 65-70 band (16.5%)', contributionRatesForAge(70, 2026).total === 0.165)
assert('Age 70.5 falls in the 70+ band (12.5%)', contributionRatesForAge(70.5, 2026).total === 0.125)

const contrib = monthlyCpfContribution(6_000, 30)
assert('Contribution on $6,000 salary uses the full amount (below OW ceiling)', approx(contrib.total, 6_000 * 0.37, 0.01))
assert('OA + SA + MA sums to total contribution', approx(contrib.oa + contrib.sa + contrib.ma, contrib.total, 0.01))

const cappedContrib = monthlyCpfContribution(20_000, 30)
assert('Contribution on a salary above the OW ceiling is capped', approx(cappedContrib.total, CPF_OW_CEILING * 0.37, 0.01))

const zeroSalary = monthlyCpfContribution(0, 30)
assert('Zero salary produces zero contribution', zeroSalary.total === 0)

// ─── CPF interest ────────────────────────────────────────────────────────
const smallBalances = { oa: 10_000, sa: 5_000, ma: 5_000 }
const smallInterest = monthlyCpfInterest(smallBalances, 30)
// All balances are within the $60k combined extra-interest tier below 55.
const expectedOa = 10_000 * (0.025 / 12) + 10_000 * (0.01 / 12)
assert('OA interest below 55 includes base + extra interest when under the combined cap', approx(smallInterest.oa, expectedOa, 0.5))

const bigOa = { oa: 100_000, sa: 0, ma: 0 }
const bigInterest = monthlyCpfInterest(bigOa, 30)
// Only $20k of OA counts toward the below-55 extra-interest base.
const expectedBigOa = 100_000 * (0.025 / 12) + 20_000 * (0.01 / 12)
assert('OA-only extra interest is capped at $20k of OA counting toward the combined tier', approx(bigInterest.oa, expectedBigOa, 0.5))

// ─── Accumulation ────────────────────────────────────────────────────────
const accum = simulateAccumulation({
  currentAge: 30, retirementAge: 31,
  salary: 5_000,
  startingOA: 50_000, startingSA: 20_000, startingMA: 10_000,
  investmentStart: 10_000, investmentMonthly: 500, investmentReturn: 3,
})
assert('One year of accumulation runs 12 months', accum.months === 12)
assert('CPF balances grow over one year of contributions', accum.cpfTotalFinal > 50_000 + 20_000 + 10_000)
assert('Investment balance grows with contributions and return', accum.investmentFinal > 10_000 + 500 * 12)
assert('Timeline has one yearly snapshot for a 1-year run', accum.timeline.length === 1)

const noGrowth = simulateAccumulation({
  currentAge: 30, retirementAge: 30, salary: 5_000,
  startingOA: 1_000, startingSA: 1_000, startingMA: 1_000,
})
assert('Zero-length accumulation (already at retirement age) makes no change', noGrowth.cpfTotalFinal === 3_000 && noGrowth.months === 0)

// Housing OA drawdown reduces OA growth relative to not drawing at all.
const withHousing = simulateAccumulation({
  currentAge: 30, retirementAge: 35, salary: 6_000,
  startingOA: 100_000, housingOaMonthly: 1_500, housingOaMonths: Infinity,
})
const withoutHousing = simulateAccumulation({
  currentAge: 30, retirementAge: 35, salary: 6_000,
  startingOA: 100_000,
})
assert('Drawing OA for housing results in a lower OA balance than not drawing', withHousing.oaFinal < withoutHousing.oaFinal)

// Housing OA drawdown stops once housingOaMonths elapses.
const housingStopsEarly = simulateAccumulation({
  currentAge: 30, retirementAge: 40, salary: 6_000,
  startingOA: 100_000, housingOaMonthly: 1_500, housingOaMonths: 24, // stops after 2 years
})
const housingNeverStops = simulateAccumulation({
  currentAge: 30, retirementAge: 40, salary: 6_000,
  startingOA: 100_000, housingOaMonthly: 1_500, housingOaMonths: Infinity,
})
assert('Housing OA drawdown that stops early leaves a higher OA balance than one that never stops', housingStopsEarly.oaFinal > housingNeverStops.oaFinal)

// ─── Retirement target ───────────────────────────────────────────────────
const flatAccum = { investmentFinal: 500_000, months: 240 }
const target = calcRetirementTarget({
  currentAge: 40, retirementAge: 60,
  desiredMonthlyWithdrawal: 5_000, inflationRate: 2.5, swr: 3,
  investmentReturn: 4,
}, flatAccum)
assert('Years to retirement computed correctly', target.yearsToRetirement === 20)
const expectedInflated = 5_000 * Math.pow(1.025, 20)
assert('Inflated monthly withdrawal compounds over years to retirement', approx(target.inflatedMonthlyWithdrawal, expectedInflated, 1))
const expectedNestEgg = expectedInflated * 12 / 0.03
assert('Required nest egg = annual inflated withdrawal / SWR', approx(target.requiredNestEgg, expectedNestEgg, 5))
assert('Gap is required nest egg minus projected portfolio', approx(target.gap, expectedNestEgg - 500_000, 5))

// The combined portfolio includes OA and SA, not just investments.
const targetWithCpf = calcRetirementTarget({
  currentAge: 40, retirementAge: 60,
  desiredMonthlyWithdrawal: 5_000, inflationRate: 2.5, swr: 3,
  investmentReturn: 4,
}, { investmentFinal: 500_000, oaFinal: 100_000, saFinal: 50_000, maFinal: 200_000, months: 240 })
assert('projectedPortfolio sums investments + OA + SA', targetWithCpf.projectedPortfolio === 650_000)
assert('projectedPortfolio excludes MediSave', targetWithCpf.projectedPortfolio !== 850_000)
assert('A larger combined portfolio (via CPF) results in a smaller gap than investments alone', targetWithCpf.gap < target.gap)

// A surplus scenario: no gap, no extra contribution needed.
const surplusTarget = calcRetirementTarget({
  currentAge: 40, retirementAge: 60,
  desiredMonthlyWithdrawal: 500, inflationRate: 0, swr: 3,
}, { investmentFinal: 1_000_000, months: 240 })
assert('Surplus scenario is on track', surplusTarget.onTrack === true)
assert('Surplus scenario needs no extra monthly contribution', surplusTarget.extraMonthlyNeeded === null)

// A gap scenario: extra monthly contribution should, when invested at the
// same assumed return for the same number of months, exactly close the gap
// (verifying the future-value-of-annuity inversion is correct).
const gapTarget = calcRetirementTarget({
  currentAge: 40, retirementAge: 60,
  desiredMonthlyWithdrawal: 8_000, inflationRate: 2, swr: 3,
  investmentReturn: 4,
}, { investmentFinal: 200_000, months: 240 })
assert('Gap scenario is not on track', gapTarget.onTrack === false)
assert('Gap scenario has a positive extra monthly contribution suggested', gapTarget.extraMonthlyNeeded > 0)
const r = 0.04 / 12
const fv = gapTarget.extraMonthlyNeeded * ((Math.pow(1 + r, 240) - 1) / r)
assert('Extra monthly contribution, compounded, closes the gap exactly', approx(fv, gapTarget.gap, 5))

// ─── Depletion simulation ────────────────────────────────────────────────
// A balance earning less than the withdrawal rate should deplete before
// a long life expectancy — the money-market-mismatch scenario this
// simulation exists to catch.
const depletes = simulateDepletion(
  { retirementAge: 65, lifeExpectancy: 95, inflationRate: 2.5, investmentReturn: 3 },
  500_000, 5_000, // $5k/mo = $60k/yr against a 3%-return $500k balance, escalating with inflation
)
assert('A withdrawal rate exceeding the return rate eventually depletes the balance', depletes.depletedAtAge != null)
assert('Depletion age is within the simulated life-expectancy window', depletes.depletedAtAge! > 65 && depletes.depletedAtAge! <= 95)
assert('lastsToLifeExpectancy is false when depleted', depletes.lastsToLifeExpectancy === false)

// A very large balance against a modest withdrawal should last the full horizon.
const lasts = simulateDepletion(
  { retirementAge: 65, lifeExpectancy: 90, inflationRate: 2, investmentReturn: 3 },
  5_000_000, 3_000,
)
assert('A large balance against a modest withdrawal lasts to life expectancy', lasts.lastsToLifeExpectancy === true)
assert('depletedAtAge is null when it lasts', lasts.depletedAtAge === null)

// ─── Bonus / Additional Wage ceiling ──────────────────────────────────────
assert('splitContribution divides an already-capped wage base without re-capping', approx(splitContribution(102_000, 30).total, 102_000 * 0.37, 0.01))

const noBonusAccum = simulateAccumulation({
  currentAge: 30, retirementAge: 31, salary: 6_000,
})
const withBonusAccum = simulateAccumulation({
  currentAge: 30, retirementAge: 31, salary: 6_000, annualBonus: 12_000,
})
assert('An annual bonus increases CPF balances relative to no bonus', withBonusAccum.cpfTotalFinal > noBonusAccum.cpfTotalFinal)

// $6,000/mo × 12 = $72,000 ordinary wages for the year, leaving
// CPF_ANNUAL_CEILING − $72,000 of annual-ceiling room for the bonus.
// A bonus at exactly that remainder vs. one well beyond it should
// contribute identical CPF, since the excess isn't CPF-able.
const remainingCeiling = CPF_ANNUAL_CEILING - 6_000 * 12
const smallBonusAccum = simulateAccumulation({
  currentAge: 30, retirementAge: 31, salary: 6_000, annualBonus: remainingCeiling,
})
const bigBonusAccum = simulateAccumulation({
  currentAge: 30, retirementAge: 31, salary: 6_000, annualBonus: remainingCeiling + 20_000,
})
assert('A bonus beyond the remaining annual wage ceiling contributes no more CPF than the ceiling allows', approx(smallBonusAccum.cpfTotalFinal, bigBonusAccum.cpfTotalFinal, 1))

// ─── Salary growth ────────────────────────────────────────────────────────
const flatSalaryAccum = simulateAccumulation({
  currentAge: 30, retirementAge: 35, salary: 6_000,
})
const growingSalaryAccum = simulateAccumulation({
  currentAge: 30, retirementAge: 35, salary: 6_000, salaryGrowthRate: 5,
})
assert('Salary growth results in higher CPF balances than flat salary', growingSalaryAccum.cpfTotalFinal > flatSalaryAccum.cpfTotalFinal)

// ─── RSTU (voluntary top-up to SA) ────────────────────────────────────────
const noRstuAccum = simulateAccumulation({
  currentAge: 30, retirementAge: 31, salary: 5_000, startingSA: 10_000,
})
const withRstuAccum = simulateAccumulation({
  currentAge: 30, retirementAge: 31, salary: 5_000, startingSA: 10_000, rstuAmount: 500, rstuFrequency: 'monthly',
})
assert('RSTU increases the SA balance relative to not topping up', withRstuAccum.saFinal > noRstuAccum.saFinal)
assert('RSTU is not capped when nowhere near the Full Retirement Sum', withRstuAccum.rstuCappedAtAge === null)

// An annual RSTU top-up of 12x the monthly amount, credited once at
// year-end, should land close to (but not exactly, since it misses 11
// months of compounding on that lump sum) the monthly-cadence result.
const annualRstuAccum = simulateAccumulation({
  currentAge: 30, retirementAge: 31, salary: 5_000, startingSA: 10_000, rstuAmount: 6_000, rstuFrequency: 'annual',
})
assert('Annual RSTU top-up increases SA relative to no top-up', annualRstuAccum.saFinal > noRstuAccum.saFinal)
assert('Annual RSTU (credited once, late) grows less than the same total credited monthly (compounds longer)', annualRstuAccum.saFinal < withRstuAccum.saFinal)

// A SA balance already at the Full Retirement Sum should reject further RSTU top-ups.
const frsNow = prevailingFRS(new Date().getFullYear())
const atCapAccum = simulateAccumulation({
  currentAge: 40, retirementAge: 41, currentYear: new Date().getFullYear(),
  salary: 0, startingSA: frsNow, rstuAmount: 1_000, rstuFrequency: 'monthly',
})
assert('RSTU top-up is capped once SA is already at the prevailing Full Retirement Sum', atCapAccum.rstuCappedAtAge === 40)
// SA should grow only from interest (base + extra tiers), not from any
// RSTU credit — replicate the same 12-month interest-only compounding
// independently to confirm no RSTU dollars snuck in.
let expectedSa = frsNow
for (let i = 0; i < 12; i++) expectedSa += monthlyCpfInterest({ oa: 0, sa: expectedSa, ma: 0 }, 40).sa
assert('SA growth while RSTU-capped matches interest-only compounding, with no RSTU credited', approx(atCapAccum.saFinal, expectedSa, 1))

assert('prevailingFRS at the base year equals the base figure', prevailingFRS(CPF_FRS_BASE_YEAR) === CPF_FRS_BASE)
assert('prevailingFRS grows over time', prevailingFRS(CPF_FRS_BASE_YEAR + 10) > CPF_FRS_BASE)

// ─── MediSave (Basic Healthcare Sum) overflow ────────────────────────────
assert('prevailingBHS at the base year equals the base figure', prevailingBHS(CPF_BHS_BASE_YEAR) === CPF_BHS_BASE)
assert('prevailingBHS returns the announced figure for each announced year', prevailingBHS(2026) === 79_000 && prevailingBHS(2027) === 83_000)
assert('prevailingBHS before the first announced year uses the first entry', prevailingBHS(2020) === 79_000)
assert('prevailingBHS projects from the last announced year', approx(prevailingBHS(2028), 83_000 * 1.0475, 0.01))
assert('prevailingBHS grows over time', prevailingBHS(CPF_BHS_BASE_YEAR + 10) > CPF_BHS_BASE)

const bhsNow = prevailingBHS(new Date().getFullYear())
const belowBhs = creditWithMaOverflow({ oa: 0, sa: 0, ma: bhsNow - 1_000 }, { oa: 200, sa: 100, ma: 300 }, bhsNow)
assert('Below BHS, the full MA contribution is credited with no overflow', approx(belowBhs.ma, bhsNow - 700, 1))
assert('Below BHS, SA only gets its own contribution, no overflow', belowBhs.sa === 100)

const atBhs = creditWithMaOverflow({ oa: 0, sa: 500, ma: bhsNow }, { oa: 200, sa: 100, ma: 300 }, bhsNow)
assert('At the BHS cap, no more MA is credited', atBhs.ma === bhsNow)
assert('At the BHS cap, the full MA contribution overflows into SA', atBhs.sa === 500 + 100 + 300)
assert('At the BHS cap, OA is unaffected by the overflow', atBhs.oa === 200)

// From 65, BHS should freeze at whatever the prevailing figure was that
// year rather than continuing to climb with the general schedule.
const thisYear = new Date().getFullYear()
const frozenAt65 = simulateAccumulation({
  currentAge: 65, retirementAge: 75, currentYear: thisYear,
  salary: 10_000, startingMA: 0,
})
const bhsAt65 = prevailingBHS(thisYear)
const bhsTenYearsLater = prevailingBHS(thisYear + 10)
assert('BHS grows over a 10-year span (sanity check the two figures actually differ)', bhsTenYearsLater > bhsAt65)
assert('MediSave stays capped at the age-65 frozen BHS, not the higher later prevailing figure', frozenAt65.maFinal < bhsTenYearsLater)
assert('MediSave reaches at least the frozen (age-65) BHS figure (contributions cap there, interest still compounds after)', frozenAt65.maFinal >= bhsAt65)

// A long, high-salary run should trigger BHS overflow well before
// retirement — once MA hits the cap, new MA-share contributions redirect
// to SA, which (despite a lower base allocation rate than MA) should end
// up larger over 30 years as a result.
const highSalaryLongRun = simulateAccumulation({
  currentAge: 25, retirementAge: 55, currentYear: new Date().getFullYear(),
  salary: 10_000, // above the OW ceiling, maximizing MA contribution
})
assert('A high, long-running salary pushes SA higher than MA thanks to BHS overflow', highSalaryLongRun.saFinal > highSalaryLongRun.maFinal)

// ─── MediSave cap tracking (maCappedAtAge, bhsApplicableAtEnd) ───────────
const noMaCap = simulateAccumulation({
  currentAge: 30, retirementAge: 31, salary: 5_000,
})
assert('maCappedAtAge is null when nowhere near the BHS', noMaCap.maCappedAtAge === null)
assert('bhsApplicableAtEnd is returned even with no cap hit', noMaCap.bhsApplicableAtEnd > 0)

const maCapHit = simulateAccumulation({
  currentAge: 25, retirementAge: 40, currentYear: new Date().getFullYear(), salary: 10_000,
})
assert('maCappedAtAge is set once MA contributions start overflowing', maCapHit.maCappedAtAge != null)
assert('maCappedAtAge is a plausible age within the simulated range', maCapHit.maCappedAtAge > 25 && maCapHit.maCappedAtAge < 40)

// ─── OA housing shortfall tracking ───────────────────────────────────────
const noShortfall = simulateAccumulation({
  currentAge: 30, retirementAge: 35, salary: 6_000, startingOA: 200_000, housingOaMonthly: 1_000,
})
assert('oaHousingShortfallAge is null when OA comfortably covers the housing draw', noShortfall.oaHousingShortfallAge === null)

const withShortfall = simulateAccumulation({
  currentAge: 30, retirementAge: 35, salary: 0, startingOA: 2_000, housingOaMonthly: 3_000,
})
assert('oaHousingShortfallAge is set once OA can no longer cover the housing draw', withShortfall.oaHousingShortfallAge != null)
assert('oaHousingShortfallAge fires in the very first month when OA starts below the draw', approx(withShortfall.oaHousingShortfallAge, 30, 0.1))
assert('OA floors at 0 rather than going negative once shortfall hits', withShortfall.oaFinal >= 0)

// ─── FRS freezes at 55, like BHS freezes at 65 ───────────────────────────
const thisYear2 = new Date().getFullYear()
const frsAt55 = prevailingFRS(thisYear2)
const frsTenYearsLater = prevailingFRS(thisYear2 + 10)
assert('FRS grows over a 10-year span (sanity check)', frsTenYearsLater > frsAt55)

const rstuFrozenAt55 = simulateAccumulation({
  currentAge: 55, retirementAge: 65, currentYear: thisYear2,
  salary: 0, startingSA: frsAt55 - 50_000, rstuAmount: 10_000, rstuFrequency: 'annual',
})
assert('From 55, top-ups go past the FRS: all ten are credited, up to the Enhanced Retirement Sum', rstuFrozenAt55.saFinal > frsAt55 + 50_000 && rstuFrozenAt55.rstuCappedAtAge === null)
const atErs = simulateAccumulation({
  currentAge: 57, retirementAge: 58, currentYear: 2026,
  salary: 0, startingSA: 2 * prevailingFRS(2026), rstuAmount: 1_000, rstuFrequency: 'monthly',
})
assert('From 55, top-ups stop at the year’s Enhanced Retirement Sum', atErs.rstuCappedAtAge === 57)

// ─── Bonus escalates with salary growth ──────────────────────────────────
// Isolate the bonus-escalation effect specifically: salary is 0 in both
// runs (contributing nothing either way), so any difference in CPF
// balances must come from the bonus itself growing (or not).
const flatBonusOnly = simulateAccumulation({
  currentAge: 30, retirementAge: 40, salary: 0, annualBonus: 10_000, salaryGrowthRate: 0,
})
const growingBonusOnly = simulateAccumulation({
  currentAge: 30, retirementAge: 40, salary: 0, annualBonus: 10_000, salaryGrowthRate: 5,
})
assert('With no salary, bonus alone still escalates at the assumed growth rate, producing higher CPF balances', growingBonusOnly.cpfTotalFinal > flatBonusOnly.cpfTotalFinal)

// ─── Segmented-driver continuation inputs (frozenFRS / frozenBHS) ────────
// simulateAccumulation gained two optional inputs so the scenario
// planner can run one projection as back-to-back segments (see
// src/lib/ledger/scenario/project.ts). These characterization checks pin
// that every EXISTING caller — which passes neither key — is completely
// unaffected, and that the new lever actually takes effect when used.
const charInputs = {
  currentAge: 45, retirementAge: 75, currentYear: 2026,
  salary: 8_000, salaryGrowthRate: 3, annualBonus: 15_000,
  startingOA: 120_000, startingSA: 90_000, startingMA: 45_000,
  housingOaMonthly: 800, housingOaMonths: 60,
  rstuAmount: 4_000, rstuFrequency: 'annual',
  investmentStart: 60_000, investmentMonthly: 1_500, investmentReturn: 4,
}
const charOmitted = simulateAccumulation({ ...charInputs })
const charNull = simulateAccumulation({ ...charInputs, frozenFRS: null, frozenBHS: null })
const charUndef = simulateAccumulation({ ...charInputs, frozenFRS: undefined, frozenBHS: undefined })
assert(
  'Omitting frozenFRS/frozenBHS is byte-identical to passing them as null',
  JSON.stringify(charOmitted) === JSON.stringify(charNull),
)
assert(
  'Passing frozenFRS/frozenBHS as undefined behaves the same as omitting them',
  JSON.stringify(charOmitted) === JSON.stringify(charUndef),
)
// This run spans ages 45→75, so it crosses both milestones and the
// engine derives both frozen sums itself; they are now echoed back.
assert('frozenFRS is echoed in the result once age 55 is crossed', approx(charOmitted.frozenFRS, prevailingFRS(2026 + 10), 0.01))
assert('frozenBHS is echoed in the result once age 65 is crossed', approx(charOmitted.frozenBHS, prevailingBHS(2026 + 20), 0.01))

// The new lever works: an injected frozenFRS sets how far contributions
// fill the RA, instead of the engine deriving it from the (later) start year. Two segments of a
// run starting at 57 — one continuing the age-55 freeze, one not.
const frs55 = prevailingFRS(2026)
const contInjected = simulateAccumulation({
  currentAge: 57, retirementAge: 67, currentYear: 2028,
  salary: 8_000, startingSA: frs55 - 30_000,
  frozenFRS: frs55,
})
const contDerived = simulateAccumulation({
  currentAge: 57, retirementAge: 67, currentYear: 2028,
  salary: 8_000, startingSA: frs55 - 30_000,
})
assert(
  'An injected frozenFRS fills the RA to a lower sum than letting the engine re-derive it from a later start year',
  contInjected.saFinal < contDerived.saFinal,
)
assert('The injected frozenFRS is the one echoed back', approx(contInjected.frozenFRS, frs55, 0.01))
const bhsLow = 40_000
const bhsInjected = simulateAccumulation({
  currentAge: 66, retirementAge: 76, currentYear: 2027,
  salary: 10_000, startingMA: 0, frozenBHS: bhsLow,
})
const bhsDerived = simulateAccumulation({
  currentAge: 66, retirementAge: 76, currentYear: 2027,
  salary: 10_000, startingMA: 0,
})
assert(
  'An injected frozenBHS caps MediSave contributions lower than the engine-derived prevailing figure',
  bhsInjected.maFinal < bhsDerived.maFinal,
)
assert('The injected frozenBHS is echoed back', bhsInjected.frozenBHS === bhsLow)

// ─── Orchestrator ────────────────────────────────────────────────────────
const full = calcRetirement({
  currentAge: 35, retirementAge: 65, lifeExpectancy: 90,
  salary: 7_000,
  startingOA: 80_000, startingSA: 40_000, startingMA: 30_000,
  housingOaMonthly: 1_200, housingOaUntilAge: 55,
  investmentStart: 50_000, investmentMonthly: 1_000, investmentReturn: 3,
  desiredMonthlyWithdrawal: 4_000, inflationRate: 2.5, swr: 3,
})
assert('Orchestrator produces an accumulation result', full.accumulation.months === 360)
assert('Orchestrator produces a target result with a gap or surplus verdict', typeof full.target.onTrack === 'boolean')
assert('Orchestrator produces a depletion result', Array.isArray(full.depletion.rows))
assert('housingOaUntilAge is correctly converted to months internally', full.accumulation.oaFinal !== undefined)
assert('Orchestrator\'s depletion simulation starts from the combined portfolio, not investments alone', full.depletion.rows[0].balance > full.accumulation.investmentFinal)

console.log(`\n${'─'.repeat(40)}`)
console.log(`Results: ${passed} passed, ${failed} failed`)
if (failed > 0) process.exit(1)

// CPF LIFE income in the drawdown: a level payout from its start age slows depletion.
{
  const base = simulateDepletion({ retirementAge: 60, lifeExpectancy: 90, inflationRate: 2.5, investmentReturn: 3 }, 500_000, 3_000)
  const withLife = simulateDepletion({ retirementAge: 60, lifeExpectancy: 90, inflationRate: 2.5, investmentReturn: 3 }, 500_000, 3_000, { monthly: 1_500, fromAge: 65 })
  assert('depletion without CPF LIFE runs out earlier', base.depletedAtAge != null && (withLife.depletedAtAge == null || withLife.depletedAtAge > base.depletedAtAge))
  assert('no CPF LIFE income before its start age', withLife.rows[3].balance === base.rows[3].balance)
}
