// src/lib/house/owned.ts
// HouseMuch prices a sale; it must not rewrite the home already counted in
// "My Numbers". The sale's own results (proceeds, CPF refund) are always
// handed over, because other tools offer them as a what-if. The holding
// (value, loan, instalment) is only filled in when nobody has given one, or
// kept in step when HouseMuch itself supplied it. A home entered in setup, or
// confirmed from HouseMuch, changes only when the user says so. Pure.

type Slot = Record<string, any> | null | undefined

const HOLDING = ['outstandingBalance', 'rate', 'tenureRemaining', 'monthlyInstalment', 'propertyValue', 'cpfServicing', 'propertyType'] as const

/** Whether a `house` slot describes a home that is counted in your numbers. */
export function hasHome(slot: Slot): boolean {
  return !!slot && (slot.propertyValue > 0 || slot.outstandingBalance > 0 || slot.monthlyInstalment > 0)
}

/** A home the user gave us, as opposed to one HouseMuch filled in from a sale estimate. */
export function isConfirmedHome(slot: Slot): boolean {
  return hasHome(slot) && (slot!.source || 'auto') !== 'auto'
}

/** What to save for a fresh sale estimate, leaving a confirmed home as it is. */
export function houseSlotForSale(slot: Slot, sale: Record<string, any>): Record<string, any> {
  if (!isConfirmedHome(slot)) return sale
  const kept = Object.fromEntries(HOLDING.map((k) => [k, slot![k]]))
  return { ...sale, ...kept, source: slot!.source }
}

const close = (a: unknown, b: unknown) => Math.round(Number(a) || 0) === Math.round(Number(b) || 0)

/** Whether the home in your numbers already matches this estimate. */
export function isSavedHome(slot: Slot, sale: Record<string, any>): boolean {
  return hasHome(slot) && close(slot!.propertyValue, sale.propertyValue)
    && close(slot!.outstandingBalance, sale.outstandingBalance) && close(slot!.monthlyInstalment, sale.monthlyInstalment)
}
