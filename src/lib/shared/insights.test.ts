import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildInsights, RULES } from './insights.ts'
import { planOnboarding } from './onboarding.ts'
import { summarise } from '../ledger/summary.ts'
import { SRS_CAP_FOREIGNER, SRS_CAP_CITIZEN_PR, RSTU_RELIEF_CAP_SELF } from '../tax/calc.ts'
import { sampleNumbers } from './sampleHousehold.ts'
import { optimiseReliefs } from '../tax/optimise.ts'
import { taxInputsFromForm } from '../tax/fromForm.ts'

const NOW = Date.UTC(2026, 10, 25)
const DAY = 86_400_000

const base = {
  retire: { salary: 10_000, savedAt: NOW },
  house: { monthlyInstalment: 2_000, outstandingBalance: 400_000, propertyValue: 1e6, savedAt: NOW },
  drive: { monthlyInstalment: 1_200, salary: 10_000, savedAt: NOW },
  tax: { marginalRate: 0.115, annualTax: 6_000, monthlyTakeHome: 7_500, savedAt: NOW },
  insure: { score: 70, monthlyPremium: 300, savedAt: NOW - 400 * DAY },
}
const JUNE = Date.UTC(2026, 5, 15)
const ids = (xs: any) => xs.map((x: any) => x.id)

test('an empty profile produces no insights', () => {
  assert.deepEqual(buildInsights({}, { now: NOW }), [])
})

test('TDSR headroom is the bank limit minus current repayments', () => {
  const [tdsr] = buildInsights({ retire: base.retire, house: base.house, drive: base.drive }, { now: NOW, limit: 5 }).filter((i) => i.id === 'tdsr-headroom')
  // 55% × 10,000 − (2,000 + 1,200) = 2,300
  assert.equal(tdsr.title, 'S$2,300/mo of TDSR room left')
  assert.match(tdsr.fact, /32% of gross income/)
})

test('TDSR over the limit says so instead of a headroom figure', () => {
  const d = { retire: base.retire, house: { ...base.house, monthlyInstalment: 6_000 } }
  const [tdsr] = buildInsights(d, { now: NOW })
  assert.equal(tdsr.id, 'tdsr-headroom')
  assert.match(tdsr.title, /60% of your gross income/)
  assert.equal(tdsr.priority, 90)
})

test('SRS saving per S$1,000 follows the marginal rate', () => {
  const [srs] = buildInsights({ tax: base.tax }, { now: NOW })
  assert.equal(srs.id, 'srs-per-thousand')
  assert.equal(srs.title, 'Each S$1,000 of SRS lowers your tax by about S$115')
  assert.match(srs.fact, /S\$15,300/)
})

test('real pipeline: onboarding S$8,000/mo age 34 reads 7% and S$70 on the home page', () => {
  const { modules, inputs } = planOnboarding({ monthlySalary: '8000', age: '34' })
  const d = { ...modules, tax: { ...modules.tax, inputs: inputs.tax, savedAt: NOW } }
  const srs = buildInsights(d, { now: JUNE, limit: 10 }).find((i) => i.id === 'srs-per-thousand')!
  assert.match(srs.title, /about S\$70$/)
  assert.match(srs.fact, /At your 7% marginal rate/)
  assert.match(srs.fact, /S\$15,300/)
  const tax = summarise(d, NOW).tiles.find((t: any) => t.id === 'tax')!
  assert.equal(tax.sub, 'Marginal rate 7%')
})

test('the tax tile shows a fractional rate as a percent', () => {
  const tax = summarise({ tax: base.tax }, NOW).tiles.find((t: any) => t.id === 'tax')!
  assert.equal(tax.sub, 'Marginal rate 11.5%')
})

