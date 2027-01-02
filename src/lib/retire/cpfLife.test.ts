import { test } from 'node:test'
import assert from 'node:assert/strict'
import { estimateCpfLife, projectRaAt55, raFromRetirementBalance, cpfLifeFromRetirementBalances, payoutAtStartAge, CPF_LIFE_TABLE_2026, CPF_LIFE_RA_GROWTH_55_TO_65 } from './cpfLife.ts'
import { calcRetirement } from './calc.ts'
import { prevailingFRS, CPF_FRS_BASE } from './cpf.ts'

test("CPF Board's 2026 table: BRS, FRS and ERS payouts from 65 and 70", () => {
  assert.deepEqual(CPF_LIFE_TABLE_2026.map((r) => [r.ra55, r.from65, r.from70]), [[110_200, 950, 1_280], [220_400, 1_780, 2_380], [440_800, 3_440, 4_580]])
  assert.equal(CPF_FRS_BASE, 220_400)
})

test('the 2026 cohort reads the table exactly at each sum', () => {
  assert.equal(estimateCpfLife(110_200, 2026).monthlyFrom65, 950)
  assert.equal(estimateCpfLife(220_400, 2026).monthlyFrom65, 1_780)
  assert.equal(estimateCpfLife(440_800, 2026).monthlyFrom70, 4_580)
  // Halfway between BRS and FRS is halfway between their payouts.
  assert.equal(estimateCpfLife(165_300, 2026).monthlyFrom65, 1_365)
  assert.equal(estimateCpfLife(0, 2026).monthlyFrom65, 0)
  assert.equal(estimateCpfLife(220_400, 2026).year65, 2036)
})

test('a later cohort at its own FRS gets the FRS payout scaled by the same growth', () => {
  const frs = prevailingFRS(2046)
  const e = estimateCpfLife(frs, 2046)
  assert.equal(e.frs, frs)
  assert.ok(Math.abs(e.monthlyFrom65 - 1_780 * frs / 220_400) <= 1)
})

test('RA at 55 is OA + SA up to the FRS, grown to 55 on interest when retiring early', () => {
  const full = projectRaAt55({ currentAge: 40, currentYear: 2027, atRetirement: { oa: 300_000, sa: 200_000, ma: 0, age: 55 } })
  assert.equal(full?.year55, 2042)
  assert.equal(Math.round(full!.raAt55), Math.round(prevailingFRS(2042)))
  const part = projectRaAt55({ currentAge: 40, currentYear: 2027, atRetirement: { oa: 30_000, sa: 50_000, ma: 0, age: 55 } })
  assert.equal(part?.raAt55, 80_000)
  const early = projectRaAt55({ currentAge: 40, currentYear: 2027, atRetirement: { oa: 20_000, sa: 40_000, ma: 30_000, age: 50 } })
  assert.ok(early!.raAt55 > 60_000 && early!.raAt55 < 80_000)
  assert.equal(raFromRetirementBalance({ currentAge: 66, currentYear: 2027, age: 66, sa: 300_000 }), null)
})

test('someone already 60 has their SA read as the RA and discounted back to 55', () => {
  const r = raFromRetirementBalance({ currentAge: 60, currentYear: 2027, age: 60, sa: 220_400 * Math.sqrt(CPF_LIFE_RA_GROWTH_55_TO_65) })
  assert.equal(Math.round(r!.raAt55), 220_400)
  assert.equal(r!.year55, 2022)
})

