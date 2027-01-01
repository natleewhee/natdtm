// src/lib/house/afford.ts
// "How much home can I afford?" — the buy-side counterpart to the sale
// calculator. Pure functions, no React. Covered by afford.test.ts.
//
// Lending rules: the 55% TDSR, 30% MSR, 4% bank stress floor and the LTV,
// minimum-cash and tenure limits below were checked against MAS's "New
// housing loans" explainers and HDB's "Credit to finance a flat purchase"
// page on 2027-01-01, and are recorded in docs/statutory-sources.md. The page
// still lets the user override the stress rate, LTV and minimum cash (a bank
// may be stricter), but the defaults now follow the published rules.

import { calcBSD } from './stampDuty.ts'

/** Date of the most recent change to the rules below: HDB's loan LTV cut from 80% to 75% (20 Aug 2024). */
export const LENDING_RULES_AS_OF = '2026-08-24'

export const AFFORD_TDSR_LIMIT = 0.55

/**
 * MAS loan-to-value and minimum-cash limits for bank loans (OTP from 6 Jul 2018),
 * by how many housing loans the buyer already has outstanding. `full` applies when
 * the tenure is within the limit and the loan ends by age 65; `reduced` otherwise.
 */
export const BANK_LTV_LIMITS = [
  { full: 75, reduced: 55, minCashFull: 5, minCashReduced: 10 },   // no other housing loan
  { full: 45, reduced: 25, minCashFull: 25, minCashReduced: 25 },  // one outstanding
  { full: 35, reduced: 15, minCashFull: 25, minCashReduced: 25 },  // two or more
] as const

/** HDB concessionary loan: up to 75% of the price (from 20 Aug 2024), no cash floor, TDSR does not apply. */
export const HDB_LOAN_LTV_PCT = 75

/**
 * Tenure limits, years. Bank loans: HDB flats up to 30 (the reduced LTV above
 * 25), other homes, ECs included, up to 35 (reduced LTV above 30). HDB loan:
 * the shortest of 25 years, 65 minus the buyers' average age, and the
 * remaining lease minus 20 years.
 */
/**
 * HDB lends only to households at or under these gross incomes a month
 * (HDB Flat Eligibility letters applied for from 24 Aug 2026; the family
 * ceiling was S$14,000 and the singles one S$7,000 before that).
 */
export const HDB_LOAN_INCOME_CEILING = { family: 16_000, single: 8_000 }

export const TENURE_LIMITS = {
  bankHdbMax: 30, bankHdbFullLtv: 25,
  bankOtherMax: 35, bankOtherFullLtv: 30,
  hdbLoanMax: 25,
  /** HDB loan: tenure at most the remaining lease minus this. */
  hdbLeaseBuffer: 20,
  /** A loan that runs past this age gets the reduced LTV (bank) or a shorter tenure (HDB). */
  ageLimit: 65,
}

/** Defaults for the editable lending assumptions. Percent values, not fractions. */
export const AFFORD_DEFAULTS = {
  /** Mortgage Servicing Ratio cap, % of gross income. MAS: applies to HDB flats and ECs. */
  msrPct: 30,
  /** Floor banks must stress-test loans at, % p.a. (from 30 Sep 2022; the higher of this and the loan's rate). */
  bankStressPct: 4,
  /** Floor HDB uses to size its own loan, % p.a. (from 30 Sep 2022). */
  hdbStressPct: 3,
  /** First bank loan, or HDB loan, within the tenure and age limits. */
  ltvPct: 75,
  /** Minimum cash share of the price for a first bank loan at 75% LTV. */
  minCashPct: 5,
  /** Legal and other buying costs, dollars. */
  legalFees: 3_000,
}

export type PropertyKind = 'hdb' | 'ec' | 'private'
export type LoanSource = 'bank' | 'hdb'

