import { test } from 'node:test'
import assert from 'node:assert/strict'
import { openCapacity, newerElsewhere } from './synced.ts'

const house = { monthlyInstalment: 2000, outstandingBalance: 400_000, rate: 2.6, cpfServicing: 900, savedAt: 1 }
const drive = { monthlyInstalment: 1500, source: 'manual', savedAt: 1 }

test('the first visit fills in what the other tools know', () => {
  const f = openCapacity(null, { house, drive, retire: { salary: 8000, savedAt: 1 }, tax: { age: 34, annualTax: 3000 } })
  assert.equal(f.hasHouse, true); assert.equal(f.monthlyInstalment, '2000'); assert.equal(f.rate, '2.6')
  assert.equal(f.hasCar, true); assert.equal(f.carInstalment, '1500')
  assert.equal(f.salary, '8000'); assert.equal(f.salaryPrefilled, true); assert.equal(f.age, '34')
  assert.equal(f.taxSource, 'auto'); assert.equal(f.annualTax, '3000')
})

test('untouched figures follow the other tools; typed ones stay', () => {
  const first = openCapacity(null, { house, drive, retire: { salary: 8000, savedAt: 1 } })
  const saved = { ...first, monthlyInstalment: '1800' }
  const f = openCapacity(saved, { house: { ...house, monthlyInstalment: 2100, outstandingBalance: 390_000 }, drive: { ...drive, monthlyInstalment: 1200 }, retire: { salary: 9000, savedAt: 2 } })
  assert.equal(f.salary, '9000')
  assert.equal(f.outstandingBalance, '390000')
  assert.equal(f.carInstalment, '1200')
  assert.equal(f.monthlyInstalment, '1800', 'typed')
  assert.deepEqual(newerElsewhere(f, ['monthlyInstalment', 'outstandingBalance']), { monthlyInstalment: '2100' })
})

test('a loan that turns up later is switched on once; switched off, it stays off', () => {
  const first = openCapacity(null, {})
  assert.ok(!first.hasCar); assert.equal(first.taxSource, 'manual')
  const later = openCapacity(first, { drive, tax: { annualTax: 500 } })
  assert.equal(later.hasCar, true); assert.equal(later.taxSource, 'auto')
  const off = openCapacity({ ...later, hasCar: false }, { drive })
  assert.equal(off.hasCar, false)
})

test('a sold car or home leaves with its figures, unless they were typed over', () => {
  const first = openCapacity(null, { house, drive })
  const gone = openCapacity(first, {})
  assert.equal(gone.hasCar, false); assert.equal(gone.carInstalment, '')
  assert.equal(gone.hasHouse, false); assert.equal(gone.monthlyInstalment, '')
  assert.equal(openCapacity({ ...first, carInstalment: '999' }, {}).hasCar, true)
})

test('a form saved before this existed keeps its figures, and the newer ones are offered', () => {
  const old = { salary: '7000', hasHouse: true, houseSource: 'auto', outstandingBalance: '410000', monthlyInstalment: '1900', rate: '2.60', cpfServicing: '900' }
  const f = openCapacity(old, { house, retire: { salary: 8000, savedAt: 1 } })
  assert.equal(f.salary, '7000'); assert.equal(f.monthlyInstalment, '1900')
  assert.deepEqual(newerElsewhere(f, ['outstandingBalance', 'monthlyInstalment', 'rate', 'cpfServicing']), { outstandingBalance: '400000', monthlyInstalment: '2000' })
})

test('the salary typed here is never taken for another tool\'s', () => {
  const typed = { ...openCapacity(null, {}), salary: '9000' }
  const again = openCapacity(typed, { flow: { inputs: typed, inputsSavedAt: 5 } })
  assert.equal(openCapacity(again, { tax: { inputs: { monthlySalary: '8000' }, inputsSavedAt: 9 }, flow: { inputs: again, inputsSavedAt: 5 } }).salary, '9000')
})

test('a cleared figure stays cleared, and a sum worked out in another mode is not read back', () => {
  const first = openCapacity(null, { house, drive, insure: { monthlyPremium: 300 } })
  const f = openCapacity({ ...first, cpfServicing: '', carInstalment: '', insurancePremium: '' }, { house, drive, insure: { monthlyPremium: 300 } })
  assert.deepEqual([f.cpfServicing, f.carInstalment, f.insurancePremium], ['', '', ''])
  const detailed = openCapacity({ ...first, quickAmount: '2000', livingMode: 'detailed', synced: { ...first.synced, quickAmount: '2000' } }, { flow: { livingExpenses: 3100 } })
  assert.equal(detailed.quickAmount, '2000')
})

test('a home set up without a rate still leaves when sold, and takes a rate given later', () => {
  const noRate = { monthlyInstalment: 2000, outstandingBalance: 400_000 }
  const saved = { ...openCapacity(null, { house: noRate }), rate: '2.60' }
  assert.equal(openCapacity(saved, {}).hasHouse, false)
  assert.equal(openCapacity(saved, { house: { ...noRate, rate: 1.8 } }).rate, '1.8')
})

test('a car nobody has confirmed as theirs is not counted', () => {
  assert.ok(!openCapacity(null, { drive: { ...drive, source: 'auto' } }).hasCar)
})
