import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sampleNumbers } from './sampleHousehold.ts'
import { summarise } from '../ledger/summary.ts'
import { buildInsights } from './insights.ts'
import { TOOLS } from './tools.ts'

test('the sample household fills the headline tiles the home page preview shows', () => {
  const s = summarise(sampleNumbers())
  assert.equal(s.hasData, true)
  const byId = Object.fromEntries(s.tiles.map((t: any) => [t.id, t]))
  for (const id of ['netWorth', 'capacity', 'tdsr', 'insure', 'tax']) assert.ok(byId[id]?.value != null, id)
  assert.equal(byId.tdsr.tone, 'ok')
})

test('the sample household produces a next step', () => {
  assert.ok(buildInsights(sampleNumbers()).length > 0)
})

test('every tool states the decision it answers, as a question', () => {
  for (const t of TOOLS) assert.match(t.question, /\?$/, t.id)
})
