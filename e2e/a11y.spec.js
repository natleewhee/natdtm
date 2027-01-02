import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { RESULT_SCREENS } from './results-screens.js'

// Every public page AND every calculator's results screen, in light and dark,
// at desktop and phone width, must have: no uncaught browser error (a
// hydration mismatch is one), a page heading, zero WCAG 2.x A/AA violations
// from axe-core, and, on a phone, no sideways page scroll and no touch target
// under 44px tall or 36px wide (see TAP_MIN_* below).
//
// Why this exists: a Dec 2026 sweep found colour pairs at 1.4:1 in light
// mode (dark-theme colours copied onto light cards), a muted-text token that
// fell under 4.5:1 on tinted cards across ~50 pages, a hydration error on
// /drive/coe-explained, a button row that ran off the screen on /retire, and
// a call-to-action hidden behind the mobile tab bar. None of it showed in the
// existing smoke tests, which only assert that a heading renders.
//
// Pages are visited with a populated profile (and a finished InsureCheck),
// because the dashboard, the cross-tool "use these numbers" banners and the
// results screens only exist once numbers are saved. That is the state most
// returning visitors see, and it is where the overflow bug was.

const STORE_KEY = 'ndtm_my_numbers_v1'
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']

// Public pages that the sitemap leaves out.
const EXTRA_ROUTES = ['/town', '/penalty', '/start', '/me', '/me/summary', '/me/history', '/import', '/drive/data-status']

const now = Date.now()
const SAVED_PROFILE = JSON.stringify({
  schemaVersion: 1,
  activeProfileId: 'e2e',
  profiles: [{
    id: 'e2e', name: 'My Numbers', createdAt: now, updatedAt: now,
    data: {
      version: 7,
      house: { source: 'manual', savedAt: now, cashProceeds: 600000, totalCPFRefund: 130000, salePrice: 1300000, saleDate: '2026-02-01', outstandingBalance: 420000, rate: 3, tenureRemaining: 22, monthlyInstalment: 2500, propertyValue: 1300000, cpfServicing: 1200, propertyType: 'private' },
      drive: { source: 'manual', savedAt: now, monthlyInstalment: 1500, carLabel: 'Toyota Corolla', salary: 9000, loanOutstanding: 60000, rate: 2.8, tenureRemaining: 5, carValue: 90000 },
      retire: { source: 'manual', savedAt: now, salary: 9000, oaBalance: 120000, saBalance: 80000, maBalance: 60000, investmentBalance: 150000, monthlyContribution: 1500 },
      insure: { source: 'manual', savedAt: now, monthlyPremium: 450, score: 62 },
      // marginalRate is a fraction (0.115 = 11.5%)
      tax: { source: 'manual', savedAt: now, monthlyTakeHome: 7800, annualTax: 14000, marginalRate: 0.115, age: 35, ya: 2026 },
      // A slot from before WhatETF was retired: version 7 stays on purpose so
      // every page in the sweep also proves an old saved profile migrates cleanly.
      etf: { source: 'manual', savedAt: now, portfolioValue: 50000, monthlyContribution: 1000 },
      flow: { source: 'manual', savedAt: now, livingExpenses: 3500, monthlySurplus: 1800, trueSavingsRate: 0.2, cashSavingsRate: 0.25 },
      ledger: null, insureHistory: null,
    },
  }],
})

// A completed InsureCheck with real gaps and loans, so the results screen
// renders its gap rows and loan wording.
const INSURE_INPUTS = JSON.stringify({
  age: 40, annualIncome: 160000, incomeMode: 'annual', hasHosp: 'yes', riskProfile: 'balanced',
  hasDependents: 'yes', hasCI: 'yes', ciAmount: 500000, ciBand: null, hasECI: 'no', eciAmount: null,
  eciBand: null, hasLife: 'yes', lifeAmount: 1800000, lifeBand: null, outstandingDebt: 875000,
  monthlyLoanPayments: 4400, monthlyPremium: 800, yearlyPremium: null, premiumMode: 'monthly',
  hasDI: 'no', diMonthlyBenefit: null, primaryConcern: 'undercovered',
})

async function publicRoutes(request) {
  const xml = await (await request.get('/sitemap.xml')).text()
  const fromSitemap = [...xml.matchAll(/<loc>https?:\/\/[^/<]+([^<]*)<\/loc>/g)].map((m) => m[1] || '/')
  expect(fromSitemap.length, 'sitemap.xml lists no pages').toBeGreaterThan(10)
  return [...new Set([...fromSitemap, ...EXTRA_ROUTES])]
}

const describeNode = (n) => `${n.target.join(' ')}  ${(n.any[0]?.message ?? n.failureSummary ?? '').split('\n')[0]}`.slice(0, 220)

// Touch targets on a phone. 44px is the usual thumb-reach guidance (WCAG 2.5.8
// itself only asks for 24px). Height is the strict dimension; width may drop to
// 36px because a seven-button stepper (DriveReady's loan tenure) has to fit a
// 320px screen. Links and buttons inside running text are exempt, as in
// WCAG 2.5.8: they are text, not controls, and inflating them breaks the line.
// Keep in step with `--tap-min` and the touch rule in globals.css.
const TAP_MIN_HEIGHT = 44
const TAP_MIN_WIDTH = 36

/**
 * Everything wrong with the page as it currently stands.
 * @param {import('@playwright/test').Page} page
 * @param {string} label  what to call the page in a failure message
 * @param {{ phone: boolean, errors: string[] }} opts  `errors` are the uncaught
 *   errors gathered since navigation began
 */
