import { test } from 'node:test'
import assert from 'node:assert/strict'
import { answersFrom, planOnboarding, applyOnboarding, DEFAULT_MORTGAGE, type OnboardingAnswers } from './onboarding.ts'
import { calcTax } from '../tax/calc.ts'
import { buildBaselineState, calcNetWorth, calcTDSR } from '../ledger/calc.ts'
import { monthlyPayment } from './loan.ts'

const FULL = {
  age: '34', residency: 'citizen', monthlySalary: '8,000', annualBonus: '16000',
  cpfOA: '90000', cpfSA: '60000', cpfMA: '40000',
  home: 'hdb', homeValue: '650000', homeLoan: '300000', homeInstalment: '1400',
  car: 'own', carValue: '80000', carLoan: '50000', carInstalment: '1100',
  investments: '40000', monthlyInvesting: '1000', monthlySpend: '3000',
}

test('skipping everything writes nothing', () => {
  const p = planOnboarding({}, {})
  assert.deepEqual(p.modules, {})
  assert.deepEqual(p.inputs, {})
})

test('a full set of answers fills every relevant slot', () => {
  const { modules, inputs } = planOnboarding((FULL as any), {})
  assert.deepEqual(Object.keys(modules).sort(), ['drive', 'flow', 'house', 'retire', 'tax'])
  const t = calcTax({ monthlySalary: 8000, annualBonus: 16000, age: 34 })
  assert.equal(modules.tax.annualTax, t.tax)
  assert.equal(modules.tax.monthlyTakeHome, t.monthlyTakeHome)
  assert.equal(modules.tax.marginalRate, t.marginal)
  assert.equal(modules.retire.oaBalance, 90000)
  assert.equal(modules.retire.investmentBalance, 40000)
  assert.equal(modules.house.propertyType, 'hdb')
  assert.equal(modules.house.monthlyInstalment, 1400)
  assert.equal(modules.drive.monthlyInstalment, 1100)
  assert.equal(modules.drive.salary, 8000)
  assert.equal(modules.flow.livingExpenses, 3000)
  assert.equal(inputs.tax.monthlySalary, '8000')
  assert.equal(inputs.retire.currentAge, '34')
  assert.equal(inputs.retire.startingOA, '90000')
  assert.equal(inputs.drive.salaryRaw, '8000')
})

test('a missing mortgage instalment is estimated from the loan, and the assumption is reported', () => {
  const { modules, assumed } = planOnboarding({ home: 'private', homeLoan: '500000' }, {})
  assert.equal(modules.house.monthlyInstalment, Math.round(monthlyPayment(500000, DEFAULT_MORTGAGE.ratePct, DEFAULT_MORTGAGE.remainingYears)))
  assert.ok(assumed.some((s) => s.includes('mortgage')))
})

test('no home and no car write no house or drive slots', () => {
  const { modules } = planOnboarding({ home: 'none', car: 'none', monthlySalary: '5000' }, {})
  assert.equal(modules.house, undefined)
  assert.equal(modules.drive, undefined)
})

test('foreigners are taxed without citizen-only reliefs', () => {
  const c = planOnboarding({ monthlySalary: '12000', age: '40', residency: 'citizen' }, {}).modules.tax
  const f = planOnboarding({ monthlySalary: '12000', age: '40', residency: 'foreigner' }, {}).modules.tax
  assert.equal(c.annualTax, calcTax({ monthlySalary: 12000, age: 40 }).tax)
  assert.equal(f.annualTax, calcTax({ monthlySalary: 12000, age: 40, isForeigner: true }).tax)
})

test('existing synced numbers are kept; only answered fields change', () => {
  const existing = { house: { cashProceeds: 120000, totalCPFRefund: 80000, propertyValue: 1, savedAt: 1, inputs: { x: 1 } } }
  const { modules } = planOnboarding({ home: 'private', homeValue: '900000' }, existing)
  assert.equal(modules.house.cashProceeds, 120000)
  assert.equal(modules.house.totalCPFRefund, 80000)
  assert.equal(modules.house.propertyValue, 900000)
  assert.equal(modules.house.inputs, undefined)
  assert.equal(modules.house.savedAt, undefined)
})

test('a tool\'s typed inputs are never overwritten', () => {
  const existing = { tax: { inputs: { monthlySalary: '9500', srsContribution: '5000' } } }
  const { inputs } = planOnboarding({ monthlySalary: '8000', age: '34' }, existing)
  assert.equal(inputs.tax.monthlySalary, '9500')
  assert.equal(inputs.tax.srsContribution, '5000')
  assert.equal(inputs.tax.age, '34')
})

test('applyOnboarding performs every write and reports failure', () => {
  const calls: any[] = []
  const store = { saveModule: (t: any, v: any) => { calls.push(['m', t]); return true }, saveToolInputs: (t: any) => { calls.push(['i', t]); return t !== 'drive' } }
  const plan = planOnboarding((FULL as any), {})
  assert.equal(applyOnboarding(plan, store), false)
  assert.equal(calls.filter((c) => c[0] === 'm').length, 5)
  assert.ok(calls.some((c) => c[0] === 'i' && c[1] === 'tax'))
})

// ─── re-running setup ("Update my numbers") ───────────────────────────

