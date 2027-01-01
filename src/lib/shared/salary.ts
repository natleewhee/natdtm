// src/lib/shared/salary.ts
// A salary changed in TaxWise is your salary everywhere: the home page already
// takes its take-home pay and tax, so leaving the old gross figure behind gives
// a debt ratio and a CPF projection for a job you no longer have. Pure: returns
// writes in the shape applyOnboarding() performs.

import { parseMoneyOrNull } from './money.ts'

const fields = ['retire', 'drive', 'flow'] as const
const formKey = { retire: 'salary', drive: 'salaryRaw', flow: 'salary' } as const

export function planSalary(existing: Record<string, any>, salary: number) {
  const modules: Record<string, Record<string, any>> = {}
  const inputs: Record<string, Record<string, any>> = {}
  const old = existing.retire?.salary || existing.drive?.salary || 0
  if (!(salary > 0) || Math.round(old) === Math.round(salary)) return { clears: [], modules, inputs }

  // `retire` holds the salary every tool reads first; `drive` is its fallback.
  modules.retire = { ...existing.retire, salary, source: existing.retire?.source || 'auto' }
  if (existing.drive?.salary > 0) modules.drive = { ...existing.drive, salary }

  // A tool's form follows only while it still shows the old figure.
  for (const slot of fields) {
    const form = existing[slot]?.inputs
    const shown = parseMoneyOrNull(form?.[formKey[slot]])
    if (form && old > 0 && shown != null && Math.round(shown) === Math.round(old)) {
      inputs[slot] = { ...form, [formKey[slot]]: String(Math.round(salary)) }
    }
  }
  return { clears: [], modules, inputs }
}
