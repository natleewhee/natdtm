import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  encodeTransfer, decodeTransfer, compactStore, buildTransferLink, describeTransfer,
  needsBackup, QR_MAX_URL_CHARS, BACKUP_NUDGE_DAYS,
} from './transfer.ts'

const store = (n = 1, fat = 0) => JSON.stringify({
  schemaVersion: 1, activeProfileId: 'p1',
  profiles: Array.from({ length: n }, (_, i) => ({
    id: `p${i + 1}`, name: i ? `Profile ${i + 1}` : 'Me', createdAt: 1, updatedAt: 2,
    data: {
      version: 7,
      tax: { monthlyTakeHome: 7600, annualTax: 6200, marginalRate: 0.115, age: 34, savedAt: 1, inputs: { monthlySalary: '9000', note: 'x'.repeat(fat) } },
      retire: { salary: 9000, oaBalance: 90000, saBalance: 60000, maBalance: 40000, savedAt: 1 },
      insureHistory: [{ score: 70, date: '2026-01-01' }],
    },
  })),
}, null, 2)

test('round trip: encode → decode gives back the same store', async () => {
  const json = compactStore(store(3))
  const frag = await encodeTransfer(json)
  assert.match(frag, /^v1\.[A-Za-z0-9_-]+$/)
  assert.equal(await decodeTransfer(`#${frag}`), json)
})

test('compression keeps a realistic three-profile store QR-sized', async () => {
  const { url, codes } = await buildTransferLink(store(3), 'https://natdtm.vercel.app')
  assert.deepEqual(codes, [{ name: null, url }])
  assert.ok(url.length < QR_MAX_URL_CHARS, `url is ${url.length} chars`)
  assert.ok(url.startsWith('https://natdtm.vercel.app/import#v1.'))
})

test('too big for one QR code: the link still carries everyone, and each profile gets its own code', async () => {
  // Random text does not compress, so it forces the size past the limit.
  const noisy = JSON.parse(store(3))
  for (const p of noisy.profiles) p.data.tax.inputs.note = Array.from({ length: 900 }, () => Math.random().toString(36)[2]).join('')
  const { url, codes } = await buildTransferLink(JSON.stringify(noisy), 'https://x.test')
  const back = JSON.parse(await decodeTransfer(url.split('#')[1]))
  assert.equal(back.profiles.length, 3)
  assert.equal(back.partial, undefined)
  assert.deepEqual(codes.map((c) => c.name), ['Me', 'Profile 2', 'Profile 3'])
  const second = JSON.parse(await decodeTransfer(codes[1].url!.split('#')[1]))
  assert.equal(second.partial, true)
  assert.deepEqual(second.profiles.map((p: any) => p.id), ['p2'])
})

test('damaged, foreign or newer links are rejected with a readable message', async () => {
  const frag = await encodeTransfer(compactStore(store(1)))
  await assert.rejects(decodeTransfer(frag.slice(0, -12)), /damaged or incomplete/)
  await assert.rejects(decodeTransfer('#hello'), /not a natdtm transfer link/)
  await assert.rejects(decodeTransfer('#v2.abc'), /newer version/)
  await assert.rejects(decodeTransfer(''), /not a natdtm transfer link/)
})

test('one profile too big for a QR code is offered by link only', async () => {
  const noisy = JSON.parse(store(1))
  noisy.profiles[0].data.tax.inputs.note = Array.from({ length: 4000 }, () => Math.random().toString(36)[2]).join('')
  const { url, codes } = await buildTransferLink(JSON.stringify(noisy), 'https://x.test')
  assert.deepEqual(codes, [{ name: null, url: null }])
  assert.equal(JSON.parse(await decodeTransfer(url.split('#')[1])).profiles.length, 1)
})

test('describeTransfer lists profiles and the tools that hold numbers', () => {
  assert.deepEqual(describeTransfer(store(2)), [
    { name: 'Me', tools: ['retire', 'tax'], other: true },
    { name: 'Profile 2', tools: ['retire', 'tax'], other: true },
  ])
})

test('backup nudge: only with data, and only when no backup in the window', () => {
  const now = Date.UTC(2026, 10, 25), DAY = 86_400_000
  assert.equal(needsBackup(false, now, null), false)
  assert.equal(needsBackup(true, now, null), true)
  assert.equal(needsBackup(true, now, now - 5 * DAY), false)
  assert.equal(needsBackup(true, now, now - (BACKUP_NUDGE_DAYS + 1) * DAY), true)
})
