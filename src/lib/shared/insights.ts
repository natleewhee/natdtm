// src/lib/shared/insights.ts
// Cross-tool insights for the home dashboard (super-app plan U10).
//
// Each rule is pure: it looks at the active profile's numbers, decides
// whether it applies, and states ONE calculated fact with a link to the
// tool that shows the working. Rules never recommend a product or tell
// the user what to do (KD3: arithmetic, not advice); insights.test.js
// fails on advice wording.

import { buildBaselineState, calcMonthlyObligations, calcTDSR, TDSR_LIMIT } from '../ledger/calc.ts'
import { SRS_CAP_CITIZEN_PR, SRS_CAP_FOREIGNER } from '../tax/calc.ts'
import { optimiseReliefs, leverCapacity } from '../tax/optimise.ts'
import { taxInputsFromForm } from '../tax/fromForm.ts'
import { ratePercent } from './money.ts'
import { effectiveRateFromFlat } from './loan.ts'
import { calcAffordability } from '../house/afford.ts'

const DAY = 86_400_000
const SGT_OFFSET = 8 * 3_600_000 // Singapore is UTC+8 all year

/**
 * The Singapore calendar year and the time left until it ends (the
 * deadline is the end of 31 Dec SGT), but only from 1 Oct to 31 Dec SGT.
 * Contributions made in this window count for the next Year of Assessment.
 * @param {number} now - epoch ms
 * @returns {{ year: number, msLeft: number } | null}
 */
function yearEndWindow(now: number): { year: number, msLeft: number } | null {
  const sgt = new Date(now + SGT_OFFSET)
  if (sgt.getUTCMonth() < 9) return null
  const year = sgt.getUTCFullYear()
  return { year, msLeft: Date.UTC(year + 1, 0, 1) - SGT_OFFSET - now }
}

/**
 * What is left to put into SRS and your own CPF this year, and what it would save.
 * Priced for `year`, the window's own year: the 31 Dec deadline is about this
 * year whatever income year the saved TaxWise form was last set to.
 */
function yearEndRoom(taxForm: Record<string, any> | undefined, fallbackAge: number | undefined, year: number) {
  if (!taxForm) return null
  const inputs = taxInputsFromForm(taxForm)
  inputs.incomeYear = year
  if (!(inputs.monthlySalary > 0)) return null
  if (!(inputs.age > 0)) inputs.age = fallbackAge || 30 // onboarding's own assumption
  const cap = leverCapacity(inputs)
  // Foreigners have no CPF accounts to top up: leverCapacity gives them SRS only.
  const r = optimiseReliefs(inputs, { spare: cap.srs + cap.cpfSelf, levers: { cpfFamily: false } })
  return r.used > 0 && r.saving > 0 ? { room: r.used, saving: r.saving, foreigner: inputs.isForeigner } : null
}

const money = (n: number) => `S$${Math.round(n).toLocaleString('en-SG')}`

/**
 * @typedef {Object} Insight
 * @property {string} id
 * @property {number} priority   higher shows first
 * @property {string} title      short headline
 * @property {string} fact       one sentence of arithmetic
 * @property {string} toolId     registry id, for the icon
 * @property {string} href       where the working is shown
 * @property {string} linkLabel
 */
export type Insight = {
  id: string
  priority: number
  title: string
  fact: string
  toolId: string
  href: string
  linkLabel: string
  [key: string]: any
}


/** SRS room left this year, after what TaxWise was told is already going in. */
function srsRoom(d: any): number {
  const form = d.tax?.inputs
  const cap = form?.residency === 'foreigner' ? SRS_CAP_FOREIGNER : SRS_CAP_CITIZEN_PR
  return Math.max(0, cap - taxInputsFromForm(form).srsContribution)
}

/**
 * Months the cash lasts at today's outgoings, or null when cash or spending is
 * unknown. Worked out live: the figure MyLedger saves goes stale as soon as
 * cash, a loan or spending changes elsewhere.
 */
function cashMonths(s: Record<string, any>): number | null {
  if (!(s.cashSavings > 0) || !(s.livingExpenses > 0)) return null
  return s.cashSavings / (calcMonthlyObligations(s).total - (s.house?.cpfServicing || 0) + s.livingExpenses)
}

/** The most a private bank-financed home could cost on these numbers, or 0. */
function homeCeiling(d: any, s: Record<string, any>): number {
  const r = calcAffordability({
    grossMonthlyIncome: s.salary, existingMonthlyDebt: calcTDSR(s).obligations, cash: Number(d.flow?.liquidSavings) || 0, cpfOA: s.cpf?.oa || 0,
    propertyKind: 'private', loanSource: 'bank', ratePct: 3.5, tenureYears: 25, absdPct: 0,
    // The age from TaxWise, when saved, so a loan running past 65 gets MAS's lower cap.
    age: Number(d.tax?.age) > 0 ? Number(d.tax.age) : undefined,
  } as any)
  return Number.isFinite(r.maxPrice) ? r.maxPrice : 0
}

