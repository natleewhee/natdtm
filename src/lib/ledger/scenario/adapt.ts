// src/lib/ledger/scenario/adapt.ts
// Maps the shared "My Numbers" store (src/lib/shared/profile.ts) into the
// baseState / retireAssumptions shapes runScenario (index.js) expects.
// Kept separate from the page so the mapping is unit-testable and shared
// by /ledger and the /ledger/preview slice. Pure — no React, no fetch.

import { buildBaselineState, calcInvestmentCapacity, calcMonthlySurplus } from '../calc.ts'
import { calcMonthlyInstalment } from '../../house/calc.ts'
import { checkFreshness } from '../../shared/freshness.ts'
import { parseMoney } from '../../shared/money.ts'

// The same money/number coercion the surface's inputs use (honours "k"/"m"
// shorthand, strips currency symbols). theme.js is pure constants + this
// helper — no React, no fetch — so a lib file can import it.
const num = parseMoney

// Fallbacks when the house slot carries a value/balance but no rate or
// remaining tenure (an older HouseMuch sync). 2.6% is a representative
// prevailing package rate; 25y is the standard maximum private-property
// loan tenure. The property wrapper only feeds the net-worth line and the
// asset-mix chart, never the withdrawal headline.
const DEFAULT_MORTGAGE_RATE = 2.6
const DEFAULT_MORTGAGE_TENURE = 25
// How old a synced slot can be before the planner flags it. The other
// tools' numbers drift (a re-run RetireWell, a new HouseMuch sale), and a
// stale slot silently disagrees with what the planner shows.
export const SYNC_STALE_DAYS = 180

// "Your current position" as edited on the surface — every field a plain
// string, blank meaning "use whatever the other tools synced, else zero".
// This is what makes the planner useful standalone: the baseline no longer
// depends on having run RetireWell / HouseMuch / DriveReady first.
export const EMPTY_POSITION = {
  cpfOa: '', cpfSa: '', cpfMa: '',
  investments: '', cash: '',
  propertyValue: '', mortgageBalance: '', mortgageRate: '', mortgageYearsLeft: '',
  // Your share (0-100) of a JOINT mortgage's instalment, for TDSR purposes
  // only — blank means "not joint, it's all yours" (100%). This is a
  // lighter-weight manual-% version of HouseMuch's own income-weighted
  // joint-loan support (src/app/house/page.tsx), for someone typing
  // numbers directly into the planner without having used HouseMuch.
  mortgageSharePct: '',
  carValue: '', carLoan: '', loansMonthly: '', loansYearsLeft: '',
  // Same as mortgageSharePct, for the car/other-loans line.
  carSharePct: '',
}

// Pre-fill the position editor from whatever the other tools last synced.
export function positionFromStore(myNumbers: any) {
  const b = buildBaselineState(myNumbers || {})
  const s = (n: number) => (n ? String(Math.round(n)) : '')
  return {
    cpfOa: s(b.cpf?.oa), cpfSa: s(b.cpf?.sa), cpfMa: s(b.cpf?.ma),
    investments: s(b.investmentBalance),
    cash: s(b.cashSavings),
    propertyValue: s(b.house?.propertyValue),
    mortgageBalance: s(b.house?.outstandingBalance),
    mortgageRate: myNumbers?.house?.rate ? String(myNumbers.house.rate) : '',
    mortgageYearsLeft: b.house?.tenureRemaining != null ? String(b.house.tenureRemaining) : '',
    carValue: s(b.car?.carValue),
    carLoan: s(b.car?.loanOutstanding),
    loansMonthly: s(b.car?.monthlyInstalment),
    loansYearsLeft: b.car?.tenureRemaining != null ? String(b.car.tenureRemaining) : '',
  }
}

/**
 * The mortgage instalment to count today. While the loan still shows the
 * synced figures, this is the instalment you gave, the one the home page
 * uses; only a loan edited here has its instalment worked out again.
 */
export function currentMortgageInstalment(position: Record<string, any>, myNumbers: any): number {
  const balance = num(position.mortgageBalance) || 0
  if (balance <= 0) return 0
  const synced: Record<string, any> = positionFromStore(myNumbers)
  const given = Number(myNumbers?.house?.monthlyInstalment) || 0
  const same = ['mortgageBalance', 'mortgageRate', 'mortgageYearsLeft'].every((k) => String(position[k] ?? '') === String(synced[k] ?? ''))
  if (same && given > 0) return given
  return calcMonthlyInstalment(balance, num(position.mortgageRate) || DEFAULT_MORTGAGE_RATE, num(position.mortgageYearsLeft) || DEFAULT_MORTGAGE_TENURE)
}

/**
 * What to save of an edited position: only what differs from the synced
 * figures. A field that still shows a synced value is saved blank, so it keeps
 * following the other tools instead of freezing at the day it was saved.
 */
