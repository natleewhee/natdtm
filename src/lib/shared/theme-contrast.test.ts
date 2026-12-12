// src/lib/shared/theme-contrast.test.ts
// The design tokens live twice: as CSS custom properties in globals.css (what
// the page renders) and as literal hex in theme.ts (what inline styles read,
// because they build alpha variants by appending a hex suffix). Nothing tied
// the two together, and nothing checked contrast, so a hairline-thin muted
// colour on a tinted card went out at 4.0:1 across ~50 pages. This reads the
// real stylesheet and asserts, in both themes:
//   1. theme.ts has not drifted from the CSS tokens;
//   2. every text token reaches WCAG AA (4.5:1) on every background token it
//      is used on, including the tinted card backgrounds;
//   3. a primary button's label reads on the accent fill;
//   4. form-control outlines reach 3:1 (WCAG 1.4.11) on bg and surface.
// The e2e axe test (e2e/a11y.spec.js) covers colours that bypass the tokens.

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { DARK, LIGHT } from './theme.ts'

// Comments sit between rules and would otherwise end up inside a selector match.
const css = readFileSync(new URL('../../app/globals.css', import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

/** The `--color-*: #hex` declarations of the first rule whose selector matches. */
function tokens(selector: RegExp): Record<string, string> {
  const rule = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find((m) => selector.test(m[1].trim()))
  assert.ok(rule, `no CSS rule matches ${selector}`)
  const out: Record<string, string> = {}
  for (const m of rule[2].matchAll(/--color-([a-z-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2].toLowerCase()
  return out
}

const THEMES = {
  dark: { css: tokens(/^:root, :root\[data-theme='dark'\]$/), ts: DARK as Record<string, string> },
  light: { css: tokens(/^:root\[data-theme='light'\]$/), ts: LIGHT as Record<string, string> },
}

// CSS token name -> theme.ts key
const MIRROR: Record<string, string> = {
  bg: 'bg', surface: 'surface', text: 'text', muted: 'muted', faint: 'faint', border: 'border',
  accent: 'accent', 'accent-bg': 'accentBg', 'accent-text': 'accentText', 'primary-text': 'accentInk',
  'amber-bg': 'amberBg', 'amber-text': 'amberText', 'red-bg': 'redBg', 'red-text': 'redText',
  'green-bg': 'greenBg', 'green-text': 'greenText', 'blue-bg': 'blueBg', 'blue-text': 'blueText',
  'border-control': 'borderControl',
}

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// Foreground tokens used as text, and every background they sit on.
const TEXT = ['text', 'muted', 'faint', 'accent-text', 'amber-text', 'red-text', 'green-text', 'blue-text']
const BACKGROUNDS = ['bg', 'surface', 'accent-bg', 'amber-bg', 'red-bg', 'green-bg', 'blue-bg']

for (const [name, t] of Object.entries(THEMES)) {
  test(`${name}: theme.ts mirrors the CSS tokens`, () => {
    for (const [cssKey, tsKey] of Object.entries(MIRROR)) {
      assert.ok(t.css[cssKey], `${name}: --color-${cssKey} missing from globals.css`)
      assert.equal(t.ts[tsKey]?.toLowerCase(), t.css[cssKey], `${name}: theme.ts ${tsKey} drifted from --color-${cssKey}`)
    }
  })

  test(`${name}: every text token reaches 4.5:1 on every background token`, () => {
    const failures: string[] = []
    for (const fg of TEXT) for (const bg of BACKGROUNDS) {
      const ratio = contrast(t.css[fg], t.css[bg])
      if (ratio < 4.5) failures.push(`${fg} ${t.css[fg]} on ${bg} ${t.css[bg]} = ${ratio.toFixed(2)}`)
    }
    assert.deepEqual(failures, [])
  })

  test(`${name}: a primary button's label reads on the accent fill`, () => {
    const ratio = contrast(t.css['primary-text'], t.css.accent)
    assert.ok(ratio >= 4.5, `primary-text ${t.css['primary-text']} on accent ${t.css.accent} = ${ratio.toFixed(2)}`)
  })

  test(`${name}: form-control outlines reach 3:1 on bg and surface`, () => {
    for (const bg of ['bg', 'surface']) {
      const ratio = contrast(t.css['border-control'], t.css[bg])
      assert.ok(ratio >= 3, `border-control on ${bg} = ${ratio.toFixed(2)}`)
    }
  })
}

test('the contrast helper agrees with a known WCAG value', () => {
  assert.equal(contrast('#000000', '#ffffff').toFixed(1), '21.0')
  assert.equal(contrast('#777777', '#ffffff').toFixed(2), '4.48')
})