async function auditPage(page, label, { phone, errors }) {
  const problems = []
  for (const e of errors) problems.push(`${label}: uncaught error: ${e}`)

  // Screen-reader users and search engines both lean on a page heading.
  if ((await page.locator('h1').count()) < 1) problems.push(`${label}: has no <h1>`)

  if (phone) {
    const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
    if (w.scroll > w.client + 1) problems.push(`${label}: scrolls sideways on a phone (${w.scroll}px content in a ${w.client}px screen)`)

    const small = await page.evaluate(([minH, minW]) => {
      const visible = (el) => {
        const r = el.getBoundingClientRect(); const s = getComputedStyle(el)
        return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none'
      }
      const controls = document.querySelectorAll(
        'a[href], button, [role="button"], [role="tab"], summary, select, textarea, ' +
        'input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="range"])')
      return [...controls].filter(visible).filter((el) => {
        if (el.closest('.sr-only')) return false
        const linkInText = el.tagName === 'A' && getComputedStyle(el).display === 'inline' && el.closest('p, li, td, dd, figcaption')
        const buttonInText = (el.tagName === 'BUTTON' || el.getAttribute('role') === 'button') && el.closest('p')
        if (linkInText || buttonInText) return false
        const r = el.getBoundingClientRect()
        return r.height < minH - 0.5 || r.width < minW - 0.5
      }).map((el) => {
        const r = el.getBoundingClientRect()
        const text = (el.getAttribute('aria-label') || el.textContent || el.getAttribute('placeholder') || '').trim().replace(/\s+/g, ' ').slice(0, 40)
        return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.trim().split(/\s+/)[0] : ''} "${text}" is ${Math.round(r.width)}x${Math.round(r.height)}px`
      })
    }, [TAP_MIN_HEIGHT, TAP_MIN_WIDTH])
    for (const t of small) problems.push(`${label}: touch target too small (needs ${TAP_MIN_WIDTH}x${TAP_MIN_HEIGHT}px): ${t}`)
  }

  const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze()
  for (const v of violations) {
    for (const n of v.nodes) problems.push(`${label}: ${v.id} (${v.impact}): ${describeNode(n)}`)
  }
  return problems
}

const MATRIX = [
  { scheme: 'light', size: 'desktop', viewport: { width: 1280, height: 800 } },
  { scheme: 'dark', size: 'desktop', viewport: { width: 1280, height: 800 } },
  { scheme: 'light', size: 'phone', viewport: { width: 390, height: 844 }, mobile: true },
  { scheme: 'dark', size: 'phone', viewport: { width: 390, height: 844 }, mobile: true },
]

for (const m of MATRIX) {
  test(`every page is accessible and error-free: ${m.scheme}, ${m.size}`, async ({ browser, request }) => {
    test.setTimeout(240_000)
    const routes = [...(await publicRoutes(request)), '/insure/results']
    const context = await browser.newContext({
      viewport: m.viewport, isMobile: !!m.mobile, hasTouch: !!m.mobile, colorScheme: m.scheme,
    })
    await context.addInitScript(([key, profile, inputs]) => {
      try {
        if (!localStorage.getItem(key)) localStorage.setItem(key, profile)
        sessionStorage.setItem('iga_inputs', inputs)
      } catch {}
    }, [STORE_KEY, SAVED_PROFILE, INSURE_INPUTS])

    const problems = []
    for (const route of routes) {
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message.split('\n')[0].slice(0, 160)))
      const res = await page.goto(route, { waitUntil: 'load' })
      if (res?.status() !== 200) problems.push(`${route}: HTTP ${res?.status()}`)
      // The results screen animates its bars in; everything else settles fast.
      await page.waitForTimeout(route === '/insure/results' ? 2200 : 450)
      problems.push(...await auditPage(page, route, { phone: !!m.mobile, errors }))
      await page.close()
    }
    await context.close()
    expect(problems, `${problems.length} problem(s) across ${routes.length} pages:\n${problems.join('\n')}`).toEqual([])
  })

  // The answer screens have their own cards, colours and charts, and only
  // exist once a form is filled in, so each is reached by a scripted flow
  // (results-screens.js) from a clean profile, which is what a first visit has.
  // One test per screen so each has its own time budget: a single test over
  // every screen outgrew any fixed limit as screens were added.
  for (const screen of RESULT_SCREENS) {
    test(`${screen.name} is accessible and error-free: ${m.scheme}, ${m.size}`, async ({ browser }) => {
      test.setTimeout(120_000)
      // Service workers blocked: once one has registered it answers fetches
      // itself, and page.route() never sees them, so the stubbed COE and car
      // catalogue would be silently replaced by live data.
      const context = await browser.newContext({
        viewport: m.viewport, isMobile: !!m.mobile, hasTouch: !!m.mobile, colorScheme: m.scheme, serviceWorkers: 'block',
      })
      const page = await context.newPage()
      const errors = []
      page.on('pageerror', (e) => errors.push(e.message.split('\n')[0].slice(0, 160)))
      try {
        if (screen.clock) await page.clock.setFixedTime(screen.clock)
        try {
          await screen.reach(page)
        } catch (e) {
          throw new Error(`${screen.name}: could not reach the results screen: ${String(e.message).replace(/\x1b\[[0-9;]*m/g, '').split('\n').slice(0, 8).join(' | ').slice(0, 600)}`)
        }
        await page.waitForTimeout(1200) // count-up stats and chart transitions settle
        const problems = await auditPage(page, screen.name, { phone: !!m.mobile, errors })
        expect(problems, `${problems.length} problem(s) on ${screen.name}:\n${problems.join('\n')}`).toEqual([])
      } finally {
        await context.close()
      }
    })
  }
}
