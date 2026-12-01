import { test } from 'node:test'
import assert from 'node:assert/strict'
import { taxInputsFromForm } from './fromForm.ts'
import { calcTax } from './calc.ts'

test('maps saved form strings to calcTax inputs', () => {
  const i = taxInputsFromForm({
    age: '34', residency: 'citizen', monthlySalary: '8,000', annualBonus: '16k', otherIncome: '',
    srsContribution: '5000', rstuSelf: '1000', rstuFamily: '2000', nsmanStatus: 'keyActive',
    childCount: '2', parentLivingWith: '1', parentNotLivingWith: '0', otherReliefs: '500',
    handicappedParentLivingWith: '1', handicappedParentNotLivingWith: '', parentSharePct: '50', incomeYear: '2026',
  })
  assert.deepEqual(i, {
    age: 34, isForeigner: false, monthlySalary: 8000, annualBonus: 16000, otherIncome: 0,
    srsContribution: 5000, rstuSelf: 1000, rstuFamily: 2000, nsmanStatus: 'keyActive',
    childCount: 2, parentReliefLivingWith: 1, parentReliefNotLivingWith: 0, otherReliefs: 500,
    handicappedParentLivingWith: 1, handicappedParentNotLivingWith: 0, parentReliefSharePct: 50, incomeYear: 2026,
  })
})

test('foreigner residency sets isForeigner', () => {
  assert.equal(taxInputsFromForm({ residency: 'foreigner' }).isForeigner, true)
  assert.equal(taxInputsFromForm({ residency: 'pr' }).isForeigner, false)
})

test('missing, null or empty input gives zeros and no NSman status', () => {
  for (const x of [undefined, null, {}]) {
    const i = taxInputsFromForm(x as any)
    assert.equal(i.monthlySalary, 0)
    assert.equal(i.age, 0)
    assert.equal(i.nsmanStatus, 'none')
    assert.equal(i.isForeigner, false)
  }
})

test('a saved courseFees value is ignored', () => {
  const i = taxInputsFromForm({ age: '35', monthlySalary: '9000', courseFees: '5000' })
  assert.ok(!('courseFees' in i))
  assert.equal(calcTax(i).tax, calcTax(taxInputsFromForm({ age: '35', monthlySalary: '9000' })).tax)
})

test('a blank parent share means 100%, not 0%, and an explicit 0 stays 0', () => {
  assert.equal(taxInputsFromForm({}).parentReliefSharePct, 100)
  assert.equal(taxInputsFromForm({ parentSharePct: '' }).parentReliefSharePct, 100)
  assert.equal(taxInputsFromForm({ parentSharePct: '0' }).parentReliefSharePct, 0)
})

test('incomeYear maps a year string to a number, and empty or junk to undefined', () => {
  assert.equal(taxInputsFromForm({ incomeYear: '2027' }).incomeYear, 2027)
  assert.equal(taxInputsFromForm({ incomeYear: 2026 }).incomeYear, 2026)
  for (const bad of [undefined, null, '', '  ', 'abc']) assert.equal(taxInputsFromForm({ incomeYear: bad }).incomeYear, undefined)
})
