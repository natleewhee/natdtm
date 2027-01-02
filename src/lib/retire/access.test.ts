import { test } from 'node:test'
import assert from 'node:assert/strict'
import { calcRetirement } from './calc.ts'
import { calcCpfAccess, withdrawableAt55, withdrawableAfter55 } from './access.ts'
import { prevailingFRS } from './cpf.ts'

const near = (a: number, b: number, tol = 1) => assert.ok(Math.abs(a - b) <= tol, `${a} ≈ ${b}`)
const BASE = {
  currentAge: 35, retirementAge: 45, lifeExpectancy: 95, currentYear: 2026,
  salary: 8000, salaryGrowthRate: 3, startingOA: 200_000, startingSA: 150_000, startingMA: 50_000,
  investmentStart: 20_000, investmentMonthly: 600, investmentReturn: 4,
  desiredMonthlyWithdrawal: 1_500, inflationRate: 2.5, swr: 3,
}

test('withdrawableAt55: the excess over the FRS, at least S$5,000, never more than there is', () => {
  assert.equal(withdrawableAt55(300_000, 220_400), 79_600)
  assert.equal(withdrawableAt55(150_000, 220_400), 5_000)
  assert.equal(withdrawableAt55(2_000, 220_400), 2_000)
})

test('retiring at 45 with enough in total but mostly in CPF is not on track, and says when the money runs out', () => {
  const r = calcRetirement(BASE)
  assert.ok(r.target.gap! <= 0, 'the total alone would have passed')
  assert.equal(r.target.onTrack, false)
  assert.ok(r.access.shortfallAge! > 45 && r.access.shortfallAge! <= 65, String(r.access.shortfallAge))
  near(r.access.spendableAtRetirement, r.accumulation.investmentFinal)
  assert.ok(r.target.extraMonthlyNeeded! > 0)
})

test('the extra investment it asks for is exactly enough to reach 65', () => {
  const r = calcRetirement(BASE)
  const run = (extra: number) => calcCpfAccess(
    { ...BASE, retirementYear: 2036 },
    { ...r.accumulation, investmentFinal: r.accumulation.investmentFinal + extra },
    r.target.inflatedMonthlyWithdrawal,
  )
  assert.equal(run(r.access.extraAtRetirement + 1).shortfallAge, null)
  assert.notEqual(run(r.access.extraAtRetirement - 100).shortfallAge, null)
})

test('retiring at 65 or later is unaffected', () => {
  const r = calcRetirement({ ...BASE, retirementAge: 65 })
  assert.equal(r.access.shortfallAge, null)
  assert.equal(r.access.lockedAtRetirement, 0)
  assert.equal(r.target.onTrack, r.target.gap! <= 0)
})

test('someone living off investments alone until 65 stays on track', () => {
  const r = calcRetirement({ ...BASE, investmentStart: 1_500_000 })
  assert.equal(r.access.shortfallAge, null)
  assert.equal(r.target.onTrack, true)
})

test('retiring between 55 and 65 can spend only what is above the frozen FRS', () => {
  const acc = { oaFinal: 79_600, saFinal: 220_400, maFinal: 0, investmentFinal: 50_000, frozenFRS: prevailingFRS(2026) }
  const a = calcCpfAccess({ retirementAge: 57, retirementYear: 2028, lifeExpectancy: 90, inflationRate: 0, investmentReturn: 0 }, acc, 2_000)
  near(a.spendableAtRetirement, 50_000 + 79_600)
  near(a.lockedAtRetirement, 220_400)
  assert.equal(a.shortfallAge, 63) // 129,600 covers 5.4 years at 24,000 a year
  near(a.extraAtRetirement, 8 * 24_000 - 129_600)
})

test('a foreigner earns no CPF contributions', () => {
  const r = calcRetirement({ ...BASE, isForeigner: true, startingOA: 0, startingSA: 0, startingMA: 0 })
  assert.equal(r.accumulation.cpfTotalFinal, 0)
  assert.ok(calcRetirement({ ...BASE, startingOA: 0, startingSA: 0, startingMA: 0 }).accumulation.cpfTotalFinal > 0)
})

test('after 55 the Retirement Account stays in, with its interest and top-ups', () => {
  assert.equal(withdrawableAfter55(80_000, 220_400, 220_400), 80_000)
  assert.equal(withdrawableAfter55(80_000, 270_000, 220_400), 80_000, 'interest above the FRS is not spendable')
  assert.equal(withdrawableAfter55(30_000, 200_400, 220_400), 10_000, 'the OA fills the gap to the FRS first')
  assert.equal(withdrawableAfter55(12_000, 100_000, 220_400), 5_000)
  assert.equal(withdrawableAfter55(3_000, 100_000, 220_400), 3_000)
  const r = calcRetirement({ ...BASE, currentAge: 54, retirementAge: 62 })
  near(r.access.lockedAtRetirement, r.accumulation.saFinal)
})
