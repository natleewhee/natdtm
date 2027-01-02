// src/lib/shared/ages.ts
// People type an age once and come back a year later. The profile remembers
// when each saved age was given (`ageAt`), and every full year after that
// moves it on. It is never moved early: with no birthday to go by, it can
// only lag by part of a year. Pure.

type Data = Record<string, any>
type Notes = Record<string, { age: string, at: number }>

const YEAR_MS = 365.25 * 86_400_000

const PLACES = [
  'tax.age', 'tax.inputs.age', 'retire.inputs.currentAge', 'flow.inputs.age', 'flow.inputs.synced.age',
  'ledger.inputs.assumptions.currentAge', 'insure.inputs.age', 'afford.inputs.age', 'afford.inputs.filledFrom.age',
]

const read = (data: Data, place: string): string => {
  const v = place.split('.').reduce((node: any, key) => node?.[key], data)
  return Number(v) > 0 ? String(v) : ''
}

/**
 * Notes when each age was given or last changed. The same age turning up in
 * another tool was filled in from the first, so it takes the earlier date.
 * Returns `data` itself when there is nothing new.
 */
export function stampAge(data: Data, now: number): Data {
  const old: Notes = data.ageAt ?? {}
  const notes: Notes = {}
  for (const place of PLACES) {
    const age = read(data, place)
    if (age === '') continue
    notes[place] = old[place]?.age === age ? old[place]
      : { age, at: Math.min(now, ...Object.values(old).filter((n) => n.age === age).map((n) => n.at)) }
  }
  if (JSON.stringify(notes) === JSON.stringify(old)) return data
  return { ...data, ageAt: Object.keys(notes).length > 0 ? notes : null }
}

function put(node: any, [key, ...rest]: string[], age: number): any {
  return { ...node, [key]: rest.length > 0 ? put(node[key], rest, age) : typeof node[key] === 'number' ? age : String(age) }
}

/** The data with every noted age moved on by the full years since it was given. */
export function withAgeToday(data: Data, now: number): Data {
  let out = data
  for (const [place, note] of Object.entries((data.ageAt ?? {}) as Notes)) {
    const years = Math.floor((now - note.at) / YEAR_MS)
    const to = Number(note.age) + years
    if (!(years > 0) || !(to <= 100) || read(data, place) !== note.age) continue
    out = put(out, place.split('.'), to)
    out = { ...out, ageAt: { ...out.ageAt, [place]: { age: String(to), at: note.at + years * YEAR_MS } } }
  }
  return out
}
