import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildShareUrl, parseShare, SHARE_FIELDS, SHARE_FLAG } from './share.ts'
import { NSMAN_RELIEF } from '../tax/calc.ts'

const ORIGIN = 'https://natdtm.vercel.app'
const FORM = {
  age: '34', residency: 'citizen', monthlySalary: '8000', annualBonus: '16000', otherIncome: '',
  srsContribution: '5000', rstuSelf: '', rstuFamily: '', nsmanStatus: 'keyActive',
  childCount: '0', parentLivingWith: '', parentNotLivingWith: '', otherReliefs: '',
}

test('a TaxWise share link carries only short, whitelisted input params', () => {
  const url = new URL((buildShareUrl('tax', FORM, ORIGIN) as any))
  assert.equal(url.origin + url.pathname, `${ORIGIN}/tax`)
  assert.deepEqual([...url.searchParams.keys()].sort(), ['a', 'b', 'ns', 's', SHARE_FLAG, 'srs'].sort())
  assert.equal(url.searchParams.get('ns'), 'keyActive')
})

test('round trip: parseShare restores the form values', () => {
  const url = new URL((buildShareUrl('tax', FORM, ORIGIN) as any))
  const back = parseShare('tax', url.searchParams)
  assert.deepEqual(back, { age: '34', monthlySalary: '8000', annualBonus: '16000', srsContribution: '5000', nsmanStatus: 'keyActive' })
})

test('nothing from the profile store can ride along', () => {
  const polluted = { ...FORM, savedAt: 123, inputs: { x: 1 }, version: 7, name: 'Me', insureHistory: [1], profileId: 'p1' }
  const url = buildShareUrl('tax', (polluted as any), ORIGIN)
  for (const bad of ['savedAt', 'inputs', 'version', 'name', 'insureHistory', 'profile', 'p1', 'Me']) {
    assert.ok(!url!.includes(bad), `${bad} leaked into ${url}`)
  }
})

test('crafted links can only inject numbers and known enum values', () => {
  const p = new URLSearchParams({ shared: '1', s: '<script>alert(1)</script>9000', r: 'martian', ns: 'keyActive', a: '-5', b: '1e99', o: '12,500', cf: '99999999999', zz: 'evil' })
  const back = parseShare('tax', p)
  assert.deepEqual(back, { nsmanStatus: 'keyActive', otherIncome: '12500' })
})

test('only links flagged as shares are read', () => {
  assert.equal(parseShare('tax', new URLSearchParams('s=9000')), null)
  assert.equal(parseShare('nope', new URLSearchParams('shared=1')), null)
  assert.equal(buildShareUrl('nope', FORM, ORIGIN), null)
})

test('the NSman enum follows the tax engine', () => {
  assert.deepEqual(SHARE_FIELDS.tax.ns.values, Object.keys(NSMAN_RELIEF))
})

test('a legacy TaxWise link carrying cf= still parses, with the value ignored', () => {
  const parsed = parseShare('tax', new URLSearchParams({ shared: '1', s: '9000', cf: '3000' }))
  assert.equal(parsed?.monthlySalary, '9000')
  assert.equal(parsed && 'courseFees' in parsed, false)
})

test('the parent-relief fields (hl, hn, ps) round-trip, and an old link without them still parses', () => {
  const form = { ...FORM, handicappedParentLivingWith: '1', handicappedParentNotLivingWith: '1', parentSharePct: '50' }
  const url = new URL((buildShareUrl('tax', form, ORIGIN) as any))
  assert.equal(url.searchParams.get('hl'), '1')
  assert.equal(url.searchParams.get('hn'), '1')
  assert.equal(url.searchParams.get('ps'), '50')
  const back = parseShare('tax', url.searchParams) as any
  assert.equal(back.handicappedParentLivingWith, '1')
  assert.equal(back.handicappedParentNotLivingWith, '1')
  assert.equal(back.parentSharePct, '50')
  const old = parseShare('tax', new URLSearchParams('shared=1&a=34&s=8000')) as any
  assert.deepEqual(old, { age: '34', monthlySalary: '8000' })
})

test('the income year (y) round-trips, and an unsupported year is dropped on parse', () => {
  const url = new URL((buildShareUrl('tax', { ...FORM, incomeYear: '2027' }, ORIGIN) as any))
  assert.equal(url.searchParams.get('y'), '2027')
  assert.equal((parseShare('tax', url.searchParams) as any).incomeYear, '2027')
  for (const y of ['2025', '1999', '2026.5', 'abc']) {
    const back = parseShare('tax', new URLSearchParams(`shared=1&a=34&y=${y}`)) as any
    assert.equal('incomeYear' in back, false, `year ${y} should be treated as absent`)
    assert.equal(back.age, '34')
  }
})
