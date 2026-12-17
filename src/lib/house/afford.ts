// src/lib/house/afford.ts
// "How much home can I afford?" — the buy-side counterpart to the sale
// calculator. Pure functions, no React. Covered by afford.test.ts.
//
// What is and is not verified: the 55% TDSR limit and the stamp-duty
// schedules are audited in docs/statutory-sources.md. The other lending
// rules below (MSR, the bank stress-test rate, loan-to-value limits, the
// minimum cash share) are widely published but have NOT been re-checked
// against the primary MAS/HDB pages by this project, and LTV limits have
// changed more than once. They are therefore ASSUMPTIONS the page shows and
// lets the user edit, with deliberately conservative defaults, never hidden
// constants.

import { calcBSD } from './stampDuty.ts'

export const AFFORD_TDSR_LIMIT = 0.55

/** Defaults for the editable lending assumptions. Percent values, not fractions. */
export const AFFORD_DEFAULTS = {
  /** Mortgage Servicing Ratio cap, % of gross income. Applies to HDB flats and ECs within their minimum occupation period. */
  msrPct: 30,
  /** Rate banks must stress-test bank loans at, % p.a. (the lender uses the higher of this and its own rate). */
  bankStressPct: 4,
  /** Rate HDB uses to size its own concessionary loan, % p.a. */
  hdbStressPct: 3,
  /** Loan-to-value cap, % of price. Conservative default: sources disagree between 75% and 80% for HDB loans. */
  ltvPct: 75,
  /** Minimum cash (not CPF) share of the price for a bank loan, %. */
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
  msrPct?: number
  bankStressPct?: number
  hdbStressPct?: number
  ltvPct?: number
  minCashPct?: number
  legalFees?: number
}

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
  upfront: { downpayment: number, bsd: number, absd: number, legalFees: number, total: number, cashNeeded: number }
  /** What stops the price going higher. */
  binding: Binding
  stressPct: number
  msrApplies: boolean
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

/**
 * The largest price that passes the income tests (TDSR, and MSR for HDB and EC),
 * the loan-to-value cap and the upfront-funds test.
 * @param {AffordInputs} i
 * @returns {AffordResult}
 */
export function calcAffordability(i: AffordInputs): AffordResult {
  const income = Math.max(0, Number(i.grossMonthlyIncome) || 0)
  const debt = Math.max(0, Number(i.existingMonthlyDebt) || 0)
  const cash = Math.max(0, Number(i.cash) || 0)
  const cpf = Math.max(0, Number(i.cpfOA) || 0)
  const years = Math.max(0, Number(i.tenureYears) || 0)
  const msrPct = clampPct(i.msrPct, AFFORD_DEFAULTS.msrPct)
  const ltv = Math.min(100, clampPct(i.ltvPct, AFFORD_DEFAULTS.ltvPct)) / 100
  const minCash = clampPct(i.minCashPct, AFFORD_DEFAULTS.minCashPct) / 100
  const legal = clampPct(i.legalFees, AFFORD_DEFAULTS.legalFees)
  const absd = clampPct(i.absdPct, 0) / 100
  const base = i.loanSource === 'hdb' ? clampPct(i.hdbStressPct, AFFORD_DEFAULTS.hdbStressPct) : clampPct(i.bankStressPct, AFFORD_DEFAULTS.bankStressPct)
  const stressPct = Math.max(base, Number(i.ratePct) || 0)
  const msrApplies = i.propertyKind === 'hdb' || i.propertyKind === 'ec'

  const tdsrBudget = Math.max(0, AFFORD_TDSR_LIMIT * income - debt)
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
    // CPF OA may fund the downpayment and BSD; ABSD and legal fees are paid in cash.
    const cashNeeded = Math.max(cashFloor, total - Math.min(cpf, down + bsd))
    return { loan, down, bsd, absdAmt, total, cashNeeded, ok: cashNeeded <= cash + 0.5 }
  }

  let lo = 0, hi = 5_000_000
  if (!check(1_000).ok || budget <= 0 || years <= 0) {
    return {
      maxPrice: 0, maxLoan: 0, monthlyPayment: 0, incomeBudgetPerMonth: budget, incomeTest,
      upfront: { downpayment: 0, bsd: 0, absd: 0, legalFees: legal, total: legal, cashNeeded: legal },
      binding: budget <= 0 || years <= 0 ? incomeTest : 'funds', stressPct, msrApplies,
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
    maxPrice,
    maxLoan: Math.round(loan),
    monthlyPayment: Math.round(pmt(loan, Number(i.ratePct) || 0, years)),
    incomeBudgetPerMonth: Math.round(budget),
    incomeTest,
    upfront: { downpayment: Math.round(r.down), bsd: Math.round(r.bsd), absd: Math.round(r.absdAmt), legalFees: legal, total: Math.round(r.total), cashNeeded: Math.round(r.cashNeeded) },
    binding, stressPct, msrApplies,
  }
}