export function positionToSave(position: Record<string, any>, synced: Record<string, any>) {
  return Object.fromEntries(Object.entries(position || {}).map(([k, v]) => [k, v !== '' && String(v) === String(synced?.[k] ?? '') ? '' : v]))
}

/** Lay saved edits over the synced figures; blank means "follow the synced figure". */
export function positionFromSaved(synced: Record<string, any>, saved: Record<string, any> = {}) {
  return { ...synced, ...Object.fromEntries(Object.entries(saved || {}).filter(([, v]) => v !== '' && v != null)) }
}

/** After the store changes, move fields that still show the old synced value to the new one. */
export function followSynced(position: Record<string, any>, before: Record<string, any>, after: Record<string, any>) {
  return positionFromSaved(after, positionToSave(position, before))
}

// myNumbers: the object loadMyNumbers() returns.
// position: the "current position" fields (strings). A blank field falls
//   back to the synced store value, then to 0. `{ startingCash: n }` is
//   still accepted as an alias for `{ cash }` (the preview slice used it).
export function buildScenarioBaseState(myNumbers: any, position: Record<string, any> = {}) {
  const b = buildBaselineState(myNumbers || {})
  const house = b.house
  const p = position || {}
  const pick = (posVal: string|number|null|undefined, storeVal: string|number|null|undefined) =>
    (posVal === '' || posVal == null ? (num(storeVal) || 0) : (num(posVal) || 0))

  const propertyValue = pick(p.propertyValue, house?.propertyValue)
  const mortgageBalance = pick(p.mortgageBalance, house?.outstandingBalance)
  const hasProperty = propertyValue > 0 || mortgageBalance > 0
  const cashRaw = (p.cash !== '' && p.cash != null) ? p.cash : p.startingCash

  return {
    startingOA: pick(p.cpfOa, b.cpf?.oa),
    startingSA: pick(p.cpfSa, b.cpf?.sa),
    startingMA: pick(p.cpfMa, b.cpf?.ma),
    investmentStart: pick(p.investments, b.investmentBalance),
    startingCash: Math.max(0, pick(cashRaw, b.cashSavings)),
    property: hasProperty
      ? {
          value: propertyValue,
          mortgagePrincipal: mortgageBalance,
          mortgageRatePct: pick(p.mortgageRate, myNumbers?.house?.rate) || DEFAULT_MORTGAGE_RATE,
          mortgageTenureYears: pick(p.mortgageYearsLeft, house?.tenureRemaining) || DEFAULT_MORTGAGE_TENURE,
        }
      : null,
    // Held flat — feeds the net-worth line and asset mix only, never the
    // withdrawal headline (same treatment as property, KD3).
    carValue: Math.max(0, pick(p.carValue, b.car?.carValue)),
    // The home loan and the car / personal loan payments. Today's "monthly invested"
    // already accounts for them; what the projection would otherwise miss
    // is the step-UP in capacity when they finish.
    // Spending above take-home today: a loan that ends covers this first.
    monthlyShortfall: Math.max(0, -calcMonthlySurplus(b)),
    currentMortgage: {
      // The cash part only: what CPF pays never came out of "monthly invested".
      monthly: Math.max(0, (house?.monthlyInstalment || 0) - (house?.cpfServicing || 0)),
      // Typed as nothing owed: the payment is free from today.
      paidOff: p.mortgageBalance !== '' && p.mortgageBalance != null && num(p.mortgageBalance) === 0,
      // Unknown means it runs to retirement, as in the Capacity section.
      yearsLeft: Math.max(0, pick(p.mortgageYearsLeft, house?.tenureRemaining)),
    },
    currentLoans: {
      monthly: Math.max(0, pick(p.loansMonthly, b.car?.monthlyInstalment)),
      yearsLeft: Math.max(0, pick(p.loansYearsLeft, b.car?.tenureRemaining)),
    },
  }
}