/** Apply a plan to plain data the way the profile store does. */
function applyTo(d: Record<string, any>, plan: any) {
  const out: Record<string, any> = structuredClone(d)
  applyOnboarding(plan, {
    clearSynced: (t: string) => { out[t] = out[t]?.inputs ? { inputs: out[t].inputs } : null; return true },
    saveModule: (t: string, v: any) => { out[t] = { ...out[t], ...v, savedAt: 1 }; return true },
    saveToolInputs: (t: string, i: any) => { out[t] = { ...out[t], inputs: i }; return true },
  })
  return out
}
const first = () => applyTo({}, planOnboarding(FULL as any, {}))
const rerun = (d: Record<string, any>, change: Record<string, any>) => planOnboarding({ ...answersFrom(d), ...change } as any, d)

test('answers survive a round trip through the profile', () => {
  const a = answersFrom(first())
  assert.equal(a.monthlySalary, '8000')
  assert.equal(a.home, 'hdb')
  assert.equal(a.car, 'own')
  assert.equal(a.monthlySpend, '3000')
})

test('a changed answer reaches the tools whose form still showed the old one', () => {
  const p = rerun(first(), { monthlySalary: '10000', cpfOA: '95000', investments: '70000' })
  assert.equal(p.inputs.tax.monthlySalary, '10000')
  assert.equal(p.inputs.drive.salaryRaw, '10000')
  assert.equal(p.inputs.retire.salary, '10000')
  assert.equal(p.inputs.retire.startingOA, '95000')
  assert.equal(p.inputs.retire.investmentStart, '70000')
  assert.equal(p.inputs.retire.startingSA, '60000')
})

test('a different figure typed in a tool survives a changed answer', () => {
  const d = first()
  d.tax.inputs.monthlySalary = '8,500'
  const p = rerun(d, { monthlySalary: '10000' })
  assert.equal(p.inputs.tax?.monthlySalary ?? '8,500', '8,500')
  assert.equal(p.inputs.retire.salary, '10000')
})

test('re-running without changes clears nothing and touches no form', () => {
  const p = rerun(first(), {})
  assert.deepEqual(p.clears, [])
  assert.deepEqual(p.inputs, {})
})

test('selling the car or home removes it; the tool forms are kept', () => {
  const d = first()
  const after = applyTo(d, rerun(d, { car: 'none', home: 'none' }))
  assert.equal(after.drive.carValue, undefined)
  assert.deepEqual(after.drive.inputs, d.drive.inputs)
  assert.equal(after.house, null)
  const s = buildBaselineState(after)
  assert.equal(calcTDSR(s).obligations, 0)
  assert.equal(calcNetWorth(s).netWorth, 90_000 + 60_000 + 40_000 + 40_000)
})

test('selling the home keeps the proceeds of a HouseMuch sale', () => {
  const d = first()
  d.house.cashProceeds = 120_000
  const after = applyTo(d, rerun(d, { home: 'none' }))
  assert.equal(after.house.cashProceeds, 120_000)
  assert.equal(after.house.propertyValue, 0)
  assert.equal(answersFrom(after).home, 'none')
})

test('a home slot holding only sale proceeds is not mistaken for a home you own', () => {
  const d = { house: { cashProceeds: 120_000, savedAt: 1 } }
  assert.equal(answersFrom(d).home, 'none')
  assert.deepEqual(planOnboarding(answersFrom(d) as any, d).clears, [])
})

test('emptying a filled-in field removes that figure', () => {
  const p = rerun(first(), { homeLoan: '', homeInstalment: '', monthlySpend: '' })
  assert.equal(p.modules.house.outstandingBalance, 0)
  assert.equal(p.modules.house.monthlyInstalment, 0)
  assert.equal(p.modules.flow.livingExpenses, 0)
  assert.equal(p.modules.house.propertyValue, 650_000)
})

test('emptying the salary drops the tax figures too', () => {
  const p = rerun(first(), { monthlySalary: '' })
  assert.deepEqual(p.clears, ['tax'])
  assert.equal(p.modules.retire.salary, 0)
})

test('cash and the CPF part of the mortgage are recorded', () => {
  const { modules } = planOnboarding({ ...FULL, cash: '60k', homeCpf: '1,000' } as any, {})
  assert.equal(modules.flow.liquidSavings, 60_000)
  assert.equal(modules.house.cpfServicing, 1_000)
})

test('the Capacity form is updated once it exists, never created half-empty', () => {
  assert.equal(planOnboarding({ ...FULL, cash: '60000' } as any, {}).inputs.flow, undefined)
  const d = applyTo({}, planOnboarding({ ...FULL, cash: '60000' } as any, {}))
  d.flow.inputs = { liquidSavings: '60000', quickAmount: '3000', salary: '8000' }
  const p = rerun(d, { cash: '75000' })
  assert.equal(p.inputs.flow.liquidSavings, '75000')
  assert.equal(p.inputs.flow.quickAmount, '3000')
})

test('saving setup again keeps the reliefs TaxWise was told about', () => {
  const first = planOnboarding({ age: '34', monthlySalary: '7000' })
  const withSrs = { tax: { ...first.modules.tax, inputs: { ...first.inputs.tax, srsContribution: '15300' } }, retire: first.modules.retire }
  const held = answersFrom(withSrs) as OnboardingAnswers
  const again = planOnboarding(held, withSrs)
  assert.ok(again.modules.tax.annualTax < first.modules.tax.annualTax)
  const raised = planOnboarding({ ...held, monthlySalary: '9000' }, withSrs)
  const plain = planOnboarding({ age: '34', monthlySalary: '9000' })
  assert.ok(raised.modules.tax.annualTax > again.modules.tax.annualTax && raised.modules.tax.annualTax < plain.modules.tax.annualTax)
})