test('foreigners are quoted the foreigner SRS cap', () => {
  const tax = { ...base.tax, marginalRate: 0.07, inputs: { residency: 'foreigner' } }
  const [srs] = buildInsights({ tax }, { now: JUNE })
  assert.equal(srs.title, 'Each S$1,000 of SRS lowers your tax by about S$70')
  assert.match(srs.fact, new RegExp(`S\\$${SRS_CAP_FOREIGNER.toLocaleString('en-SG')} a year for foreigners`))
  assert.doesNotMatch(srs.fact, /S\$15,300/)
  // The same saving through the real onboarding path.
  const p = planOnboarding({ monthlySalary: '8000', age: '34', residency: 'foreigner' })
  const real = buildInsights({ ...p.modules, tax: { ...p.modules.tax, inputs: p.inputs.tax } }, { now: JUNE, limit: 10 }).find((i) => i.id === 'srs-per-thousand')!
  assert.match(real.fact, /S\$35,700/)
})

test('insurance re-check appears only after a year', () => {
  assert.ok(ids(buildInsights({ insure: base.insure }, { now: NOW })).includes('insurance-recheck'))
  assert.ok(!ids(buildInsights({ insure: { ...base.insure, savedAt: NOW - 100 * DAY } }, { now: NOW })).includes('insurance-recheck'))
})

test('living-costs note appears with an income and no spending, and goes once spending exists', () => {
  assert.ok(ids(buildInsights({ retire: base.retire }, { now: NOW })).includes('living-costs-missing'))
  assert.ok(!ids(buildInsights({ retire: base.retire, flow: { livingExpenses: 3000, savedAt: NOW } }, { now: NOW })).includes('living-costs-missing'))
})

test('at most three, highest priority first', () => {
  const xs = buildInsights(base, { now: NOW })
  assert.equal(xs.length, 3)
  for (let i = 1; i < xs.length; i++) assert.ok(xs[i - 1].priority >= xs[i].priority)
  assert.deepEqual(ids(xs), ['insurance-recheck', 'srs-per-thousand', 'living-costs-missing'])
})

test('insight copy states arithmetic, never advice or products (KD3)', () => {
  const ADVICE = /\b(you should|we recommend|recommend|consider buying|buy|sign up|best (fund|policy|plan)|switch to|open an account)\b/i
  const PRODUCTS = /\b(DBS|OCBC|UOB|POSB|AIA|Prudential|Great Eastern|Endowus|Syfe|StashAway|Tiger|IBKR|Moomoo)\b/
  const fixtures = [
    base,
    { ...base, house: { ...base.house, monthlyInstalment: 6_000 } },
    { retire: base.retire },
  ]
  for (const f of fixtures) {
    for (const i of buildInsights(f, { now: NOW, limit: RULES.length })) {
      for (const text of [i.title, i.fact, i.linkLabel]) {
        assert.ok(!ADVICE.test(text), `${i.id}: advice wording in "${text}"`)
        assert.ok(!PRODUCTS.test(text), `${i.id}: product name in "${text}"`)
      }
      assert.ok(i.href.startsWith('/'), `${i.id} links to the working`)
    }
  }
})

// --- year-end-reliefs -------------------------------------------------------

const sgt = (iso: string) => Date.parse(`${iso}+08:00`)
const FORM = { age: '34', residency: 'citizen', monthlySalary: '8000' }
const withForm = (form: Record<string, any>) => ({ tax: { ...base.tax, marginalRate: 0.07, age: 34, inputs: form } })
const yearEnd = (d: any, now: number) => buildInsights(d, { now, limit: 20 }).find((i) => i.id === 'year-end-reliefs')

