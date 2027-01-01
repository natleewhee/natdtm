// src/lib/shared/basics.ts
// What the active profile already knows about you, whichever tool or setup
// step it came from, so no tool asks for your age or salary twice.
//
// Pure: hand it loadMyNumbers(). Each figure comes from the freshest place
// that has one; a figure nobody has given is ''. Pages use these to fill
// BLANK fields only, never to change something you typed.

import { parseMoneyOrNull } from './money.ts'
import { needsOwnerCheck } from '../drive/owned.ts'

export type Basics = {
  age: string
  residency: '' | 'citizen' | 'foreigner'
  monthlySalary: string
  annualBonus: string
  /** Living costs a month, excluding loans. */
  monthlySpend: string
  /** Everything still owed on the home and car. */
  outstandingDebt: string
  /** Home and car instalments a month. */
  monthlyLoans: string
  propertyType: '' | 'hdb' | 'private'
  /** The part of the home instalment paid from CPF OA a month, and the years it has left. */
  housingCpf: string
  housingCpfYears: string
  /** The age you plan to stop work, from RetireWell or MyLedger's planner. */
  retirementAge: string
  /** What you plan to spend a month in retirement, in today's dollars. */
  retirementSpend: string
  /** The age your money has to last to. */
  planUntilAge: string
}

type Found = { value: unknown; at: number; form: boolean }

const text = (v: unknown): string => {
  const n = parseMoneyOrNull(v as any)
  return n != null && n > 0 ? String(Math.round(n)) : ''
}

/**
 * The most recently saved figure above zero, or ''. A figure a tool handed
 * over always beats one that only sits in a form: opening a page re-saves its
 * form, so a form's date says nothing about how fresh the figure is.
 */
const freshest = (found: Found[]): string => {
  const ok = found.map((f) => ({ ...f, t: text(f.value) })).filter((f) => f.t !== '')
  ok.sort((a, b) => Number(a.form) - Number(b.form) || b.at - a.at)
  return ok[0]?.t ?? ''
}

export function knownBasics(d: Record<string, any> | null | undefined): Basics {
  const slot = (k: string) => (d?.[k] ?? {}) as Record<string, any>
  const tax = slot('tax'), retire = slot('retire'), flow = slot('flow'), house = slot('house'), ledger = slot('ledger')
  // A car nobody has confirmed as theirs may only have been looked at.
  const drive = slot('drive')
  const car = needsOwnerCheck(drive) ? {} as Record<string, any> : drive
  const synced = (s: Record<string, any>, value: unknown): Found => ({ value, at: Number(s.savedAt) || 0, form: false })
  const typed = (s: Record<string, any>, value: unknown): Found => ({ value, at: Number(s.inputsSavedAt) || 0, form: true })
  const residency = tax.inputs?.residency ?? retire.inputs?.residency
  const propertyType = house.propertyType ?? house.inputs?.propertyType
  const ownsHome = house.propertyValue > 0 || house.outstandingBalance > 0
  // A zero balance or instalment is a loan that is paid off; null is one nobody gave.
  const owesHome = ownsHome && house.outstandingBalance !== 0 && house.monthlyInstalment !== 0
  const sum = (a: unknown, b: unknown) => text((Number(a) || 0) + (Number(b) || 0))
  return {
    age: freshest([synced(tax, tax.age), typed(tax, tax.inputs?.age), typed(retire, retire.inputs?.currentAge), typed(flow, flow.inputs?.age), typed(ledger, ledger.inputs?.assumptions?.currentAge)]),
    residency: residency === 'foreigner' || residency === 'citizen' ? residency : '',
    monthlySalary: freshest([synced(retire, retire.salary), synced(drive, drive.salary), typed(retire, retire.inputs?.salary), typed(drive, drive.inputs?.salaryRaw), typed(tax, tax.inputs?.monthlySalary), typed(flow, flow.inputs?.salary)]),
    annualBonus: freshest([typed(tax, tax.inputs?.annualBonus), typed(retire, retire.inputs?.annualBonus)]),
    monthlySpend: text(flow.livingExpenses),
    outstandingDebt: sum(house.outstandingBalance, car.loanOutstanding),
    monthlyLoans: sum(house.monthlyInstalment, car.monthlyInstalment),
    propertyType: ownsHome && (propertyType === 'hdb' || propertyType === 'private') ? propertyType : '',
    housingCpf: owesHome ? text(Math.min(house.monthlyInstalment ?? Infinity, house.cpfServicing ?? flow.housingCpf ?? 0)) : '',
    housingCpfYears: ownsHome ? text(Math.ceil(Number(house.tenureRemaining) || 0)) : '',
    retirementAge: freshest([typed(retire, retire.inputs?.retirementAge), typed(ledger, ledger.inputs?.assumptions?.retirementAge)]),
    retirementSpend: freshest([typed(retire, retire.inputs?.desiredMonthlyWithdrawal), typed(ledger, ledger.inputs?.assumptions?.reference)]),
    planUntilAge: freshest([typed(retire, retire.inputs?.lifeExpectancy), typed(ledger, ledger.inputs?.assumptions?.lifeExpectancy)]),
  }
}

/** `current` when it holds anything, otherwise what is already known. */
export const orKnown = (current: unknown, known: string): string =>
  current != null && String(current).trim() !== '' ? String(current) : known

/**
 * Fills a saved form's blanks. A field that still shows what was filled in
 * last time (`before`) moves with your numbers, so a raise entered in setup
 * reaches it; a field you changed yourself is left alone.
 */
export function fillKnown<T extends Record<string, any>>(form: T, known: Record<string, string>, before: Record<string, string> = {}): { form: T; filled: boolean } {
  const next: Record<string, any> = { ...form }
  let filled = false
  for (const [k, v] of Object.entries(known)) {
    if (v === '') continue
    const cur = next[k] == null ? '' : String(next[k])
    if (cur.trim() === '' || (before[k] && cur === before[k])) {
      next[k] = v
      filled = true
    }
  }
  return { form: next as T, filled }
}
