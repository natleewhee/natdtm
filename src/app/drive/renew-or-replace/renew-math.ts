// src/app/renew-or-replace/renew-math.js
// Pure calculation functions — no React, no UI.
// Designed for easy extraction to a standalone tool.
//
// KEY LTA RULES (source: onemotoring.lta.gov.sg/coe-renewal):
// 5-year renewal: pay 50% of PQP. For Cars (Cat A/B), can only be done ONCE.
//   After 5-year renewal expires, car MUST be deregistered — cannot renew again.
// 10-year renewal: pay 100% of PQP. Can be renewed repeatedly in 10-year blocks.

// ─── MAINTENANCE COSTS BY BRAND ──────────────────────────────────────────────
// Moved to src/lib/maintenance.js so it can be shared with the total-cost-of-
// ownership estimate on the main calculator (src/lib/tco.js) without
// reaching from src/lib into src/app.
import { MAINTENANCE_BY_BRAND, getAnnualMaintenance, getTotalMaintenance } from '@/lib/drive/maintenance'
export { MAINTENANCE_BY_BRAND, getAnnualMaintenance, getTotalMaintenance }

// ─── ARF / PARF ──────────────────────────────────────────────────────────────
// Imported from the shared calc engine (src/lib/calc.js) so this module
// stays in sync with page.js, coe-explained, and renew-or-replace instead of
// keeping its own copy. Previously this file duplicated the formulas locally
// and they had drifted out of sync with page.js's copy (which used the wrong
// PARF percentages) — see src/lib/calc.js for the corrected, tested version.
import { SGD } from '@/lib/shared/money'
import { calcARF, parfPct, calcPARF, calcCOERebate, calcEEAI, parfRegimeFor, parfRegimeForAge, registrationDateForAge, exciseAndGst, REGISTRATION_FEE } from '@/lib/drive/calc'
export {
  calcARF, parfPct, calcPARF, calcCOERebate, calcEEAI, parfRegimeFor, parfRegimeForAge, registrationDateForAge,
}

// ─── CORE CALCULATION: annual cost ───────────────────────────────────────────
// Annual cost = (total money out − total money recovered) / years
// This is the single comparison number across all options.

function annualCost(totalOut: number, totalRecovered: number, years: number) {
  return (totalOut - totalRecovered) / years
}

// ─── OPTION 1 & 2: RENEW (5yr or 10yr) ──────────────────────────────────────
// inputs: {
//   carAge,          current age in years
//   monthsRemaining, COE months left
//   pqp,             current PQP for this car's category
//   coePaid,         premium this car paid for its COE (its rebate is a share of it)
//   omv,             car's OMV (for PARF calc)
//   ves,             VES rebate (for net ARF)
//   isEV,            for EEAI calc
//   brandKey,        for maintenance
//   renewYears,      5 or 10
//   customMaintenance  optional S$/yr override
//   now,             optional Date (tests); dates the car's registration
// }
export function calcRenewOption(inputs: Record<string, any>) {
  const { carAge, monthsRemaining, pqp, coePaid = pqp, omv, ves, isEV,
          brandKey, renewYears, customMaintenance, now = new Date() } = inputs

  // LTA rule: 5yr = 50% PQP, 10yr = 100% PQP
  const renewalCost = renewYears === 5 ? pqp * 0.5 : pqp

  const endAge = carAge + renewYears

  // Scrap value given up now (by choosing to renew instead of scrap)
  // The existing car's registration date fixes its PARF schedule for life.
  const arf = calcARF(omv || 20000)
  const eeai = isEV ? calcEEAI(arf, registrationDateForAge(carAge, now)) : 0
  const netArf = Math.max(0, arf - eeai)
  const regime = parfRegimeForAge(carAge, now)
  const parfNow = calcPARF(netArf, carAge, regime)
  const coeRebateNow = calcCOERebate(coePaid, monthsRemaining)
  const opportunityCost = parfNow + coeRebateNow

  // Maintenance over renewal period
  const maintenance = customMaintenance != null
    ? customMaintenance * renewYears
    : getTotalMaintenance(brandKey, carAge, renewYears)

  // Recovery at end of renewal period
  // 5yr: car must be deregistered → PARF at endAge (if <10), zero COE rebate
  // 10yr: car can renew again → PARF at endAge (if <10), zero COE rebate (fully used)
  const parfAtEnd = endAge <= 10 ? calcPARF(netArf, endAge, regime) : 0
  // Zero COE rebate because the renewed COE will be fully consumed
  const recoveryAtEnd = parfAtEnd

  const totalCost = renewalCost + opportunityCost + maintenance - recoveryAtEnd
  const annual = annualCost(renewalCost + opportunityCost + maintenance, recoveryAtEnd, renewYears)

  // EV battery risk flag
  const isEvBrand = ['byd','tesla','xpeng','zeekr','gac','deepal','smart','mg'].includes(brandKey)
  const batteryRisk = isEvBrand && endAge >= 8

  // LTA warning for 5yr: cannot renew again
  const finalCoe = renewYears === 5

  return {
    type: 'renew',
    renewYears,
    renewalCost,
    opportunityCost,
    maintenance,
    recoveryAtEnd,
    totalCost,
    annual,
    endAge,
    batteryRisk,
    finalCoe,  // 5yr renewal = this is the last COE for this car
    breakdown: { renewalCost, opportunityCost, maintenance, recoveryAtEnd },
  }
}

