// src/lib/shared/moreDetail.ts
// The words under a closed "optional" section of a form. A folded field still
// counts towards the answer, so the section always says what it is using:
// which of your own figures are in there, and what is assumed for the rest.

import { parseMoneyOrNull } from './money.ts'

export type DetailField = {
  /** Reads after "Already counting your": "annual bonus". */
  name: string
  /** True once this holds something other than what the form starts with. */
  changed: boolean
  /** What stands in for it until then; reads after "I'll assume": "no bonus". */
  assume?: string
}

export function describeDetails(fields: DetailField[]): { counting: string[]; assumed: string[] } {
  return {
    counting: fields.filter((f) => f.changed).map((f) => f.name),
    assumed: fields.filter((f) => !f.changed && f.assume).map((f) => f.assume!),
  }
}

/** "a", "a and b", "a, b and c". */
export function listOf(items: string[]): string {
  return items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`
}

/** An optional money field with a real figure in it; blank and zero change nothing. */
export const hasAmount = (v: unknown): boolean => (parseMoneyOrNull(v as any) ?? 0) > 0

/** A rate or age that no longer matches its default. "2.6" and "2.60" are the same rate. */
export const differs = (v: unknown, base: string | number): boolean => {
  const text = String(v ?? '').trim()
  return text === '' || Number(text) !== Number(base)
}
