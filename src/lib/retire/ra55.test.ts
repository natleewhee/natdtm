import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formRetirementAccount, creditAfter55, prevailingFRS, CPF_RA_SHORTFALL_OA_KEEP } from './cpf.ts'
import { simulateAccumulation } from './calc.ts'

test('at 55 the RA takes SA first, then OA, up to the FRS', () => {
  assert.deepEqual(formRetirementAccount({ oa: 100_000, sa: 150_000, ma: 50_000 }, 220_400), { oa: 29_600, sa: 220_400, ma: 50_000 })
})

test('SA above the FRS moves to the OA', () => {
  assert.deepEqual(formRetirementAccount({ oa: 10_000, sa: 300_000, ma: 0 }, 220_400), { oa: 89_600, sa: 220_400, ma: 0 })
})

test('short of the FRS, up to S$5,000 stays in the OA', () => {
  assert.equal(CPF_RA_SHORTFALL_OA_KEEP, 5_000)
  assert.deepEqual(formRetirementAccount({ oa: 40_000, sa: 100_000, ma: 0 }, 220_400), { oa: 5_000, sa: 135_000, ma: 0 })
  assert.deepEqual(formRetirementAccount({ oa: 3_000, sa: 100_000, ma: 0 }, 220_400), { oa: 3_000, sa: 100_000, ma: 0 })
})

test('after 55 the RA share goes to the OA once the RA holds the FRS', () => {
  const full = creditAfter55({ oa: 0, sa: 220_400, ma: 10_000 }, { oa: 100, sa: 200, ma: 50 }, 83_000, 220_400)
  assert.deepEqual(full, { oa: 300, sa: 220_400, ma: 10_050 })
  const part = creditAfter55({ oa: 0, sa: 220_300, ma: 83_000 }, { oa: 100, sa: 200, ma: 50 }, 83_000, 220_400)
  // MediSave is full, so its 50 joins the RA share: 100 fills the RA, 150 goes to the OA.
  assert.deepEqual(part, { oa: 250, sa: 220_400, ma: 83_000 })
})

test('a projection across 55 leaves OA + SA unchanged by the transfer but caps the RA', () => {
  const inputs = { currentAge: 54, retirementAge: 56, currentYear: 2027, salary: 0, startingOA: 50_000, startingSA: 400_000, startingMA: 0 }
  const r = simulateAccumulation(inputs)
  const frs = prevailingFRS(2028)
  // Two years of 4% on at most the FRS (plus extra interest) stays well under the old uncapped SA.
  assert.ok(r.saFinal < frs * 1.1, `RA ${r.saFinal} vs FRS ${frs}`)
  assert.ok(r.oaFinal > 50_000 + (400_000 - frs) - 1)
})