export const RULES = [
  {
    id: 'tdsr-headroom',
    applies: (d: any, s: Record<string,any>) => calcTDSR(s).tdsr != null && calcTDSR(s).obligations > 0,
    build: (d: any, s: Record<string,any>) => {
      const { obligations } = calcTDSR(s)
      const tdsr = calcTDSR(s).tdsr ?? 0
      const headroom = TDSR_LIMIT * s.salary - obligations
      const pct = Math.round(tdsr * 100)
      if (headroom <= 0) {
        return {
          priority: 90,
          title: `Loans take ${pct}% of your gross income`,
          fact: `That is above the ${Math.round(TDSR_LIMIT * 100)}% TDSR limit banks apply, so a new loan would not pass their check at today's numbers.`,
        }
      }
      return {
        priority: tdsr > 0.4 ? 80 : 40,
        title: `${money(headroom)}/mo of TDSR room left`,
        fact: `Your loans take ${pct}% of gross income. Banks cap total debt repayments at ${Math.round(TDSR_LIMIT * 100)}%, which leaves about ${money(headroom)} a month for any new loan.`,
      }
    },
    toolId: 'drive', href: '/ledger', linkLabel: 'See every loan together',
  },
  {
    id: 'srs-per-thousand',
    // While the year-end insight applies it already prices SRS, so this one steps aside.
    applies: (d: any, s: any, now: number) => (d.tax?.marginalRate || 0) > 0 && srsRoom(d) >= 1_000 && !(yearEndWindow(now) && yearEndRoom(d.tax?.inputs, d.tax?.age, yearEndWindow(now)!.year)),
    build: (d: { tax: { marginalRate: any, inputs?: { residency?: string } } }) => {
      // marginalRate is stored as a fraction (0.07 = 7%).
      const rate = d.tax.marginalRate
      const foreigner = d.tax.inputs?.residency === 'foreigner'
      const cap = foreigner ? SRS_CAP_FOREIGNER : SRS_CAP_CITIZEN_PR
      const room = srsRoom(d)
      return {
        priority: 60,
        title: `Each S$1,000 of SRS lowers your tax by about ${money(rate * 1000)}`,
        fact: `At your ${ratePercent(rate)}% marginal rate, SRS contributions reduce chargeable income dollar for dollar, up to ${money(cap)} a year for ${foreigner ? 'foreigners' : 'citizens and PRs'}${room < cap ? `. You have ${money(room)} of that left` : ''}. Crossing into a lower bracket changes the figure.`,
      }
    },
    toolId: 'tax', href: '/tax', linkLabel: 'Price every relief in TaxWise',
  },
  {
    id: 'year-end-reliefs',
    applies: (d: any, s: any, now: number) => !!yearEndWindow(now) && !!yearEndRoom(d.tax?.inputs, d.tax?.age, yearEndWindow(now)!.year),
    build: (d: any, s: any, now: number) => {
      const w = yearEndWindow(now)!
      const r = yearEndRoom(d.tax?.inputs, d.tax?.age, w.year)!
      const days = Math.max(1, Math.ceil(w.msLeft / DAY))
      const what = r.foreigner ? 'SRS contributions' : 'SRS contributions and CPF cash top-ups'
      return {
        priority: 75,
        title: `${money(r.room)} of tax relief room closes on 31 Dec`,
        fact: `${what} made by 31 Dec ${w.year} count for YA ${w.year + 1}. ${money(r.room)} of room is left${r.foreigner ? '' : ' (CPF top-ups also depend on room under your MediSave and SA/RA limits)'}; using all of it would cut about ${money(r.saving)} of tax. ${days} ${days === 1 ? 'day' : 'days'} left. SRS banks may set an earlier cut-off than 31 Dec.`,
      }
    },
    toolId: 'tax', href: '/tax', linkLabel: 'See the reliefs in TaxWise',
  },
  {
    id: 'insurance-recheck',
    applies: (d: { insure: { savedAt: number } }, s: any, now: number) => !!d.insure?.savedAt && now - d.insure.savedAt > 365 * DAY,
    build: (d: { insure: { savedAt: number } }, s: any, now: number) => {
      const months = Math.round((now - d.insure.savedAt) / (30.4 * DAY))
      return {
        priority: 70,
        title: 'Your Insurance Score is over a year old',
        fact: `It was last worked out ${months} months ago. Cover needs move with income, loans and dependants, so the gaps may have changed since.`,
      }
    },
    toolId: 'insure', href: '/insure/check', linkLabel: 'Re-run the 3-minute check',
  },
  {
    id: 'thin-runway',
    applies: (d: any, s: Record<string, any>) => (cashMonths(s) ?? 3) < 3,
    build: (d: any, s: Record<string, any>) => {
      const m = cashMonths(s)!
      const tenths = Math.floor(m * 10) / 10
      const shown = m < 1 ? 'under a month' : `about ${tenths} ${tenths === 1 ? 'month' : 'months'}`
      return {
        priority: m < 1.5 ? 85 : 65,
        title: `Cash savings cover ${shown} of spending`,
        fact: `At your current monthly cash outgoings (loans, insurance and living costs), the cash you entered lasts ${shown}. A common rule of thumb is three to six months.`,
      }
    },
    toolId: 'ledger', href: '/ledger', linkLabel: 'See the emergency-fund working',
  },
  {
    id: 'car-flat-vs-effective',
    // drive.rate is a FLAT rate in percent; tenureRemaining is the loan tenure in years.
    applies: (d: any) => Number(d.drive?.rate) > 0 && Number(d.drive?.tenureRemaining) >= 1,
    build: (d: any) => {
      const flat = Number(d.drive.rate)
      const years = Number(d.drive.tenureRemaining)
      const eff = effectiveRateFromFlat(flat, years)
      return {
        priority: 45,
        title: `A ${flat.toFixed(2)}% flat car loan costs about ${eff.toFixed(1)}% a year`,
        fact: `Flat rates charge interest on the full amount for all ${years} years, even as you pay it down. On a reducing balance, which is how a home loan or most other credit is quoted, the same instalments work out to about ${eff.toFixed(1)}% a year.`,
      }
    },
    toolId: 'drive', href: '/drive', linkLabel: 'See the car loan in DriveReady',
  },
  {
    id: 'home-equity',
    applies: (d: any) => Number(d.house?.propertyValue) > 0 && Number(d.house?.outstandingBalance) > 0 && Number(d.house.outstandingBalance) < Number(d.house.propertyValue),
    build: (d: any) => {
      const value = Number(d.house.propertyValue), owed = Number(d.house.outstandingBalance)
      const equity = value - owed
      return {
        priority: 35,
        title: `About ${money(equity)} of your home is paid off`,
        fact: `At the value you entered (${money(value)}) and ${money(owed)} still owed, ${Math.round((equity / value) * 100)}% of the home is yours on paper. Selling costs, CPF refunds and accrued interest are not counted.`,
      }
    },
    toolId: 'house', href: '/house', linkLabel: 'Work out a sale in HouseMuch',
  },
  {
    id: 'home-ceiling',
    // Needs income, the CPF OA balance and MyLedger's cash savings: all three are
    // inputs to the ceiling, so without them the figure would be a guess.
    applies: (d: any, s: Record<string, any>) => s.salary > 0 && s.cpf?.oa > 0 && Number(d.flow?.liquidSavings) > 0 && homeCeiling(d, s) > 0,
    build: (d: any, s: Record<string, any>) => {
      const ceiling = homeCeiling(d, s)
      return {
        priority: 30,
        title: `Roughly ${money(Math.round(ceiling / 10_000) * 10_000)} is the most home these numbers could buy`,
        fact: `That uses your salary, your cash savings, your CPF Ordinary Account and your existing loans${Number(d.tax?.age) > 0 ? ' and age' : ''}, with a private bank loan at 3.5% over 25 years and no extra stamp duty. The limits are MAS's (the debt-servicing ratio, the loan-to-value cap and the cash you must put in), but the rate, tenure, property type and every assumption are yours to change.`,
      }
    },
    toolId: 'house', href: '/house/afford', linkLabel: 'See the working in HouseMuch',
  },
  {
    id: 'living-costs-missing',
    applies: (d: any, s: Record<string, any>) => s.salary > 0 && !(s.livingExpenses > 0),
    build: () => ({
      priority: 50,
      title: '"Free to invest" counts no living costs yet',
      fact: 'Until monthly spending is added, the figure is take-home pay minus loans and premiums only, which overstates what is really left each month.',
    }),
    toolId: 'ledger', href: '/ledger', linkLabel: 'Add spending in MyLedger',
  },
]

/**
 * Up to `limit` insights for the profile, highest priority first.
 * @param {object} myNumbers
 * @param {{ now?: number, limit?: number }} [opts]
 * @returns {Insight[]}
 */
export function buildInsights(myNumbers: Record<string, any>, { now = Date.now(), limit = 3 }: { now?: number, limit?: number } = {}): Insight[] {
  const d = myNumbers || {}
  const s = buildBaselineState(d)
  return RULES
    .filter((r) => r.applies(d, s, now))
    .map((r) => ({ id: r.id, toolId: r.toolId, href: r.href, linkLabel: r.linkLabel, ...r.build(d, s, now) }))
    .sort((a, b) => b.priority - a.priority)
    .slice(0, limit)
}
