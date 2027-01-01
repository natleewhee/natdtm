// src/lib/coe-history.ts
// Pure helpers for building up COE bidding history. Originally written
// against LTA DataMall's COEResult endpoint (current + previous bidding
// exercise only, no historical range, and requiring an AccountKey).
//
// DataMall's COEResult endpoint turned out to be unreliable to authenticate
// against in practice (see route.js) — data.gov.sg mirrors the SAME LTA
// dataset ("COE Bidding Results / Prices", resource id
// d_69b3380ad7e51aff3a7dcc84eba52b8a) via CKAN's public datastore_search
// API, with NO key required, and with the FULL history back to 2010 rather
// than just the current + previous exercise. Both sources use the same
// field names (month, bidding_no, vehicle_class, quota, bids_success,
// premium), so parseCoeResultToEntries below works unchanged for either —
// only the fetch layer differs between route.js/refresh-coe-history.mjs.

// Turns a flat records array (one row per vehicle_class per bidding_no)
// into one entry per bidding exercise with both categories combined. Drops
// any exercise where we don't have both Cat A and Cat B.
export function parseCoeResultToEntries(rawResults: Record<string, any>[], now = new Date()) {
  const byKey = new Map()
  for (const r of rawResults) {
    if (r.vehicle_class !== 'Category A' && r.vehicle_class !== 'Category B') continue
    const key = `${r.month}|${r.bidding_no}`
    const entry = byKey.get(key) || {
      month: r.month, biddingNo: r.bidding_no, catA: null, catB: null,
      recordedAt: now.toISOString(),
    }
    const catField = r.vehicle_class === 'Category A' ? 'catA' : 'catB'
    entry[catField] = { premium: r.premium, quota: r.quota, bids: r.bids_success }
    byKey.set(key, entry)
  }
  return [...byKey.values()].filter(e => e.catA && e.catB)
}

// data.gov.sg's datastore_search returns every column as a string (CKAN
// declares them all "text" fields, even the numeric ones — visible in the
// dataset's own column listing on data.gov.sg). parseCoeResultToEntries's
// consumers (SGD formatting, sort comparisons) need real numbers, so this
// coerces a raw CKAN record into the same shape/types the DataMall JSON
// already provided natively.
export function coerceDatastoreRecord(r: Record<string, any>) {
  return {
    month: r.month,
    bidding_no: Number(r.bidding_no),
    vehicle_class: r.vehicle_class,
    quota: Number(r.quota),
    bids_success: Number(r.bids_success),
    premium: Number(r.premium),
  }
}

// Entries sort chronologically ascending (oldest first) — the latest
// bidding exercise is the LAST one, matching how mergeHistoryEntries
// already sorts its own output. Sorted client-side rather than trusting an
// unverified server-side `sort` query param, so a subtle syntax mismatch
// in that param can't silently return the wrong slice of history.
export function sortEntriesChronologically(entries: any[]) {
  return [...entries].sort((a, b) => {
    if (a.month !== b.month) return a.month < b.month ? -1 : 1
    return a.biddingNo - b.biddingNo
  })
}

// Merges freshly-fetched entries into the existing history, deduping by
// (month, biddingNo) — a fresh fetch overwrites a stale one at the same key
// (LTA occasionally revises figures shortly after a bidding closes) — then
// returns the list sorted chronologically.
export function mergeHistoryEntries(existing: Record<string, any>[], incoming: Record<string, any>[]) {
  const key = (e: Record<string, any>): string => `${e.month}|${e.biddingNo}`
  const map = new Map(existing.map((e) => [key(e), e]))
  for (const e of incoming) map.set(key(e), e)
  return sortEntriesChronologically([...map.values()])
}

// ── coe_bidding_results table row <-> entry shape ──────────────────────────
// The Postgres table (see supabase/migrations/0001_reference_data.sql)
// already stores one row per (month, bidding_no) with both categories
// combined — the same shape parseCoeResultToEntries produces — so this is
// a flat rename, not a re-grouping. Kept here rather than duplicated in
// the API route and the refresh script, so both read the same mapping.

