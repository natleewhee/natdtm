import { test } from 'node:test'
import assert from 'node:assert/strict'
import { planSalary } from './salary.ts'

const d = {
  retire: { salary: 7000, oaBalance: 60_000, source: 'onboarding', inputs: { salary: '7000', retirementAge: '62' } },
  drive: { salary: 7000, carValue: 60_000, source: 'auto', inputs: { salaryRaw: '6500' } },
  flow: { livingExpenses: 2500, inputs: { salary: '7000' } },
}

test('a new salary reaches every slot, and only the forms that showed the old one', () => {
  const p = planSalary(d, 9000)
  assert.equal(p.modules.retire.salary, 9000)
  assert.equal(p.modules.retire.oaBalance, 60_000)
  assert.equal(p.modules.drive.salary, 9000)
  assert.equal(p.modules.drive.source, 'auto', 'must not confirm an unconfirmed car')
  assert.deepEqual(p.inputs.retire, { salary: '9000', retirementAge: '62' })
  assert.equal(p.inputs.flow.salary, '9000')
  assert.equal(p.inputs.drive, undefined)
})

test('the same salary, or none, writes nothing; a first salary is saved', () => {
  for (const s of [7000, 0, NaN]) assert.deepEqual(planSalary(d, s), { clears: [], modules: {}, inputs: {} })
  const first = planSalary({}, 5000)
  assert.equal(first.modules.retire.salary, 5000)
  assert.deepEqual(first.inputs, {})
})
