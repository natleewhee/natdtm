// src/lib/shared/deploy-size.test.ts
// Tests the build-size guard (scripts/check-deploy-size.mjs) against small
// fixtures shaped like `.next/server`: a trace file per route entry listing
// the files that route's function needs. Sparse files stand in for big
// binaries, so nothing here is actually large on disk.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, writeFileSync, truncateSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { spawnSync } from 'node:child_process'
// @ts-expect-error plain .mjs script with no type declarations
import { evaluate, MAX_ENTRY_MB, MAX_TOTAL_MB } from '../../../scripts/check-deploy-size.mjs'

const SCRIPT = new URL('../../../scripts/check-deploy-size.mjs', import.meta.url).pathname
const MB = 1e6

/** Builds `<root>/server` with one trace per entry; `files` are [relPath, sizeMb]. */
function fixture(entries: Record<string, [string, number][]>) {
  const root = mkdtempSync(join(tmpdir(), 'deploy-size-'))
  const server = join(root, 'server')
  for (const [entry, files] of Object.entries(entries)) {
    const nft = join(server, `${entry}.nft.json`)
    mkdirSync(join(nft, '..'), { recursive: true })
    const listed: string[] = []
    for (const [rel, mb] of files) {
      const abs = join(root, rel)
      mkdirSync(join(abs, '..'), { recursive: true })
      writeFileSync(abs, '')
      truncateSync(abs, Math.round(mb * MB))
      // trace paths are relative to the trace file, like Next writes them
      listed.push(join(...Array(entry.split('/').length).fill('..'), rel))
    }
    writeFileSync(nft, JSON.stringify({ version: 1, files: listed }))
  }
  return { root, server }
}

function run(server: string) {
  return spawnSync(process.execPath, [SCRIPT], { env: { ...process.env, DEPLOY_SIZE_DIR: server }, encoding: 'utf8' })
}

test('a small, ordinary build passes', () => {
  const { root, server } = fixture({
    'app/tax/page.js': [['node_modules/next/dist/server.js', 2]],
    'app/drive/page.js': [['node_modules/next/dist/server.js', 2]],
  })
  try {
    const r = run(server)
    assert.equal(r.status, 0, r.stderr)
    // Real bytes were measured: two entries of 2 MB each, not zeros.
    assert.match(r.stdout, /2 route entries, 4 MB traced in total, largest 2\.0 MB/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('one oversized entry fails and is named', () => {
  const { root, server } = fixture({
    'app/ok/page.js': [['node_modules/next/dist/server.js', 2]],
    'app/fat/page.js': [['node_modules/big/blob.bin', MAX_ENTRY_MB + 3]],
  })
  try {
    const r = run(server)
    assert.equal(r.status, 1)
    assert.match(r.stderr, /app\/fat\/page\.js traces/)
    assert.doesNotMatch(r.stderr, /app\/ok\/page/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('sharp in a trace fails with a message that names the cause', () => {
  // Small enough to pass every size budget: the presence alone must fail,
  // since that is what silently cost 1.7 GB per deployment.
  const { root, server } = fixture({
    'app/tax/page.js': [['node_modules/sharp/lib/index.js', 0.1], ['node_modules/next/dist/server.js', 2]],
    'app/drive/page.js': [['node_modules/@img/sharp-libvips-linux-x64/lib/libvips.so', 0.1]],
  })
  try {
    const r = run(server)
    assert.equal(r.status, 1)
    assert.match(r.stderr, /2 route entries trace .*sharp/)
    assert.match(r.stderr, /@img/)
    assert.match(r.stderr, /outputFileTracingExcludes/)
  } finally { rmSync(root, { recursive: true, force: true }) }
})

test('evaluate: many modest entries can still blow the total budget', () => {
  const entries = Array.from({ length: 80 }, (_, i) => ({ entry: `app/p${i}/page.js`, bytes: 5 * MB, forbidden: [] }))
  const { problems, totalMb } = evaluate(entries)
  assert.equal(totalMb, 400)
  assert.equal(problems.length, 1)
  assert.match(problems[0], new RegExp(`budget ${MAX_TOTAL_MB} MB`))
})

test('evaluate: an empty entry list produces no problems and zero sizes', () => {
  assert.deepEqual(evaluate([]), { problems: [], totalMb: 0, maxMb: 0 })
})

test('a missing build directory exits 2, not 0, so CI never passes on nothing', () => {
  const r = run(join(tmpdir(), 'definitely-not-a-build-dir-xyz'))
  assert.equal(r.status, 2)
  assert.match(r.stderr, /npm run build/)
})
