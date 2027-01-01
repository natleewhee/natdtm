import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fillKnown, knownBasics, orKnown } from './basics.ts'

test('nothing known: every basic is blank', () => {
  for (const d of [null, undefined, {}]) {
    assert.deepEqual(knownBasics(d), { age: '', residency: '', monthlySalary: '', annualBonus: '', monthlySpend: '', outstandingDebt: '', monthlyLoans: '', propertyType: '', housingCpf: '', housingCpfYears: '', retirementAge: '', retirementSpend: '', planUntilAge: '' })
  }
})

test('the freshest figure wins, and zeros or blanks never do', () => {
  const b = knownBasics({
    retire: { savedAt: 10, salary: 9000 },
    drive: { savedAt: 20, salary: 9500 },
    tax: { savedAt: 30, age: 0, inputs: { age: '34', monthlySalary: '', residency: 'foreigner' } },
  })
  assert.equal(b.monthlySalary, '9500')
  assert.equal(b.age, '34')
  assert.equal(b.residency, 'foreigner')
})

test('a figure handed over by a tool beats a later form autosave', () => {
  assert.equal(knownBasics({ retire: { savedAt: 10, salary: 9000 }, tax: { inputsSavedAt: 99, inputs: { monthlySalary: '8000' } } }).monthlySalary, '9000')
})

test('a car nobody has confirmed is not counted as a debt', () => {
  assert.equal(knownBasics({ drive: { source: 'auto', loanOutstanding: 80000, monthlyInstalment: 1200 } }).outstandingDebt, '')
})

test('a filled field follows your numbers until you change it', () => {
  const r = fillKnown({ a: '96000', b: '50', c: '' }, { a: '108000', b: '60', c: '7' }, { a: '96000', b: '40' })
  assert.deepEqual(r.form, { a: '108000', b: '50', c: '7' })
  assert.equal(r.filled, true)
  assert.equal(fillKnown({ a: '1' }, { a: '' }).filled, false)
})

test('loans add the home and the car together', () => {
  const b = knownBasics({
    house: { savedAt: 1, propertyType: 'hdb', propertyValue: 650000, outstandingBalance: 300000, monthlyInstalment: 1400 },
    drive: { savedAt: 1, loanOutstanding: 40000, monthlyInstalment: 900 },
  })
  assert.equal(b.outstandingDebt, '340000')
  assert.equal(b.monthlyLoans, '2300')
  assert.equal(b.propertyType, 'hdb')
})

test('the default property type is not mistaken for owning a home', () => {
  assert.equal(knownBasics({ house: { savedAt: 1, propertyType: 'private', propertyValue: 0 } }).propertyType, '')
})

test('a typed value is never replaced', () => {
  assert.equal(orKnown('8000', '9000'), '8000')
  assert.equal(orKnown('', '9000'), '9000')
  assert.equal(orKnown(undefined, ''), '')
})

test('retirement plans carry between RetireWell and MyLedger, the one saved last winning', () => {
  const b = knownBasics({
    retire: { inputsSavedAt: 100, inputs: { retirementAge: '60', desiredMonthlyWithdrawal: '4,000', lifeExpectancy: '95' } },
    ledger: { inputsSavedAt: 200, inputs: { assumptions: { retirementAge: '62', reference: '3500', lifeExpectancy: '' } } },
  })
  assert.equal(b.retirementAge, '62')
  assert.equal(b.retirementSpend, '3500')
  assert.equal(b.planUntilAge, '95')
})

test('CPF paying the home loan is known only for a home you own, and never above the instalment', () => {
  const house = { propertyValue: 600_000, monthlyInstalment: 1_500, cpfServicing: 1_200, tenureRemaining: 18.3 }
  assert.equal(knownBasics({ house }).housingCpf, '1200')
  assert.equal(knownBasics({ house }).housingCpfYears, '19')
  assert.equal(knownBasics({ house: { ...house, cpfServicing: null }, flow: { housingCpf: 2_000 } }).housingCpf, '1500')
  assert.equal(knownBasics({ house: { ...house, propertyValue: 0 } }).housingCpf, '')
  assert.equal(knownBasics({ house: { ...house, outstandingBalance: 0, monthlyInstalment: 0 } }).housingCpf, '', 'paid off')
})