export function dbRowToEntry(row: Record<string, any>) {
  return {
    month: row.month,
    biddingNo: row.bidding_no,
    catA: { premium: row.cat_a_premium, quota: row.cat_a_quota, bids: row.cat_a_bids },
    catB: { premium: row.cat_b_premium, quota: row.cat_b_quota, bids: row.cat_b_bids },
    recordedAt: row.recorded_at,
  }
}

export function entryToDbRow(entry: Record<string, any>) {
  return {
    month: entry.month,
    bidding_no: entry.biddingNo,
    cat_a_premium: entry.catA.premium,
    cat_a_quota: entry.catA.quota,
    cat_a_bids: entry.catA.bids,
    cat_b_premium: entry.catB.premium,
    cat_b_quota: entry.catB.quota,
    cat_b_bids: entry.catB.bids,
  }
}

// ── PQP and the premium a car actually paid ────────────────────────────────

type Premiums = { catA: number, catB: number }

/** The Singapore calendar month of a date, as 'YYYY-MM'. */
export function sgMonth(d: Date): string {
  return new Date(d.getTime() + 8 * 3_600_000).toISOString().slice(0, 7)
}

const average = (ns: number[]) => ns.reduce((a, b) => a + b, 0) / ns.length

/**
 * The Prevailing Quota Premium for a month: the average of every quota
 * premium in the last three months that had a bidding exercise before it,
 * rounded up to the dollar. That reproduces LTA's published figures (M11
 * table), e.g. S$129,150 / S$123,155 for January 2027.
 * Source: https://onemotoring.lta.gov.sg/content/onemotoring/home/owning/coe-renewal.html
 * @param history - Bidding exercises, in any order.
 * @param month - The renewal month, 'YYYY-MM'.
 * @returns The premiums and the months averaged, or null without three months of bids.
 */
export function pqpFor(history: Record<string, any>[], month: string): (Premiums & { months: string[] }) | null {
  const months = [...new Set(history.map((e) => e.month as string))].filter((m) => m < month).sort().slice(-3)
  if (months.length < 3) return null
  const bids = history.filter((e) => months.includes(e.month))
  return {
    catA: Math.ceil(average(bids.map((e) => e.catA.premium))),
    catB: Math.ceil(average(bids.map((e) => e.catB.premium))),
    months,
  }
}

/**
 * Roughly what a car paid for its current COE, from when that COE started.
 * A rebate for unused months is a share of the premium PAID, not of today's.
 * A car older than its COE has renewed it, so it paid that month's PQP, or half
 * of it for five years. Both give a rebate of PQP x months left / 120, so the
 * premiums returned are always the full ten-year figure.
 * @returns null when the history doesn't reach back that far.
 */
export function coePaidFor(history: Record<string, any>[], { monthsRemaining, ageYears, now = new Date() }: { monthsRemaining: number, ageYears: number, now?: Date }): (Premiums & { month: string, renewed: boolean, fiveYear: boolean }) | null {
  let elapsed = Math.max(0, 120 - monthsRemaining)
  // Ages come in whole years, so allow one before calling it a renewal.
  const renewed = ageYears > elapsed / 12 + 1
  // Nobody renews a COE years before it runs out: if ten years ago puts the
  // renewal well before the car turned ten, it was a five-year one.
  const fiveYear = renewed && monthsRemaining <= 60 && ageYears - elapsed / 12 < 9
  if (fiveYear) elapsed = 60 - monthsRemaining
  const [y, m] = sgMonth(now).split('-').map(Number)
  const start = new Date(Date.UTC(y, m - 1 - elapsed, 1)).toISOString().slice(0, 7)
  if (renewed) {
    const p = pqpFor(history, start)
    return p && { catA: p.catA, catB: p.catB, month: start, renewed, fiveYear }
  }
  // The month's own bids, or the last ones before it (none ran in mid-2020).
  const month = history.map((e) => e.month as string).filter((x) => x <= start).sort().at(-1)
  if (!month) return null
  const bids = history.filter((e) => e.month === month)
  return {
    catA: Math.round(average(bids.map((e) => e.catA.premium))),
    catB: Math.round(average(bids.map((e) => e.catB.premium))),
    month: start, renewed, fiveYear,
  }
}