test('year-end reliefs: in the window it prices the room left with the optimiser', () => {
  const now = sgt('2026-12-01T10:00:00')
  const i = yearEnd(withForm(FORM), now)!
  assert.ok(i, 'rule present')
  assert.equal(i.priority, 75)
  const inputs = taxInputsFromForm(FORM)
  const room = SRS_CAP_CITIZEN_PR + RSTU_RELIEF_CAP_SELF
  const opt = optimiseReliefs(inputs, { spare: room, levers: { cpfFamily: false } })
  assert.ok(opt.saving > 0)
  assert.match(i.fact, new RegExp(`cut about S\\$${Math.round(opt.saving).toLocaleString('en-SG')} of tax`))
  assert.match(i.fact, new RegExp(`S\\$${Math.round(opt.used).toLocaleString('en-SG')} of room is left`))
  assert.match(i.fact, /made by 31 Dec 2026 count for YA 2027/)
  // IRAS: an SRS operator may set an earlier cut-off than 31 Dec.
  assert.match(i.fact, /SRS banks may set an earlier cut-off than 31 Dec\.$/)
  assert.match(i.fact, /SRS contributions and CPF cash top-ups/)
  assert.match(i.fact, /CPF top-ups also depend on room under your MediSave and SA\/RA limits/)
  assert.match(i.fact, /31 days left\./)
})

test('year-end reliefs: prices the window year even when TaxWise was last set to another income year', () => {
  const now = sgt('2026-12-01T10:00:00')
  const older = { age: '58', residency: 'citizen', monthlySalary: '6000', annualBonus: '', srsContribution: '', rstuSelf: '' }
  // Saved TaxWise year differs from the window year (2026): the insight must not follow it.
  const saved2027 = yearEnd(withForm({ ...older, incomeYear: '2027' }), now)!
  const plain = yearEnd(withForm(older), now)!
  assert.equal(saved2027.fact, plain.fact)
  // Priced with the window year's CPF rates (2026: 18% at 58), not the saved year's (2027: 19%).
  const room = SRS_CAP_CITIZEN_PR + RSTU_RELIEF_CAP_SELF
  const at = (incomeYear: number) => optimiseReliefs({ ...taxInputsFromForm(older), incomeYear }, { spare: room, levers: { cpfFamily: false } })
  assert.match(saved2027.fact, new RegExp(`cut about S\\$${Math.round(at(2026).saving).toLocaleString('en-SG')} of tax`))
  assert.notEqual(Math.round(at(2026).saving), Math.round(at(2027).saving))
})

test('year-end reliefs: only 1 Oct to 31 Dec, measured in Singapore time', () => {
  const d = withForm(FORM)
  assert.equal(yearEnd(d, sgt('2026-09-30T23:59:59')), undefined)
  assert.ok(yearEnd(d, sgt('2026-10-01T00:00:00')))
  assert.ok(yearEnd(d, sgt('2026-12-31T23:59:59')))
  assert.equal(yearEnd(d, sgt('2027-01-01T00:00:00')), undefined)
  // 17:00 UTC on 30 Sep is already 1 Oct in Singapore; 16:30 UTC on 31 Dec is already 1 Jan.
  assert.ok(yearEnd(d, Date.parse('2026-09-30T17:00:00Z')))
  assert.equal(yearEnd(d, Date.parse('2026-12-31T16:30:00Z')), undefined)
  assert.match(yearEnd(d, sgt('2026-12-31T12:00:00'))!.fact, /1 day left\./)
})

test('year-end reliefs: the SRS-per-thousand insight steps aside only while it applies', () => {
  const d = withForm(FORM)
  const inWindow = ids(buildInsights(d, { now: sgt('2026-12-01T10:00:00'), limit: 20 }))
  assert.ok(inWindow.includes('year-end-reliefs'))
  assert.ok(!inWindow.includes('srs-per-thousand'))
  const outside = ids(buildInsights(d, { now: sgt('2026-06-15T10:00:00'), limit: 20 }))
  assert.ok(outside.includes('srs-per-thousand'))
  // In the window but with no saved inputs the year-end rule is absent, so SRS stays.
  const noInputs = ids(buildInsights({ tax: base.tax }, { now: sgt('2026-12-01T10:00:00'), limit: 20 }))
  assert.ok(noInputs.includes('srs-per-thousand'))
  // TDSR headroom stays in the top 3 in December.
  const full = { ...d, retire: base.retire, house: base.house, drive: base.drive }
  assert.ok(ids(buildInsights(full, { now: sgt('2026-12-01T10:00:00') })).includes('tdsr-headroom'))
})