export type AffordInputs = {
  grossMonthlyIncome: number
  existingMonthlyDebt: number
  cash: number
  cpfOA: number
  propertyKind: PropertyKind
  loanSource: LoanSource
  /** The rate you expect to actually pay, % p.a. Sizing uses the higher of this and the stress rate. */
  ratePct: number
  tenureYears: number
  /** Buyer's additional stamp duty rate, %. 0 for a first home as a citizen. */
  absdPct?: number
  /** Buyer's age, or the income-weighted average age for joint buyers (MAS). Omit to skip the age-65 test. */
  age?: number
  /** Housing loans already outstanding (bank loans only): 0, 1, or 2 for two or more. */
  otherHomeLoans?: number
  /** HDB grants, dollars (see grants.ts). Credited to CPF OA for the flat's price; HDB flats only. */
  hdbGrant?: number
  /** Years left on the flat's lease. An HDB loan must end 20 years before the lease does. Omit to skip. */
  remainingLease?: number
  /** Who is buying, for HDB's loan income ceiling: a family (the default) or a single. */
  household?: 'family' | 'single'
  msrPct?: number
  bankStressPct?: number
  hdbStressPct?: number
  /** Override for the loan-to-value cap, %. Omit to use the MAS or HDB limit for this loan. */
  ltvPct?: number
  /** Override for the minimum cash share, %. Omit to use the MAS limit for this loan. */
  minCashPct?: number
  legalFees?: number
}

/** Why the LTV is what it is: the standard first-loan limit, or what lowered it. */
export type LtvReason = 'standard' | 'tenure' | 'age' | 'other-loans' | 'override'

export type Binding = 'tdsr' | 'msr' | 'ltv' | 'funds' | 'cash' | 'none'

export type AffordResult = {
  /** Largest price that passes every test, rounded down to S$1,000. 0 if none does. */
  maxPrice: number
  maxLoan: number
  /** Instalment on that loan at the rate you expect to pay. */
  monthlyPayment: number
  /** Instalment sizing used, i.e. the most the income tests allow per month. */
  incomeBudgetPerMonth: number
  /** Which income test is tighter. */
  incomeTest: 'tdsr' | 'msr'
  /** Upfront costs at maxPrice. */
  /** Why no price passes at all, when none does. 'cash': a bank loan needs some cash and there is none. */
  noPrice: null | 'income' | 'cash' | 'funds'
  upfront: { downpayment: number, bsd: number, absd: number, legalFees: number, total: number, cashNeeded: number, grant: number }
  /** What stops the price going higher. */
  binding: Binding
  stressPct: number
  msrApplies: boolean
  /** TDSR does not apply to HDB loans (HDB). */
  tdsrApplies: boolean
  /** Tenure actually used, after the lender's cap. */
  tenureYears: number
  /** Set when the tenure asked for is longer than the lender allows: the cap that applied. */
  tenureCap: null | { years: number, reason: 'max' | 'age' | 'lease' }
  /** Loan-to-value cap and minimum cash share applied, %. */
  ltvPct: number
  minCashPct: number
  ltvReason: LtvReason
  /** HDB loans only: the household income ceiling that applies, and whether the income entered is within it. Null for bank loans. */
  hdbLoanIncome: null | { ceiling: number, ok: boolean }
}

/**
 * The loan-to-value cap, minimum cash share and usable tenure that MAS (bank
 * loans) or HDB (HDB loans) allow for this purchase, before any override.
 */
export function lendingLimits(i: Pick<AffordInputs, 'propertyKind' | 'loanSource' | 'tenureYears' | 'age' | 'otherHomeLoans' | 'remainingLease'>): {
  ltvPct: number, minCashPct: number, tenureYears: number,
  tenureCap: AffordResult['tenureCap'], ltvReason: LtvReason,
} {
  const asked = Math.max(0, Number(i.tenureYears) || 0)
  const ageRaw = Number(i.age)
  const age = Number.isFinite(ageRaw) && ageRaw > 0 ? ageRaw : null
  const L = TENURE_LIMITS

  if (i.loanSource === 'hdb') {
    const byAge = age == null ? Infinity : Math.max(0, Math.floor(L.ageLimit - age))
    const leaseRaw = Number(i.remainingLease)
    const byLease = Number.isFinite(leaseRaw) && leaseRaw > 0 ? Math.max(0, Math.floor(leaseRaw - L.hdbLeaseBuffer)) : Infinity
    const cap = Math.min(L.hdbLoanMax, byAge, byLease)
    const tenureYears = Math.min(asked, cap)
    const reason: 'max' | 'age' | 'lease' = cap === L.hdbLoanMax ? 'max' : cap === byLease ? 'lease' : 'age'
    const tenureCap = asked > cap ? { years: cap, reason } : null
    return { ltvPct: HDB_LOAN_LTV_PCT, minCashPct: 0, tenureYears, tenureCap, ltvReason: 'standard' }
  }

  const onHdb = i.propertyKind === 'hdb'
  const max = onHdb ? L.bankHdbMax : L.bankOtherMax
  const fullUpTo = onHdb ? L.bankHdbFullLtv : L.bankOtherFullLtv
  const tenureYears = Math.min(asked, max)
  const tenureCap = asked > max ? { years: max, reason: 'max' as const } : null
  const others = Math.min(2, Math.max(0, Math.floor(Number(i.otherHomeLoans) || 0)))
  const row = BANK_LTV_LIMITS[others]
  const pastAge = age != null && age + tenureYears > L.ageLimit
  const longTenure = tenureYears > fullUpTo
  const reduced = pastAge || longTenure
  const ltvReason: LtvReason = longTenure ? 'tenure' : pastAge ? 'age' : others > 0 ? 'other-loans' : 'standard'
  return {
    ltvPct: reduced ? row.reduced : row.full,
    minCashPct: reduced ? row.minCashReduced : row.minCashFull,
    tenureYears, tenureCap, ltvReason,
  }
}

