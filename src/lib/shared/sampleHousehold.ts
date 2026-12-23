// src/lib/shared/sampleHousehold.ts
// A fictional household for the home page's "what you'd see" preview.
//
// New visitors have no numbers yet, so the home page shows what the
// dashboard looks like with this example filled in. It runs through the
// same summarise() and buildInsights() as real numbers, so the preview can
// never show a figure or insight the real dashboard couldn't produce. It
// is always labelled as a sample and is never saved anywhere.

const DAY = 86_400_000

/**
 * The example profile, stamped relative to `now` so every tile reads as
 * recently checked.
 * @param {number} [now] - Epoch ms.
 * @returns {Record<string, any>} A My Numbers profile (inner data, v8 shape).
 */
export function sampleNumbers(now: number = Date.now()): Record<string, any> {
  return {
    version: 8,
    house: { outstandingBalance: 380_000, monthlyInstalment: 1_900, propertyValue: 720_000, propertyType: 'hdb', savedAt: now - 12 * DAY },
    retire: { salary: 8_500, oaBalance: 95_000, saBalance: 60_000, maBalance: 45_000, investmentBalance: 25_000, monthlyContribution: 600, savedAt: now - 20 * DAY },
    insure: { monthlyPremium: 280, score: 64, savedAt: now - 30 * DAY },
    tax: { monthlyTakeHome: 6_500, annualTax: 4_100, marginalRate: 0.115, age: 33, savedAt: now - 5 * DAY },
    drive: null, flow: null, ledger: null, insureHistory: null, netWorthHistory: null, netWorthGoal: null,
  }
}