test('calcRetirement reports CPF LIFE beside the verdict and leaves the verdict alone', () => {
  const inputs = {
    currentAge: 35, retirementAge: 60, lifeExpectancy: 90, currentYear: 2027,
    salary: 7_000, salaryGrowthRate: 2, startingOA: 60_000, startingSA: 40_000, startingMA: 30_000,
    investmentStart: 50_000, investmentMonthly: 1_000, investmentReturn: 3,
    desiredMonthlyWithdrawal: 3_000, inflationRate: 2.5, swr: 3,
  }
  const r = calcRetirement(inputs)
  assert.ok(r.cpfLife)
  assert.equal(r.cpfLife!.year65, 2057)
  assert.ok(r.cpfLife!.monthlyFrom65 > 1_000)
  assert.ok(r.cpfLife!.shareOfWithdrawal > 0 && r.cpfLife!.shareOfWithdrawal < 2)
  // Without top-ups the RA can't exceed that cohort's FRS. Read back from 60 on
  // CPF's rounded growth figure, it lands within half a percent of it.
  assert.ok(Math.abs(r.cpfLife!.raAt55 / r.cpfLife!.frs - 1) < 0.005)
  assert.equal(calcRetirement({ ...inputs, isForeigner: true, startingOA: 0, startingSA: 0, startingMA: 0 }).cpfLife, null)
})

test('the verdict counts CPF LIFE: a smaller nest egg on a pot without the RA', () => {
  const i = {
    currentAge: 45, retirementAge: 60, lifeExpectancy: 90, currentYear: 2027,
    salary: 10_000, salaryGrowthRate: 2, startingOA: 150_000, startingSA: 180_000, startingMA: 60_000,
    investmentStart: 0, investmentMonthly: 0, investmentReturn: 3,
    desiredMonthlyWithdrawal: 4_000, inflationRate: 2.5, swr: 3,
  }
  const r = calcRetirement(i)
  const life = r.cpfLife!
  const a = r.accumulation
  // The RA that buys CPF LIFE leaves the pot you draw down.
  assert.ok(Math.abs(r.target.projectedPortfolio - (a.investmentFinal + a.oaFinal + a.saFinal - life.committedAtRetirement)) < 1)
  assert.equal(life.committedAtRetirement, a.saFinal)
  // Its value after inflation comes off the withdrawal before sizing the nest egg.
  assert.ok(life.valueInRetirementDollars > 0 && life.valueInRetirementDollars < life.monthlyFrom65)
  assert.ok(Math.abs(r.target.netMonthlyWithdrawal - (r.target.inflatedMonthlyWithdrawal - life.valueInRetirementDollars)) < 1e-6)
  assert.ok(Math.abs(r.target.requiredNestEgg - r.target.netMonthlyWithdrawal * 12 / 0.03) < 1e-6)
})

test('retiring before 55, only the part that will form the RA is set aside', () => {
  const r = calcRetirement({
    currentAge: 40, retirementAge: 50, lifeExpectancy: 90, currentYear: 2027,
    salary: 12_000, startingOA: 150_000, startingSA: 120_000, startingMA: 60_000,
    investmentStart: 800_000, investmentMonthly: 3_000, investmentReturn: 3,
    desiredMonthlyWithdrawal: 4_000, inflationRate: 2.5, swr: 3,
  })
  const a = r.accumulation
  assert.ok(r.cpfLife!.committedAtRetirement > 0)
  assert.ok(r.cpfLife!.committedAtRetirement < a.oaFinal + a.saFinal)
  assert.ok(Math.abs(r.cpfLife!.committedAtRetirement - r.cpfLife!.raAt55 / Math.pow(1.04, 5)) < 1)
})

test('payoutAtStartAge: CPF\'s own figures at 65 and 70, a steady step between', () => {
  assert.equal(payoutAtStartAge(1_780, 2_380, 65), 1_780)
  assert.equal(payoutAtStartAge(1_780, 2_380, 70), 2_380)
  const p67 = payoutAtStartAge(1_780, 2_380, 67)
  assert.equal(p67, Math.round(1_780 * Math.pow(2_380 / 1_780, 2 / 5)))
  assert.ok(p67 > 1_780 && p67 < 2_380)
  // Outside 65 to 70 it clamps; no payout without both figures.
  assert.equal(payoutAtStartAge(1_780, 2_380, 60), 1_780)
  assert.equal(payoutAtStartAge(1_780, 2_380, 75), 2_380)
  assert.equal(payoutAtStartAge(0, 2_380, 67), 0)
})