const clampPct = (v: number | undefined, d: number) => (Number.isFinite(v as number) && (v as number) >= 0 ? (v as number) : d)

/** Present value of a level monthly payment: the largest loan that payment services. */
export function loanForPayment(payment: number, annualPct: number, years: number): number {
  const n = years * 12, r = annualPct / 100 / 12
  if (!(payment > 0) || !(n > 0)) return 0
  if (!(r > 0)) return payment * n
  return payment * (1 - Math.pow(1 + r, -n)) / r
}

function pmt(loan: number, annualPct: number, years: number): number {
  const n = years * 12, r = annualPct / 100 / 12
  if (!(loan > 0) || !(n > 0)) return 0
  if (!(r > 0)) return loan / n
  return loan * r / (1 - Math.pow(1 + r, -n))
}

/** No home sells for less, so a smaller answer is better told as "none, and why". */
const LOWEST_PRICE = 50_000

/**
 * The largest price that passes the income tests (TDSR for bank loans, MSR for
 * HDB flats and ECs), the loan-to-value cap and the upfront-funds test. The
 * tenure is cut to the lender's limit, and the LTV and minimum cash follow
 * the MAS or HDB rules for the tenure, age and other housing loans given.
 * @param {AffordInputs} i
 * @returns {AffordResult}
 */