// ─── OPTION 3: BUY NEW ───────────────────────────────────────────────────────
// inputs: {
//   price,        total car price incl. COE
//   omv,          for PARF recovery calc
//   ves, isEV,    for net ARF
//   salary, downpayment, tenure, loanCap, rateTier
//   brandKey,     for maintenance
//   years,        comparison horizon (default 10 to match 10yr renew)
//   customMaintenance
//   now,          optional Date (tests); the new car is registered "now"
// }
export function calcBuyNewOption(inputs: Record<string, any>) {
  const { price, omv, ves, isEV, salary, downpayment, tenure,
          loanCap, rateTier, brandKey, years = 10, customMaintenance, now = new Date() } = inputs

  const RATES: Record<string, any> = { ice: 0.0260, green: 0.0208, tesla: 0.0168 }
  const rate = RATES[rateTier] || 0.0260
  const minDown = price * (1 - loanCap / 100)
  const actualDown = Math.max(downpayment || minDown, minDown)
  const loan = Math.min(price - actualDown, price * (loanCap / 100))
  const interest = loan * rate * tenure
  const monthly = (loan + interest) / (tenure * 12)
  const totalRepaid = actualDown + loan + interest

  // PARF + COE recovery at end of comparison horizon
  // Registered today, so the current PARF schedule and (until it ceases) EEAI.
  const arf = calcARF(omv || 20000)
  const eeai = isEV ? calcEEAI(arf, now) : 0
  const netArf = Math.max(0, arf - eeai)
  const parfAtHorizon = calcPARF(netArf, years, parfRegimeFor(now))
  // COE rebate: if years < 10, some COE months remain
  // Assume COE paid ≈ price - (omv + netArf + duty + regFee)
  const duty = exciseAndGst(omv || 20000)
  const estCOEPaid = Math.max(0, price - (omv || 20000) - netArf - duty - REGISTRATION_FEE)
  const monthsRemainingAtHorizon = Math.max(0, 120 - years * 12)
  const coeRebateAtHorizon = calcCOERebate(estCOEPaid, monthsRemainingAtHorizon)
  const recoveryAtEnd = parfAtHorizon + coeRebateAtHorizon

  // startAge is 1, not 0: getAnnualMaintenance floors ageYears-1 into a 0-9
  // index, so starting at 0 duplicates year-1's cost for both year 0 and
  // year 1 and never reaches the index-9 (year-10) repair spike — every
  // other call site here (renewYears, usefulYears below) starts from the
  // car's real age for exactly this reason.
  const maintenance = customMaintenance != null
    ? customMaintenance * years
    : getTotalMaintenance(brandKey, 1, years)

  const totalCost = totalRepaid + maintenance - recoveryAtEnd
  const annual = annualCost(totalRepaid + maintenance, recoveryAtEnd, years)

  const takeHome = (salary || 0) * 0.80
  const ratio = takeHome > 0 ? monthly / takeHome : null

  return {
    type: 'new',
    years,
    actualDown, loan, monthly, tenure,
    totalRepaid, maintenance, recoveryAtEnd, totalCost, annual,
    ratio, canAfford: ratio !== null ? ratio <= 0.30 : null,
    breakdown: { downpayment: actualDown, instalments: loan + interest, maintenance, recoveryAtEnd },
  }
}