test('RetireWell: a later CPF LIFE start pays more a month, from later, and the depletion check follows it', () => {
  const inputs = {
    currentAge: 40, retirementAge: 60, lifeExpectancy: 95, currentYear: 2027,
    salary: 7_000, salaryGrowthRate: 3, annualBonus: 0, startingOA: 80_000, startingSA: 40_000, startingMA: 30_000,
    investmentStart: 50_000, investmentMonthly: 800, investmentReturn: 4,
    desiredMonthlyWithdrawal: 4_000, inflationRate: 2.5, swr: 3.5,
  }
  const at65 = calcRetirement(inputs).cpfLife!
  const at70 = calcRetirement({ ...inputs, cpfLifeStartAge: 70 }).cpfLife!
  assert.equal(at65.startAge, 65)
  assert.equal(at65.monthlyAtStart, at65.monthlyFrom65)
  assert.equal(at70.startAge, 70)
  assert.equal(at70.monthlyAtStart, at70.monthlyFrom70)
  assert.equal(at70.yearStart, at65.yearStart + 5)
  assert.ok(at70.monthlyAtStart > at65.monthlyAtStart)
  // The same Retirement Account buys it either way.
  assert.equal(at70.committedAtRetirement, at65.committedAtRetirement)
  // No payout is counted before the start age in the year-by-year check.
  const d70 = calcRetirement({ ...inputs, cpfLifeStartAge: 70 }).depletion.rows
  const d65 = calcRetirement(inputs).depletion.rows
  const at = (rows: { age: number, balance: number }[], age: number) => rows.find((r) => r.age === age)?.balance ?? 0
  assert.equal(at(d70, 65), at(d65, 65))
  assert.ok(at(d70, 70) < at(d65, 70))
})

const WORKING = {
  currentAge: 57, retirementAge: 65, lifeExpectancy: 90, currentYear: 2027, salary: 7_000, salaryGrowthRate: 2,
  startingOA: 60_000, startingSA: 120_000, startingMA: 60_000, investmentStart: 100_000, investmentMonthly: 500,
  investmentReturn: 3, desiredMonthlyWithdrawal: 3_000, inflationRate: 2.5, swr: 3,
}

test('between 55 and 64, work still to come and top-ups raise the CPF LIFE payout', () => {
  const stopNow = calcRetirement({ ...WORKING, retirementAge: 58 }).cpfLife!
  const workOn = calcRetirement(WORKING).cpfLife!
  const topUps = calcRetirement({ ...WORKING, rstuAmount: 24_000, rstuFrequency: 'annual' }).cpfLife!
  assert.ok(workOn.monthlyFrom65 > stopNow.monthlyFrom65)
  assert.ok(topUps.monthlyFrom65 > workOn.monthlyFrom65 + 300)
})

test('RetireWell and the MyLedger planner read the same CPF LIFE from the same balances', () => {
  for (const [currentAge, retirementAge] of [[35, 50], [35, 55], [35, 60], [54, 62], [57, 65], [57, 68]]) {
    const r = calcRetirement({ ...WORKING, currentAge, retirementAge })
    const a = r.accumulation
    const planner = cpfLifeFromRetirementBalances({
      currentAge, retirementAge, currentYear: 2027, oa: a.oaFinal, sa: a.saFinal, ma: a.maFinal,
      saAt65: a.timeline.find((t: any) => t.age >= 64.95)?.sa,
    })!
    assert.equal(planner.monthlyFrom65, r.cpfLife!.monthlyFrom65, `${currentAge} to ${retirementAge}`)
    assert.ok(Math.abs(planner.committed - r.cpfLife!.committedAtRetirement) < 1)
  }
})

test('money added to the Retirement Account after 65 stays in the pot you draw on', () => {
  const at = (rstuAmount: number) => calcRetirement({ ...WORKING, currentAge: 64, retirementAge: 67, rstuAmount, rstuFrequency: 'annual' })
  const plain = at(0), topped = at(20_000)
  assert.ok(topped.accumulation.saFinal - topped.cpfLife!.committedAtRetirement > 40_000)
  assert.ok(topped.target.gap! < plain.target.gap! - 30_000)
})
