// Guards the super-app consolidation: each shared primitive has exactly
// one implementation. A second `function MoneyInput` (or a second
// annuity formula) anywhere in src/ fails this test.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../..')

function walk(dir: string, out: string[] = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name)
    if (statSync(p).isDirectory()) walk(p, out)
    else if (/\.(js|jsx|ts|tsx)$/.test(name) && !/\.test\.(js|ts)$/.test(name)) out.push(p)
  }
  return out
}
const FILES = walk(join(ROOT, 'src')).map((p) => ({ path: relative(ROOT, p), src: readFileSync(p, 'utf8') }))

function definers(re: any) {
  return FILES.filter((f) => re.test(f.src)).map((f) => f.path)
}

const PRIMITIVES = ['SectionDivider', 'MoneyInput', 'PercentInput', 'NumberInput', 'TextInput', 'DateInput', 'SelectInput', 'Slider', 'Segmented', 'Toggle', 'OverrideField']

for (const name of PRIMITIVES) {
  test(`${name} is defined once, in components/shared/inputs.tsx`, () => {
    assert.deepEqual(definers(new RegExp(`(function|const) ${name}\\b`)), ['src/components/shared/inputs.tsx'])
  })
}

test('reducing-balance and annuity formulas live only in lib/shared/loan.ts', () => {
  assert.deepEqual(definers(/\(Math\.pow\(1 \+ \w+, \w+\) - 1\) \/ \w+/), ['src/lib/shared/loan.ts'])
})

test('SGD is defined once, in lib/shared/money.ts', () => {
  assert.deepEqual(definers(/(const|function) SGD\b(?!Compact)/), ['src/lib/shared/money.ts'])
})

test('the shared kit reads theme tokens at render, not at module load', () => {
  // C is mutated in place on a theme switch; a module-level object holding
  // C.* values would freeze the first mode's colours (seen as unreadable
  // labels in light mode).
  const src = readFileSync(join(ROOT, 'src/components/shared/inputs.tsx'), 'utf8')
  const moduleLevel = src.split('\n').filter((l) => /^const \w+ = \{[^}]*\bC\.\w+/.test(l))
  assert.deepEqual(moduleLevel, [])
})

test('the legacy --l-* CSS tokens stay retired', () => {
  const css = readFileSync(join(ROOT, 'src/app/globals.css'), 'utf8')
  const offenders = [...FILES, { path: 'src/app/globals.css', src: css }].filter((f) => /--l-[a-z]/.test(f.src)).map((f) => f.path)
  assert.deepEqual(offenders, [])
})

test('every <Segmented> names its group with labelledBy= or ariaLabel=', () => {
  // A bare Segmented is a row of aria-pressed buttons with no question
  // attached, so a screen reader cannot say what is being chosen.
  const unnamed: string[] = []
  for (const f of FILES) {
    let from = 0
    for (;;) {
      const i = f.src.indexOf('<Segmented', from)
      if (i === -1) break
      const end = f.src.indexOf('/>', i)
      const tag = f.src.slice(i, end)
      if (!/\b(labelledBy|ariaLabel)=/.test(tag)) unnamed.push(`${f.path}:${f.src.slice(0, i).split('\n').length}`)
      from = end
    }
  }
  assert.deepEqual(unnamed, [])
})

test('DateInput follows the theme colour scheme instead of hard-coding dark', () => {
  const src = readFileSync(join(ROOT, 'src/components/shared/inputs.tsx'), 'utf8')
  assert.doesNotMatch(src, /colorScheme:\s*'(dark|light)'/)
  assert.match(src, /colorScheme: C\.colorScheme/)
})

// The opening tag of every <svg, scanned brace-aware so `=>` or `>` inside a
// {…} attribute value does not end the tag early.
function svgOpeningTags(src: string): { tag: string; line: number }[] {
  const out: { tag: string; line: number }[] = []
  let from = 0
  for (;;) {
    const i = src.indexOf('<svg', from)
    if (i === -1) break
    let depth = 0
    let j = i
    for (; j < src.length; j++) {
      const ch = src[j]
      if (ch === '{') depth++
      else if (ch === '}') depth--
      else if (ch === '>' && depth === 0) break
    }
    out.push({ tag: src.slice(i, j + 1), line: src.slice(0, i).split('\n').length })
    from = j
  }
  return out
}

test('every <svg> is aria-hidden, or has role="img" and an aria-label / aria-labelledby', () => {
  const bad: string[] = []
  for (const f of FILES) {
    if (!f.path.endsWith('.tsx')) continue
    for (const { tag, line } of svgOpeningTags(f.src)) {
      const hidden = /\baria-hidden=/.test(tag)
      const named = /\brole="img"/.test(tag) && /\baria-(label|labelledby)=/.test(tag)
      if (!hidden && !named) bad.push(`${f.path}:${line}`)
    }
  }
  assert.deepEqual(bad, [])
})