// ─── OPTION 4: BUY USED ──────────────────────────────────────────────────────
// inputs: {
//   price,           asking price of used car
//   carAge,          age of used car in years
//   monthsRemaining, COE months left on used car
//   mileage,         km (affects maintenance tier)
//   omv,             for PARF recovery calc
//   brandKey,
//   customMaintenance
//   now,             optional Date (tests); dates the used car's registration
// }
export function calcBuyUsedOption(inputs: Record<string, any>) {
  const { price, carAge, monthsRemaining, mileage, omv, brandKey, customMaintenance, now = new Date() } = inputs

  const usefulYears = monthsRemaining / 12

  // Can you renew after? Only if car will be ≤10yr old at COE expiry
  // Used car age + remaining years ≤ 10 → possible to get PARF at expiry
  const ageAtExpiry = carAge + usefulYears
  const canGetPARF = ageAtExpiry <= 10

  const arf = calcARF(omv || 20000)
  const netArf = arf  // used cars typically have no EEAI left to worry about
  const parfAtExpiry = canGetPARF ? calcPARF(netArf, ageAtExpiry, parfRegimeForAge(carAge, now)) : 0
  // COE fully used at expiry → no rebate
  const recoveryAtEnd = parfAtExpiry

  // Mileage penalty on maintenance: high mileage cars cost more to maintain
  const mileageFactor = mileage > 100000 ? 1.4 : mileage > 60000 ? 1.2 : 1.0
  const baseMaint = customMaintenance != null
    ? customMaintenance * usefulYears
    : getTotalMaintenance(brandKey, carAge, Math.ceil(usefulYears))
  const maintenance = baseMaint * mileageFactor

  const totalCost = price + maintenance - recoveryAtEnd
  const annual = usefulYears > 0 ? annualCost(price + maintenance, recoveryAtEnd, usefulYears) : 0

  // Cost per remaining COE year — the clearest metric for used car value
  const costPerCOEYear = usefulYears > 0 ? price / usefulYears : 0

  return {
    type: 'used',
    usefulYears: Math.round(usefulYears * 10) / 10,
    ageAtExpiry: Math.round(ageAtExpiry * 10) / 10,
    canGetPARF,
    maintenance,
    mileageFactor,
    recoveryAtEnd,
    totalCost,
    annual,
    costPerCOEYear,
    breakdown: { purchasePrice: price, maintenance, recoveryAtEnd },
  }
}

// ─── VERDICT ─────────────────────────────────────────────────────────────────
// Compare all options by annual cost and produce a directional assessment.
export function getVerdict(options: any[]) {
  // Sort by annual cost ascending
  const sorted = [...options].sort((a, b) => a.annual - b.annual)
  const cheapest = sorted[0]
  const second = sorted[1]

  const diff = second.annual - cheapest.annual
  const pctDearer = second.annual > 0 ? ((second.annual - cheapest.annual) / cheapest.annual * 100) : 0

  const labels: Record<string, any> = { renew5: 'Renewing 5 years', renew10: 'Renewing 10 years', new: 'Buying new', used: 'Buying used' }
  const labelOf = (o: any): string => labels[o.type + (o.renewYears || '')] || o.typeLabel
  const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1)
  const cheapestLabel = labelOf(cheapest)

  let headline, rationale, caveats = []

  // Only what is actually close: a third option can still cost far more.
  const close = sorted.filter((o) => o.annual - cheapest.annual < Math.abs(cheapest.annual) * 0.05)
  if (close.length > 1) {
    const rest = sorted.filter((o) => !close.includes(o))
    const names = close.map(labelOf)
    headline = rest.length ? `${names.slice(0, -1).join(', ')} and ${lower(names.at(-1)!)} cost about the same` : 'The options are roughly equal'
    rationale = `${rest.length ? 'They are' : 'All options are'} within 5% of each other per year, so the choice comes down to preference: peace of mind from a newer car, or keeping a familiar one.`
    if (rest.length) rationale += ` ${rest.map((o) => `${labelOf(o)} costs ${fmtSGD(o.annual - cheapest.annual)} a year more`).join('. ')}.`
  } else if (pctDearer >= 0 && pctDearer < 20) {
    headline = `${cheapestLabel} appears slightly cheaper`
    rationale = `${cheapestLabel} costs roughly ${fmtSGD(diff)}/year less, a meaningful difference but not dramatic. Other factors like reliability, warranty, and your financial situation matter here.`
  } else {
    headline = `${cheapestLabel} is meaningfully cheaper`
    rationale = `${cheapestLabel} costs roughly ${fmtSGD(diff)}/year less, ${pctDearer >= 0 ? `a ${pctDearer.toFixed(0)}%` : 'a'} difference that's hard to ignore from a purely financial standpoint.`
  }

  // Specific caveats
  for (const opt of options) {
    if (opt.type === 'renew' && opt.renewYears === 5 && opt.finalCoe) {
      caveats.push(`After the 5-year renewal, your car must be deregistered. Budget for a replacement car at that point. This cost is not included above.`)
    }
    if (opt.batteryRisk) {
      caveats.push(`EV battery replacement risk: your car will be ${opt.endAge} years old at end of renewal. Battery replacement can cost S$15,000–30,000.`)
    }
    if (opt.type === 'new' && opt.ratio !== null && opt.ratio > 0.30) {
      caveats.push(`New car monthly instalment (${fmtSGD(opt.monthly)}/mo) exceeds 30% of take-home pay and may strain your budget.`)
    }
    if (opt.type === 'used' && opt.mileageFactor > 1) {
      caveats.push(`High mileage on the used car adds estimated maintenance costs.`)
    }
  }

  return { headline, rationale, caveats, cheapest, sorted, pctDearer, diff }
}

function fmtSGD(n: number) {
  return SGD(Math.abs(n))
}
