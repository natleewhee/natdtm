/** A field still needed before a tool can answer. `label` reads after "Add": "your sale date". */
export type MissingField = { id: string; label: string }

/** What the Calculate button says while something is still missing. */
export function missingLabel(missing: MissingField[]): string {
  if (missing.length === 0) return ''
  if (missing.length === 1) return `Add ${missing[0].label}`
  if (missing.length === 2) return `Add ${missing[0].label} and ${missing[1].label}`
  return `${missing.length} things left, starting with ${missing[0].label}`
}