// Merge the retire slot's synced figures with the surface's own
// assumption fields (already coerced to numbers by the caller).
export function buildRetireAssumptions(myNumbers: Record<string,any>, fields: Record<string, any> = {}) {
  const r = myNumbers?.retire || {}
  // An instalment paid from OA isn't subtracted from capacity, so it has to
  // come out of the OA balance here, until the loan ends.
  const base = buildBaselineState(myNumbers)
  const cpfServicing = base.house?.cpfServicing || 0
  const loanYearsLeft = Math.max(1, Math.round(fields.mortgageYearsLeft || base.house?.tenureRemaining || DEFAULT_MORTGAGE_TENURE))
  return {
    currentAge: fields.currentAge || 0,
    retirementAge: fields.retirementAge || 0,
    lifeExpectancy: fields.lifeExpectancy || 90,
    currentYear: fields.currentYear || new Date().getFullYear(),
    salary: fields.salary || r.salary || 0,
    annualBonus: fields.annualBonus || 0,
    salaryGrowthRate: fields.salaryGrowthRate || 0,
    // Canonical capacity (KD1) — takeHome minus obligations minus living
    // expenses, the same number the Capacity module shows. RetireWell's own
    // synced monthlyContribution is no longer a fallback here; it's surfaced
    // separately as a comparison (see calcInvestmentCapacity/buildBaselineState).
    investmentMonthly: calcInvestmentCapacity(base),
    rstuAmount: fields.rstuAmount || 0,
    rstuFrequency: fields.rstuFrequency || 'monthly',
    housingOaMonthly: fields.housingOaMonthly || cpfServicing,
    housingOaUntilAge: fields.housingOaUntilAge ?? (cpfServicing > 0 ? (fields.currentAge || 0) + loanYearsLeft : null),
    swr: fields.swr || 0,
  }
}

// What you plan to spend a month in retirement: the figure typed for it, else
// what you spend now.
export function resolveReference(myNumbers: any, userField: number) {
  const own = Number(userField) || 0
  if (own > 0) return { reference: own, source: 'user' }
  const flow = Number(myNumbers?.flow?.livingExpenses) || 0
  return { reference: flow, source: flow > 0 ? 'flow' : 'none' }
}

// Which synced slots are stale enough to warn about. Returns
// [{ slot, months }] for each of retire/house/drive whose savedAt is a
// timestamp older than SYNC_STALE_DAYS. A slot with no savedAt, or a
// non-numeric one, is skipped rather than allowed to throw — this runs
// synchronously inside the page's mount effect, so a throw here would
// leave the whole planner un-restored.
export function staleSyncedSlots(myNumbers: Record<string, any>, now: Date = new Date()) {
  const out = []
  for (const slot of ['retire', 'house', 'drive']) {
    const savedAt = Number(myNumbers?.[slot]?.savedAt)
    if (!Number.isFinite(savedAt) || savedAt <= 0) continue
    const iso = new Date(savedAt).toISOString().slice(0, 10)
    const { stale, months } = checkFreshness(iso, SYNC_STALE_DAYS, now)
    if (stale) out.push({ slot, months })
  }
  return out
}

// ─── surface → engine move mapping ────────────────────────────────────
// A move as edited on the /ledger surface (all string fields) → the
// { type, year, inputs } shape runScenario expects. buy-car needs its car
// object resolved from the catalogue and the household salary threaded in;
// the resolvers in moves.js own the remaining string→number coercion.

// Move / delta year validation for the MoveEditor and the recompute
// filter: a non-negative integer strictly inside [0, years-to-retirement).
export function yearError(year: string|null, retireYears: number) {
  if (year === '' || year == null) return 'Set a year'
  const n = Number(year)
  if (!Number.isInteger(n)) return 'Whole years only'
  if (n < 0) return 'Cannot be negative'
  if (retireYears > 0 && n >= retireYears) return `Before retirement (< ${retireYears})`
  return null
}

export function toEngineMove(move: any, carsById: Record<string, any> = {}, salary = 0) {
  const year = num(move.year)
  const i = move.inputs || {}
  switch (move.type) {
    case 'sell-property':
      return { type: move.type, year, inputs: {
        propertyType: i.propertyType || 'private',
        purchasePrice: num(i.purchasePrice), purchaseDate: i.purchaseDate || undefined,
        salePrice: num(i.salePrice), saleDate: i.saleDate || undefined,
        loanTaken: num(i.loanTaken), mortgageRate: num(i.mortgageRate), loanTenure: num(i.loanTenure),
        cpfOutlay: num(i.cpfOutlay),
      } }
    case 'buy-property':
      return { type: move.type, year, inputs: {
        newPrice: num(i.newPrice), newLoanAmount: num(i.newLoanAmount),
        newLoanTenure: num(i.newLoanTenure), newMortgageRate: num(i.newMortgageRate),
        absd: num(i.absd), otherFees: num(i.otherFees),
      } }
    case 'cash-to-investments':
      return { type: move.type, year, inputs: { amount: num(i.amount), direction: i.direction || 'in' } }
    case 'buy-car':
      return { type: move.type, year, inputs: {
        car: carsById[i.carId] || null, salary, down: num(i.down), tenure: num(i.tenure),
      } }
    case 'have-child':
      return { type: move.type, year, inputs: {
        annualCost: num(i.annualCost),
        supportYears: i.supportYears === '' || i.supportYears == null ? undefined : num(i.supportYears),
        lumpAmount: num(i.lumpAmount),
        lumpYear: i.lumpYear === '' || i.lumpYear == null ? undefined : num(i.lumpYear),
      } }
    default:
      return { type: move.type, year, inputs: {} }
  }
}
