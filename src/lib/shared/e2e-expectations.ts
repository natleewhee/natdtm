// Computes, from the real engines, the figures the e2e scenarios in
// e2e/fixtures/expectations.json expect each page to display. The unit test
// (e2e-expectations.test.ts) checks the JSON against this, so the JSON is
// always engine-true; e2e/real-numbers.spec.js then checks the pages show it.
//
// The mapping from typed fields to engine arguments is written out here, on
// purpose and independently of the page code: if a page wires a field to the
// wrong engine input, the e2e figure no longer matches.

import { SGD } from './money.ts'
import { calcSale } from '../house/calc.ts'
import { calcRetirement } from '../retire/calc.ts'
import { calc, withCategoryAndLoan } from '../drive/calc.ts'

const n = (s: string | number | undefined) => Number(String(s ?? '').replace(/,/g, '')) || 0

export function houseExpected(fx: any) {
  const i = fx.house.inputs
  const salePrice = n(i['Sale price'])
  const r: any = calcSale({
    propertyType: 'private',
    purchasePrice: n(i['Purchase price']), purchaseDate: i['Purchase date'],
    legalFeesAtPurchase: n(i['Legal fees at purchase']), agentFeesAtPurchase: 0,
    cpfOutlay: n(i['CPF used at purchase']),
    loanTaken: n(i['Loan taken']), mortgageRate: n(i['Mortgage rate (p.a.)']), loanTenure: n(i['Loan tenure']),
    sunkCost: 0,
    salePrice, saleDate: i['Sale date'],
    agentCommission: salePrice * 0.01, legalFeesAtSale: n(i['Legal fees at sale']),
    outstandingBalanceOverride: null, totalInterestPaidOverride: null,
    cpfPrincipalOverride: null, cpfAccruedInterestOverride: null, ssdOverride: null,
    yourSharePct: 100, personBCpfOutlay: 0,
    personBCpfPrincipalOverride: null, personBCpfAccruedInterestOverride: null,
    cashProceedsSplitMode: 'share',
    today: fx.today,
  })
  return {
    hero: `${r.trueProfitLoss >= 0 ? '+' : '−'}${SGD(Math.abs(r.trueProfitLoss))}`,
    'Cash proceeds': SGD(r.cashProceeds),
    '− Outstanding loan payoff': `−${SGD(r.outstandingBalance)}`,
    '− CPF refund (principal + accrued interest)': `−${SGD(r.totalCPFRefund)}`,
  }
}

export function retireExpected(fx: any) {
  const i = fx.retire.inputs
  const r: any = calcRetirement({
    currentAge: n(i['Current age']), retirementAge: n(i['Envisioned retirement age']), lifeExpectancy: n(i['Plan until age']),
    salary: n(i['Monthly salary']), salaryGrowthRate: n(i['Annual salary growth']), annualBonus: n(i['Annual bonus / AWS']),
    startingOA: n(i['Current CPF Ordinary Account']), startingSA: n(i['Current CPF Special Account']), startingMA: n(i['Current CPF MediSave Account']),
    housingOaMonthly: 0, housingOaUntilAge: null,
    rstuAmount: 0, rstuFrequency: 'monthly',
    investmentStart: n(i['Current portfolio value']), investmentMonthly: n(i['Monthly contribution']), investmentReturn: n(i['Assumed annual return']),
    desiredMonthlyWithdrawal: n(i['Desired monthly withdrawal']), inflationRate: n(i['Inflation assumption']), swr: n(i['Safe withdrawal rate']),
    currentYear: Number(fx.today.slice(0, 4)),
  })
  const { accumulation: a, target: t } = r
  return {
    hero: `${t.onTrack ? '+' : '−'}${SGD(Math.abs(t.gap ?? 0))}`,
    'CPF Ordinary Account': SGD(a.oaFinal),
    'Total CPF': SGD(a.cpfTotalFinal),
    'Money market investments': SGD(a.investmentFinal),
    'Savings you draw down (investments + CPF outside CPF LIFE)': SGD(t.projectedPortfolio),
    'Required nest egg': SGD(t.requiredNestEgg),
  }
}

export function driveExpected(fx: any) {
  const d = fx.drive
  const car = withCategoryAndLoan(d.car)
  const r: any = calc(n(d.inputs['Monthly Gross Salary']), n(d.inputs['Cash Downpayment']), d.tenure, car, { catA: d.coe.catA, catB: d.coe.catB }, 0, 100)
  // The stat boxes show whole dollars with en-SG grouping.
  const whole = (x: number) => `S$${Math.round(x).toLocaleString('en-SG')}`
  return {
    'Monthly instalment': whole(r.monthly),
    'Actual loan': whole(r.loan),
    'Total interest': whole(r.interest),
    'Your take-home': whole(r.takeHome),
    totalRepayable: `Total repayable: ${SGD(r.repay)}`,
    verdict: r.verdict,
  }
}
