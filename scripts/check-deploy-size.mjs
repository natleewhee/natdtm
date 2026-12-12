// Fails the build when the files Vercel would ship per route balloon.
//
// `next build` writes one `*.nft.json` per route entry under .next/server,
// listing every file that route's function needs. Vercel stores those files
// for every deployment, so their size is what the "Functions Storage" meter
// counts against the plan. In Nov 2026 sharp's native libvips (~34 MB) plus
// the social-card renderer were traced into ~42 entries: 1.7 GB per
// deployment, against a 10 GB allowance, with nothing in the build to say so.
// See docs/architecture.md, "Deployment size".
//
// Run after `next build`:  npm run check:size
// Budgets are deliberately loose (about 2.5x today's numbers) so ordinary
// work doesn't trip them; a real regression is an order of magnitude.
//   DEPLOY_SIZE_DIR  override the directory scanned (tests use a fixture)

import { readdirSync, readFileSync, statSync, existsSync } from 'node:fs'
import { dirname, join, normalize, relative, resolve } from 'node:path'

const MB = 1e6
// Largest entries today are the social-image routes (~5 MB, which need the
// og renderer) and the /lab pages (~2.4 MB, which ship three.js client-side).
export const MAX_ENTRY_MB = 12
// Sum of every entry today: ~122 MB.
export const MAX_TOTAL_MB = 300
// Native image libraries nothing in this app uses. Their presence is the
// known cause of the Nov 2026 overage, so name them in the failure message.
const FORBIDDEN = ['/node_modules/sharp/', '/node_modules/@img/']

function* nftFiles(dir) {
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, ent.name)
    if (ent.isDirectory()) yield* nftFiles(p)
    else if (ent.name.endsWith('.nft.json')) yield p
  }
}

/**
 * Sizes every route entry under `serverDir` from its trace file.
 * @param {string} serverDir - e.g. `.next/server`.
 * @returns {{entry: string, bytes: number, forbidden: string[]}[]}
 */
export function measureEntries(serverDir) {
  const entries = []
  for (const nft of nftFiles(serverDir)) {
    const base = dirname(nft)
    let files
    try { files = JSON.parse(readFileSync(nft, 'utf8')).files } catch { continue }
    let bytes = 0
    const forbidden = new Set()
    for (const f of files) {
      const abs = normalize(join(base, f))
      let size
      try { size = statSync(abs).isFile() ? statSync(abs).size : 0 } catch { continue }
      bytes += size
      const hit = FORBIDDEN.find((m) => abs.replaceAll('\\', '/').includes(m))
      if (hit) forbidden.add(hit.split('/')[2])
    }
    entries.push({ entry: relative(serverDir, nft).replace('.nft.json', ''), bytes, forbidden: [...forbidden] })
  }
  return entries
}

/**
 * Applies the budgets.
 * @param {{entry: string, bytes: number, forbidden: string[]}[]} entries
 * @returns {{problems: string[], totalMb: number, maxMb: number}}
 */
export function evaluate(entries, { maxEntryMb = MAX_ENTRY_MB, maxTotalMb = MAX_TOTAL_MB } = {}) {
  const problems = []
  const total = entries.reduce((n, e) => n + e.bytes, 0)
  const withNative = entries.filter((e) => e.forbidden.length)
  if (withNative.length) {
    const pkgs = [...new Set(withNative.flatMap((e) => e.forbidden))].join(', ')
    problems.push(
      `${withNative.length} route entries trace ${pkgs} (native image libraries this app doesn't use). ` +
      `Check outputFileTracingExcludes in next.config.mjs, and whether something now imports sharp or next/image.`,
    )
  }
  for (const e of entries.filter((e) => e.bytes > maxEntryMb * MB).sort((a, b) => b.bytes - a.bytes).slice(0, 5)) {
    problems.push(`${e.entry} traces ${(e.bytes / MB).toFixed(1)} MB (budget ${maxEntryMb} MB per entry)`)
  }
  if (total > maxTotalMb * MB) problems.push(`all entries together trace ${(total / MB).toFixed(0)} MB (budget ${maxTotalMb} MB)`)
  const maxMb = entries.length ? Math.max(...entries.map((e) => e.bytes)) / MB : 0
  return { problems, totalMb: total / MB, maxMb }
}

function main() {
  const dir = resolve(process.env.DEPLOY_SIZE_DIR || '.next/server')
  if (!existsSync(dir)) {
    console.error(`deploy size: ${dir} not found. Run "npm run build" first.`)
    process.exit(2)
  }
  const entries = measureEntries(dir)
  if (!entries.length) {
    console.error(`deploy size: no *.nft.json trace files under ${dir}. The build output layout may have changed.`)
    process.exit(2)
  }
  const { problems, totalMb, maxMb } = evaluate(entries)
  console.log(`deploy size: ${entries.length} route entries, ${totalMb.toFixed(0)} MB traced in total, largest ${maxMb.toFixed(1)} MB (budgets: ${MAX_ENTRY_MB} MB each, ${MAX_TOTAL_MB} MB total)`)
  if (problems.length) {
    for (const p of problems) console.error(`  x ${p}`)
    console.error('deploy size: over budget. Every deployment stores these files, so this grows Vercel "Functions Storage" with each push.')
    process.exit(1)
  }
}

if (import.meta.url === `file://${process.argv[1]}`) main()