export function calcAffordability(i: AffordInputs): AffordResult {
  const income = Math.max(0, Number(i.grossMonthlyIncome) || 0)
  const debt = Math.max(0, Number(i.existingMonthlyDebt) || 0)
  const cash = Math.max(0, Number(i.cash) || 0)
  const cpf = Math.max(0, Number(i.cpfOA) || 0)
  const limits = lendingLimits(i)
  const years = limits.tenureYears
  const msrPct = clampPct(i.msrPct, AFFORD_DEFAULTS.msrPct)
  const given = (v: number | undefined) => Number.isFinite(v as number) && (v as number) >= 0
  const ltvPct = Math.min(100, given(i.ltvPct) ? (i.ltvPct as number) : limits.ltvPct)
  const minCashPct = i.loanSource === 'bank' ? (given(i.minCashPct) ? (i.minCashPct as number) : limits.minCashPct) : 0
  const ltvReason: LtvReason = given(i.ltvPct) && ltvPct !== limits.ltvPct ? 'override' : limits.ltvReason
  const ltv = ltvPct / 100
  const minCash = minCashPct / 100
  const legal = clampPct(i.legalFees, AFFORD_DEFAULTS.legalFees)
  const absd = clampPct(i.absdPct, 0) / 100
  const grant = i.propertyKind === 'hdb' ? Math.max(0, Number(i.hdbGrant) || 0) : 0
  const base = i.loanSource === 'hdb' ? clampPct(i.hdbStressPct, AFFORD_DEFAULTS.hdbStressPct) : clampPct(i.bankStressPct, AFFORD_DEFAULTS.bankStressPct)
  const stressPct = Math.max(base, Number(i.ratePct) || 0)
  const msrApplies = i.propertyKind === 'hdb' || i.propertyKind === 'ec'
  // HDB: "TDSR does not apply" to an HDB loan; only the MSR sizes it.
  const tdsrApplies = i.loanSource !== 'hdb'

  const tdsrBudget = tdsrApplies ? Math.max(0, AFFORD_TDSR_LIMIT * income - debt) : Infinity
  const msrBudget = msrApplies ? (msrPct / 100) * income : Infinity
  const incomeTest: 'tdsr' | 'msr' = msrBudget < tdsrBudget ? 'msr' : 'tdsr'
  const budget = Math.min(tdsrBudget, msrBudget)
  const maxLoan = loanForPayment(budget, stressPct, years)

  // Funds test at price P: loan is the smaller of the income cap and LTV; the rest
  // plus duties and fees come from cash and CPF OA, with a cash floor for bank loans.
  const check = (P: number) => {
    const loan = Math.min(maxLoan, ltv * P)
    const down = P - loan
    const bsd = calcBSD(P)
    const absdAmt = absd * P
    const total = down + bsd + absdAmt + legal
    const cashFloor = i.loanSource === 'bank' ? minCash * P : 0
    // Grants go towards the price first; past the downpayment they would only shrink the loan.
    const grantUsed = Math.min(grant, down)
    // CPF OA may pay all of the rest: CPF Board allows the downpayment, both stamp
    // duties and the legal fees. Only a bank loan's minimum cash share must be cash.
    const cashNeeded = Math.max(cashFloor, total - grantUsed - Math.min(cpf, total - grantUsed))
    return { loan, down, bsd, absdAmt, total, cashNeeded, grantUsed, ok: cashNeeded <= cash + 0.5 }
  }

  const hdbLoanIncome = i.loanSource === 'hdb'
    ? (() => { const ceiling = HDB_LOAN_INCOME_CEILING[i.household === 'single' ? 'single' : 'family']; return { ceiling, ok: income <= ceiling } })()
    : null

  let lo = 0, hi = 5_000_000
  if (!check(LOWEST_PRICE).ok || budget <= 0 || years <= 0) {
    return {
      noPrice: budget <= 0 || years <= 0 ? 'income' : cash < minCash * LOWEST_PRICE ? 'cash' : 'funds',
      maxPrice: 0, maxLoan: 0, monthlyPayment: 0, incomeBudgetPerMonth: budget, incomeTest,
      upfront: { downpayment: 0, bsd: 0, absd: 0, legalFees: legal, total: legal, cashNeeded: legal, grant: 0 },
      binding: budget <= 0 || years <= 0 ? incomeTest : 'funds', stressPct, msrApplies, tdsrApplies,
      tenureYears: years, tenureCap: limits.tenureCap, ltvPct, minCashPct, ltvReason, hdbLoanIncome,
    }
  }
  for (let k = 0; k < 60; k++) {
    const mid = (lo + hi) / 2
    if (check(mid).ok) lo = mid; else hi = mid
  }
  const maxPrice = Math.floor(lo / 1000) * 1000
  const r = check(maxPrice)
  const loan = r.loan

  // What stopped it: if the loan sits at the income cap the income test binds;
  // if it sits at LTV, the funds (or the cash floor) bind.
  let binding: Binding
  if (maxPrice >= 4_999_000) binding = 'none'
  else if (loan >= maxLoan - 1) binding = incomeTest
  else binding = i.loanSource === 'bank' && r.cashNeeded <= minCash * maxPrice + 1 ? 'cash' : 'funds'

  return {
    noPrice: null,
    maxPrice,
    maxLoan: Math.round(loan),
    monthlyPayment: Math.round(pmt(loan, Number(i.ratePct) || 0, years)),
    incomeBudgetPerMonth: Math.round(budget),
    incomeTest,
    upfront: { downpayment: Math.round(r.down), bsd: Math.round(r.bsd), absd: Math.round(r.absdAmt), legalFees: legal, total: Math.round(r.total), cashNeeded: Math.round(r.cashNeeded), grant: Math.round(r.grantUsed) },
    binding, stressPct, msrApplies, tdsrApplies,
    tenureYears: years, tenureCap: limits.tenureCap, ltvPct, minCashPct, ltvReason, hdbLoanIncome,
  }
}
