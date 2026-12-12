import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Every public page, in light and dark, at desktop and phone width, must
// have: no uncaught browser error (a hydration mismatch is one), no sideways
// page scroll on a phone, and zero WCAG 2.x A/AA violations from axe-core.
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
const EXTRA_ROUTES = ['/start', '/me', '/import', '/drive/data-status']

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

      for (const e of errors) problems.push(`${route}: uncaught error: ${e}`)

      // Screen-reader users and search engines both lean on a page heading.
      if ((await page.locator('h1').count()) < 1) problems.push(`${route}: has no <h1>`)

      if (m.mobile) {
        const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }))
        if (w.scroll > w.client + 1) problems.push(`${route}: scrolls sideways on a phone (${w.scroll}px content in a ${w.client}px screen)`)
      }

      const { violations } = await new AxeBuilder({ page }).withTags(WCAG).analyze()
      for (const v of violations) {
        for (const n of v.nodes) problems.push(`${route}: ${v.id} (${v.impact}): ${describeNode(n)}`)
      }
      await page.close()
    }
    await context.close()
    expect(problems, `${problems.length} problem(s) across ${routes.length} pages:\n${problems.join('\n')}`).toEqual([])
  })
}

test('on a phone, the portfolio call-to-action is not hidden behind the tab bar', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true })
  const page = await context.newPage()
  await page.goto('/etf/preferences')
  const button = page.getByRole('button', { name: /Generate My Portfolio/ })
  await expect(button).toBeVisible()
  // elementFromPoint returns whatever is actually on top at that spot: if the
  // tab bar covers the button, it returns a tab bar link instead.
  const topmost = await button.evaluate((el) => {
    const r = el.getBoundingClientRect()
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
    return el === hit || el.contains(hit)
  })
  expect(topmost, 'the tab bar sits on top of the Generate My Portfolio button').toBe(true)
  await context.close()
})
