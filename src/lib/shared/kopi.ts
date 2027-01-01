// src/lib/shared/kopi.ts
// The Kopi converter: what a dollar amount comes to in everyday Singapore
// things. For fun and for scale only; no calculator reads these prices.
// Sources: docs/statutory-sources.md, "Everyday prices".

export const KOPI_PRICES_LABEL = 'Average prices, October 2026 (SingStat); shortest adult MRT fare from 26 December 2026'

export type KopiItem = {
  id: 'kopi' | 'rice' | 'mrt'
  emoji: string
  one: string
  many: string
  price: number
  /** How many a day the "for how long" line assumes, and how it says so. */
  perDay: number
  habit: string
}

export const KOPI_ITEMS: KopiItem[] = [
  { id: 'kopi', emoji: '☕', one: 'kopi', many: 'kopi', price: 1.45, perDay: 1, habit: 'One a day' },
  { id: 'rice', emoji: '🍗', one: 'plate of chicken rice', many: 'plates of chicken rice', price: 4.25, perDay: 1, habit: 'Lunch every day' },
  { id: 'mrt', emoji: '🚇', one: 'short MRT ride', many: 'short MRT rides', price: 1.40, perDay: 2, habit: 'There and back every day' },
]

/** "5 days", "3 weeks", "7 months", "12 years": rounded down, one unit. */
export function plainDuration(days: number): string {
  const say = (n: number, unit: string) => `${n.toLocaleString('en-SG')} ${unit}${n === 1 ? '' : 's'}`
  const d = Math.max(0, Math.floor(days))
  if (d < 14) return say(d, 'day')
  if (d < 61) return say(Math.floor(d / 7), 'week')
  if (d < 731) return say(Math.floor(d / 30.44), 'month')
  return say(Math.floor(d / 365.25), 'year')
}

export type KopiLine = { id: string; emoji: string; count: string; name: string; habit: string }

/** Whole items the amount buys (sign ignored). Empty when it can't buy one of each. */
export function inKopi(amount: number | null | undefined): KopiLine[] {
  const n = Math.abs(Number(amount))
  if (!Number.isFinite(n) || n < Math.max(...KOPI_ITEMS.map((i) => i.price * i.perDay))) return []
  return KOPI_ITEMS.map((i) => {
    // Work in cents: 4.25 * 100 style floats would otherwise drop an item.
    const count = Math.floor(Math.round(n * 100) / Math.round(i.price * 100))
    return {
      id: i.id, emoji: i.emoji,
      count: count.toLocaleString('en-SG'),
      name: count === 1 ? i.one : i.many,
      habit: `${i.habit} for ${plainDuration(count / i.perDay)}`,
    }
  })
}