test('year-end reliefs: needs saved TaxWise inputs with a salary', () => {
  const now = sgt('2026-12-01T10:00:00')
  assert.equal(yearEnd({ tax: base.tax }, now), undefined)
  assert.equal(yearEnd(withForm({ age: '34', monthlySalary: '' }), now), undefined)
  assert.equal(yearEnd({}, now), undefined)
})

test('year-end reliefs: gone once SRS and own-CPF room are used', () => {
  const now = sgt('2026-12-01T10:00:00')
  const full = { ...FORM, srsContribution: String(SRS_CAP_CITIZEN_PR), rstuSelf: String(RSTU_RELIEF_CAP_SELF) }
  assert.equal(yearEnd(withForm(full), now), undefined)
  // Room in just one lever keeps it alive, and the figure shrinks.
  const half = yearEnd(withForm({ ...FORM, srsContribution: String(SRS_CAP_CITIZEN_PR) }), now)!
  assert.ok(half)
  assert.match(half.fact, new RegExp(`S\\$${RSTU_RELIEF_CAP_SELF.toLocaleString('en-SG')} of room is left`))
})

test('year-end reliefs: foreigners are told about SRS only', () => {
  const now = sgt('2026-12-01T10:00:00')
  const i = yearEnd(withForm({ ...FORM, residency: 'foreigner' }), now)!
  assert.ok(i)
  assert.match(i.fact, /^SRS contributions made by 31 Dec 2026/)
  assert.doesNotMatch(`${i.title} ${i.fact}`, /CPF/)
  assert.match(i.fact, new RegExp(`S\\$${SRS_CAP_FOREIGNER.toLocaleString('en-SG')} of room is left`))
})

test('year-end reliefs: states arithmetic, no advice wording', () => {
  const ADVICE = /\b(you should|we recommend|recommend|consider buying|buy|sign up|best (fund|policy|plan)|switch to|open an account)\b/i
  const i = yearEnd(withForm(FORM), sgt('2026-12-01T10:00:00'))!
  assert.ok(!ADVICE.test(`${i.title} ${i.fact} ${i.linkLabel}`))
})

test('year-end reliefs: the sample household is unaffected', () => {
  const now = sgt('2026-12-01T10:00:00')
  assert.equal(yearEnd(sampleNumbers(now), now), undefined)
})

test('thin-runway appears only when cash savings cover under three months', () => {
  const flow = (m: number | null) => ({ livingExpenses: 3000, savedAt: NOW, liquidSavings: m == null ? null : m * 3000, runwayMonths: 99 })
  assert.ok(ids(buildInsights({ retire: base.retire, flow: flow(2.04) }, { now: NOW, limit: 10 })).includes('thin-runway'))
  assert.ok(!ids(buildInsights({ retire: base.retire, flow: flow(3) }, { now: NOW, limit: 10 })).includes('thin-runway'))
  assert.ok(!ids(buildInsights({ retire: base.retire, flow: flow(null) }, { now: NOW, limit: 10 })).includes('thin-runway'))
  const i = buildInsights({ retire: base.retire, flow: flow(0.4) }, { now: NOW, limit: 10 }).find((x) => x.id === 'thin-runway')!
  assert.match(i.title, /under a month/)
  assert.equal(i.priority, 85)
  const j = buildInsights({ retire: base.retire, flow: flow(2.04) }, { now: NOW, limit: 10 }).find((x) => x.id === 'thin-runway')!
  assert.match(j.title, /about 2 months/)
  const one = buildInsights({ flow: flow(1) }, { now: NOW, limit: 10 }).find((x) => x.id === 'thin-runway')!
  assert.match(one.title, /about 1 month of/)
  // Loans and premiums are outgoings too, less the part CPF pays.
  const house = { monthlyInstalment: 1500, cpfServicing: 1200 }
  const k = buildInsights({ house, insure: { monthlyPremium: 200, savedAt: NOW }, flow: flow(3.5) }, { now: NOW, limit: 10 })
  assert.ok(!ids(k).includes('thin-runway'))
  assert.ok(ids(buildInsights({ house: { monthlyInstalment: 1500 }, flow: flow(3.5) }, { now: NOW, limit: 10 })).includes('thin-runway'))
})

