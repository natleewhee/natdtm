// CPF that pays the monthly instalment is refunded on sale with interest.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcSale, calcMonthlyInstalment, calcServicingAccruedInterest } from './calc.ts'

const near = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`)
const BASE = {
  propertyType: 'hdb', purchasePrice: 500_000, purchaseDate: '2016-01-01', cpfOutlay: 60_000,
  loanTaken: 400_000, mortgageRate: 2.6, loanTenure: 25, salePrice: 700_000, saleDate: '2026-01-01', today: '2026-12-27',
}
const base = calcSale(BASE)

test('ten years of S$1,500 from CPF is refunded with interest, out of the cash', () => {
  const r = calcSale({ ...BASE, monthlyCpfServicing: 1_500 })
  assert.equal(r.cpfPrincipalTotal, 60_000 + 120 * 1_500)
  // Closed-form annuity at the monthly equivalent of 2.5% a year.
  const i = Math.pow(1.025, 1 / 12) - 1
  const annuityInterest = 1_500 * ((Math.pow(1 + i, 120) - 1) / i) - 180_000
  near(r.cpfAccruedInterest - base.cpfAccruedInterest, annuityInterest, 60)
  near(base.cashProceeds - r.cashProceeds, r.totalCPFRefund - base.totalCPFRefund, 0.01)
  near(base.cashProceeds - r.cashProceeds, 203_968)
})

test('who pays the instalment never changes the profit', () => {
  const r = calcSale({ ...BASE, monthlyCpfServicing: 1_500 })
  assert.equal(r.trueProfitLoss, base.trueProfitLoss)
  assert.equal(r.cashOutlay, base.cashOutlay)
})

test('leaving it blank gives exactly the old result', () => {
  near(base.cpfAccruedInterest, 60_000 * (Math.pow(1.025, base.yearsHeld) - 1), 0.001)
  assert.equal(base.cpfPrincipalTotal, 60_000)
})

test('a principal copied from the CPF portal matches the same money entered monthly', () => {
  const monthly = calcSale({ ...BASE, monthlyCpfServicing: 1_500 })
  const portal = calcSale({ ...BASE, cpfPrincipalOverride: 240_000 })
  near(portal.totalCPFRefund, monthly.totalCPFRefund, 0.01)
})

test('the portal figures win over the estimate', () => {
  const r = calcSale({ ...BASE, monthlyCpfServicing: 1_500, cpfPrincipalOverride: 200_000, cpfAccruedInterestOverride: 30_000 })
  assert.equal(r.totalCPFRefund, 230_000)
})

test('it is capped at the instalment, and stops when the loan ends', () => {
  const inst = calcMonthlyInstalment(400_000, 2.6, 25)
  const over = calcSale({ ...BASE, monthlyCpfServicing: 5_000 })
  assert.equal(over.cpfServicingCapped, true)
  near(over.cpfPrincipalTotal, 60_000 + 120 * inst, 0.01)
  const paidOff = calcSale({ ...BASE, loanTenure: 5, monthlyCpfServicing: 1_500 })
  assert.equal(paidOff.cpfPrincipalTotal, 60_000 + 60 * 1_500)
  assert.ok(paidOff.cpfAccruedInterest > calcServicingAccruedInterest(1_500, 60, 60)) // interest runs on
  assert.equal(calcSale({ ...BASE, loanTaken: 0, monthlyCpfServicing: 1_500 }).totalCPFRefund, calcSale({ ...BASE, loanTaken: 0 }).totalCPFRefund)
})

test('a future sale keeps paying from CPF until then, as one continuous stretch', () => {
  const past = calcSale({ ...BASE, saleDate: '2028-01-01', today: '2028-01-01', monthlyCpfServicing: 1_500 })
  const future = calcSale({ ...BASE, saleDate: '2028-01-01', today: '2026-01-01', monthlyCpfServicing: 1_500 })
  assert.equal(future.saleIsInFuture, true)
  near(future.cpfPrincipalTotal, past.cpfPrincipalTotal, 0.01)
  near(future.totalCPFRefund, past.totalCPFRefund, 60)
})

test('each owner gets back their own CPF', () => {
  const r = calcSale({ ...BASE, yourSharePct: 50, monthlyCpfServicing: 1_000, personBMonthlyCpfServicing: 500, personBCpfOutlay: 20_000 })
  assert.equal(r.personACpfPrincipal, 60_000 + 120_000)
  assert.equal(r.personBCpfPrincipal, 20_000 + 60_000)
  near(r.totalCPFRefund, r.personATotalCPFRefund + r.personBTotalCPFRefund, 0.001)
})

test('whole years give whole months of instalments', () => {
  for (const [saleDate, months] of [['2017-01-01', 12], ['2021-01-01', 60], ['2025-01-01', 108]] as const) {
    assert.equal(calcSale({ ...BASE, saleDate, monthlyCpfServicing: 100 }).cpfPrincipalTotal, 60_000 + months * 100, saleDate)
  }
})
