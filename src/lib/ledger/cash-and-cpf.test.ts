// Net worth counts cash; "Free to invest" charges only the cash part of a
// mortgage; the OA part comes out of the OA balance instead.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildBaselineState, buildCapacitySchedule, calcInvestmentCapacity, calcMonthlySurplus, calcMSR, calcNetWorth, calcTDSR } from './calc.ts'
import { summarise } from './summary.ts'
import { buildRetireAssumptions, buildScenarioBaseState, followSynced, positionFromSaved, positionFromStore, positionToSave } from './scenario/adapt.ts'
import { projectGoal } from '../shared/goal.ts'
import { changeSince, cashNewlyCounted, recordPoint } from '../shared/history.ts'

const DAY = 86_400_000
const d = (over: Record<string, any> = {}): Record<string, any> => ({
  retire: { salary: 8_000, oaBalance: 60_000, saBalance: 50_000, maBalance: 20_000, investmentBalance: 40_000, savedAt: 1 },
  house: { propertyValue: 650_000, outstandingBalance: 300_000, monthlyInstalment: 1_400, propertyType: 'hdb', tenureRemaining: 20, savedAt: 1 },
  flow: { livingExpenses: 2_500, savedAt: 1 },
  ...over,
})
const tile = (n: any, id: string) => summarise(n).tiles.find((t) => t.id === id)!

test('cash savings count towards net worth, and the tile says so', () => {
  assert.equal(calcNetWorth(buildBaselineState(d())).netWorth, 520_000)
  const withCash = d({ flow: { livingExpenses: 2_500, liquidSavings: 120_000, savedAt: 1 } })
  assert.equal(calcNetWorth(buildBaselineState(withCash)).netWorth, 640_000)
  assert.equal(tile(withCash, 'netWorth').value, 640_000)
  assert.match(tile(withCash, 'netWorth').sub, /cash/)
  assert.equal(tile({ flow: { liquidSavings: 9_000, savedAt: 1 } }, 'netWorth').value, 9_000)
})

test('an instalment paid from CPF OA does not reduce free-to-invest, but still counts for TDSR and MSR', () => {
  const cash = buildBaselineState(d())
  const cpf = buildBaselineState(d({ house: { ...d().house, cpfServicing: 1_400 } }))
  assert.equal(calcInvestmentCapacity(cash), 8_000 * 0.8 - 1_400 - 2_500)
  assert.equal(calcInvestmentCapacity(cpf), 8_000 * 0.8 - 2_500)
  assert.equal(calcTDSR(cpf).tdsr, calcTDSR(cash).tdsr)
  assert.equal(calcMSR(cpf).msr, calcMSR(cash).msr)
  assert.deepEqual(buildCapacitySchedule(cpf, 2), [3_900, 3_900])
})

test('the CPF part is capped at the instalment, and falls back to the Capacity module\'s figure', () => {
  assert.equal(buildBaselineState(d({ house: { ...d().house, cpfServicing: 9_999 } })).house.cpfServicing, 1_400)
  assert.equal(buildBaselineState(d({ flow: { housingCpf: 900 } })).house.cpfServicing, 900)
  assert.equal(buildBaselineState(d({ house: { ...d().house, cpfServicing: 0 }, flow: { housingCpf: 900 } })).house.cpfServicing, 0)
})

test('spending more than you earn shows a shortfall, not S$0', () => {
  const over = d({ flow: { livingExpenses: 6_000, savedAt: 1 } })
  assert.equal(calcMonthlySurplus(buildBaselineState(over)), -1_000)
  assert.equal(calcInvestmentCapacity(buildBaselineState(over)), 0)
  const t = tile(over, 'capacity')
  assert.deepEqual([t.label, t.value, t.tone], ['Short each month', 1_000, 'warn'])
})

test('MyLedger draws the CPF part out of OA until the loan ends, so it is not counted twice', () => {
  const a = buildRetireAssumptions(d({ house: { ...d().house, cpfServicing: 1_000 } }), { currentAge: 35, retirementAge: 65 })
  assert.equal(a.housingOaMonthly, 1_000)
  assert.equal(a.housingOaUntilAge, 55)
  const none = buildRetireAssumptions(d(), { currentAge: 35, retirementAge: 65 })
  assert.equal(none.housingOaMonthly, 0)
  assert.equal(none.housingOaUntilAge, null)
})

test('MyLedger starts from the saved cash', () => {
  const n = d({ flow: { liquidSavings: 30_000 } })
  assert.equal(positionFromStore(n).cash, '30000')
  assert.equal(buildScenarioBaseState(n, {}).startingCash, 30_000)
  assert.equal(buildScenarioBaseState(n, { cash: '5000' }).startingCash, 5_000)
})

test('a saved MyLedger position keeps edits but follows the other tools for the rest', () => {
  const synced = { cpfOa: '60000', cash: '10000', investments: '40000' }
  const saved = positionToSave({ cpfOa: '60000', cash: '25000', investments: '40000' }, synced)
  assert.deepEqual(saved, { cpfOa: '', cash: '25000', investments: '' })
  const later = { cpfOa: '90000', cash: '12000', investments: '70000' }
  assert.deepEqual(positionFromSaved(later, saved), { cpfOa: '90000', cash: '25000', investments: '70000' })
  assert.deepEqual(followSynced({ cpfOa: '60000', cash: '25000', investments: '40000' }, synced, later), { cpfOa: '90000', cash: '25000', investments: '70000' })
})

test('the first change that includes cash is labelled; later ones are not', () => {
  const old = recordPoint([], 520_000, DAY * 100)
  const a = recordPoint(old, 640_000, DAY * 101, 120_000)
  assert.equal(cashNewlyCounted(changeSince(a, 30, DAY * 101)!.from, a[1]), true)
  const b = recordPoint(a.slice(1), 650_000, DAY * 102, 130_000)
  assert.equal(cashNewlyCounted(b[0], b[1]), false)
})

test('a goal\'s pace ignores points from before cash was counted', () => {
  const now = DAY * 160
  const before = [{ t: DAY * 100, nw: 520_000 }]
  const jump = [...before, { t: DAY * 160, nw: 640_000, cash: 120_000 }]
  assert.equal(projectGoal(jump, 1_000_000, now)!.status, 'need-more-data')
  const later = [...before, { t: DAY * 130, nw: 640_000, cash: 120_000 }, { t: now, nw: 643_000, cash: 120_000 }]
  assert.equal(Math.round(projectGoal(later, 1_000_000, now)!.perMonth!), 3_000)
})