test('car loan insight converts the flat rate to a reducing-balance rate', () => {
  const d = { retire: base.retire, drive: { ...base.drive, rate: 2.5, tenureRemaining: 7, savedAt: NOW } }
  const hit = buildInsights(d, { now: NOW, limit: 9 }).find((i) => i.id === 'car-flat-vs-effective')!
  assert.match(hit.title, /2\.50% flat car loan costs about 4\.\d% a year/)
  assert.equal(buildInsights({ retire: base.retire, drive: { ...base.drive, rate: 0, tenureRemaining: 7 } }, { now: NOW, limit: 9 }).some((i) => i.id === 'car-flat-vs-effective'), false)
})

test('home equity insight needs both a value and a balance owed below it', () => {
  const find = (house: any) => buildInsights({ retire: base.retire, house }, { now: NOW, limit: 9 }).find((i) => i.id === 'home-equity')
  const hit = find({ ...base.house, propertyValue: 1_000_000, outstandingBalance: 400_000 })!
  assert.equal(hit.title, 'About S$600,000 of your home is paid off')
  assert.match(hit.fact, /60% of the home/)
  assert.equal(find({ ...base.house, propertyValue: 300_000, outstandingBalance: 400_000 }), undefined)
  assert.equal(find({ ...base.house, outstandingBalance: null }), undefined)
})

test('home ceiling insight needs salary, CPF OA and cash savings, and states its assumptions', () => {
  const data = (liquid: any, oa: any = 150_000) => ({
    retire: { salary: 10_000, oaBalance: oa, savedAt: NOW },
    flow: { livingExpenses: 3_000, monthlySurplus: 1_000, trueSavingsRate: 0.3, cashSavingsRate: 0.2, runwayMonths: 8, liquidSavings: liquid },
  })
  const find = (d: any) => buildInsights(d, { now: NOW, limit: 20 }).find((i) => i.id === 'home-ceiling')
  const hit = find(data(120_000))!
  assert.ok(hit, 'applies with income, CPF OA and cash')
  assert.match(hit.title, /^Roughly S\$[\d,]+0,000 is the most home these numbers could buy$/)
  assert.match(hit.fact, /3\.5% over 25 years/)
  assert.equal(hit.href, '/house/afford')
  assert.equal(find(data(null)), undefined)
  assert.equal(find(data(0)), undefined)
  assert.equal(find(data(120_000, 0)), undefined)
  // With an age saved from TaxWise, a 25-year loan past 65 gets MAS's lower cap, so the ceiling can only fall.
  const ceiling = (d: any) => Number(find(d)!.title.replace(/[^\d]/g, ''))
  const older = { ...data(120_000), tax: { age: 50, savedAt: NOW } }
  assert.ok(ceiling(older) <= ceiling(data(120_000)))
  assert.match(find(older)!.fact, /and age/)
})

test('the SRS insight counts what is already going in, and stops once the room is used', () => {
  const find = (srsContribution: string) => buildInsights({ tax: { ...base.tax, inputs: { srsContribution } } }, { now: JUNE, limit: 10 }).find((i) => i.id === 'srs-per-thousand')
  assert.match(find('5300')!.fact, /You have S\$10,000 of that left/)
  assert.ok(!/left/.test(find('')!.fact))
  assert.equal(find('15300'), undefined)
})
