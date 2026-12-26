// src/lib/drive/owned.ts
// DriveReady is mostly used to price cars people don't own, so a result only
// reaches "My Numbers" (net worth, TDSR, free-to-invest) when the user says
// the car is theirs. These helpers turn a result into the shared `drive` slot
// and compare it with what is saved. Pure.

/** The `drive` slot values for a DriveReady result (calc() or calcUsed()). */
export function driveSlotFrom(r: Record<string, any>) {
  return {
    // Your share only, when this is a joint loan, matching HouseMuch's
    // convention, so TDSR across every loan counts only what is yours.
    monthlyInstalment: r.myMonthlyShare,
    carLabel: r.car?.short || r.car?.name || null,
    salary: r.salary,
    loanOutstanding: r.loan,
    // A FLAT rate (how car loans in Singapore are quoted), not a
    // reducing-balance annual rate like house.rate. Don't feed it into
    // amortization math without converting it first.
    rate: (r.tier?.rate || 0) * 100,
    tenureRemaining: r.tenure,
    carValue: r.car?.price,
  }
}

/** Whether a `drive` slot describes a car that is counted in your numbers. */
export function hasCar(slot: Record<string, any> | null | undefined): boolean {
  return !!slot && (slot.carValue > 0 || slot.loanOutstanding > 0 || slot.monthlyInstalment > 0)
}

/**
 * Before Dec 2026 every DriveReady result was saved as an owned car, with
 * source 'auto'. Those can't be told apart from a real car, so the
 * dashboard asks once instead of guessing.
 */
export function needsOwnerCheck(slot: Record<string, any> | null | undefined): boolean {
  return hasCar(slot) && slot!.source === 'auto'
}

const close = (a: unknown, b: unknown) => Math.round(Number(a) || 0) === Math.round(Number(b) || 0)

/** Whether the saved car is exactly this result. */
export function isSavedCar(slot: Record<string, any> | null | undefined, values: Record<string, any>): boolean {
  return hasCar(slot) && !needsOwnerCheck(slot) && (slot!.carLabel ?? null) === (values.carLabel ?? null)
    && close(slot!.carValue, values.carValue) && close(slot!.loanOutstanding, values.loanOutstanding)
    && close(slot!.monthlyInstalment, values.monthlyInstalment)
}
