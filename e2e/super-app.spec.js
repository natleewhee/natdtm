import { test, expect } from '@playwright/test'

// Super-app plan PR 3: dashboard home (U8), onboarding (U9), insights
// (U10), device transfer (U11) and share links (U12).

async function fillStep(page, fields) {
  for (const [label, value] of Object.entries(fields)) {
    await page.getByLabel(label, { exact: true }).fill(value)
  }
}

test('a new visitor sees the pitch, a labelled sample and one card per decision', async ({ page }) => {
  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1, name: /Your whole Singapore money picture/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Set up my numbers/ })).toHaveAttribute('href', '/start')
  const sample = page.getByRole('group', { name: "What you'll see" })
  await expect(sample).toContainText('Sample household')
  await expect(sample).toContainText('Net worth')
  await expect(page.getByRole('heading', { name: 'Or start with one decision' })).toBeVisible()
  await expect(page.locator('a.home-tool-card')).toHaveCount(8)
  await expect(page.locator('a.home-tool-card[href="/insure"]')).toContainText('Am I covered enough?')
  await expect(page.getByRole('heading', { name: /^Your money/ })).toHaveCount(0)
})

test('onboarding fills the dashboard and pre-fills the tools', async ({ page }) => {
  // Pinned outside 1 Oct to 31 Dec: this test asserts the SRS per-S$1,000
  // insight, which steps aside for the year-end insight in that window
  // (covered in year-end-reliefs.spec.js).
  await page.clock.setFixedTime('2026-06-15T10:00:00+08:00')
  await page.goto('/start')
  await expect(page.getByText('Just this page')).toBeVisible()
  await fillStep(page, { Age: '34', 'Monthly gross salary': '8000' })
  await page.getByRole('checkbox', { name: /A home I own/ }).check()
  await page.getByRole('checkbox', { name: /Savings, investments and spending/ }).check()
  await expect(page.getByText('Step 1 of 3')).toBeVisible()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'HDB' }).click()
  await fillStep(page, { 'What it would sell for today': '650000', 'Loan still outstanding': '300000', 'Monthly instalment (optional)': '1400' })
  await page.getByRole('button', { name: 'Next' }).click()
  await fillStep(page, { 'Invested today (stocks, ETFs, funds)': '40000' })
  await page.getByRole('button', { name: 'Save and see my picture' }).click()

  await expect(page).toHaveURL(/\/$/)
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  const tiles = page.locator('.dash-tiles')
  // Net worth leads the page: 350k home equity + 40k invested
  await expect(page.locator('.dash-hero').getByRole('link', { name: /Net worth\s*S\$390,000/ })).toBeVisible()
  await expect(tiles.getByRole('link', { name: /Debt servicing \(TDSR\)\s*17\.5%/ })).toBeVisible()
  await expect(tiles.getByRole('link', { name: /Income tax this year/ })).toContainText('S$')
  // Insights: TDSR headroom, SRS per S$1,000, living costs not counted.
  // The top one is the hero's next step; the other two sit below.
  await expect(page.getByRole('group', { name: 'Your next step' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Worth knowing' }).locator('.dash-insight')).toHaveCount(2)
  // Returning visitors get the compact calculator list.
  await expect(page.getByRole('heading', { name: 'All calculators' })).toBeVisible()
  await expect(page.locator('a.home-tool-card')).toHaveCount(8)
  await expect(page.getByText(/S\$3,000\/mo of TDSR room left/)).toBeVisible()
  // The marginal rate is stored as a fraction; the home page shows a percent.
  for (const row of await page.locator('.dash-insight > summary').all()) await row.click()
  await expect(page.getByText(/about S\$70/)).toBeVisible()
  await expect(tiles.getByRole('link', { name: /Income tax this year/ })).toContainText('Marginal rate 7%')

  await page.goto('/tax')
  await expect(page.getByLabel('Age', { exact: true })).toHaveValue('34')
  await expect(page.getByLabel('Monthly salary', { exact: true })).toHaveValue('8,000')
})

test('a TaxWise share link opens view-only and does not touch the visitor\'s profile', async ({ page }) => {
  await page.goto('/tax?shared=1&a=40&s=12000')
  await expect(page.getByText(/viewing numbers someone shared/)).toBeVisible()
  await expect(page.getByLabel('Monthly salary', { exact: true })).toHaveValue('12,000')
  const stored = await page.evaluate(() => window.localStorage.getItem('ndtm_my_numbers_v1'))
  const tax = stored ? JSON.parse(stored).profiles[0].data.tax : null
  expect(tax?.inputs ?? null).toBeNull()
  expect(tax?.annualTax ?? null).toBeNull()

  await page.getByRole('button', { name: 'Keep these as mine' }).click()
  await expect(page).toHaveURL(/\/tax$/)
  await expect.poll(async () => page.evaluate(() => JSON.parse(window.localStorage.getItem('ndtm_my_numbers_v1')).profiles[0].data.tax?.inputs?.monthlySalary)).toBe('12000')
})

test('Send to my phone: the link restores the numbers on another device, and the payload never reaches the server', async ({ page, browser }) => {
  await page.goto('/start')
  await fillStep(page, { 'Monthly gross salary': '9100' })
  await page.getByRole('button', { name: 'Save and see my picture' }).click()
  await expect(page).toHaveURL(/\/$/)

  await page.goto('/me')
  await page.getByRole('button', { name: 'Make a transfer link' }).click()
  await expect(page.getByRole('img', { name: 'QR code for the transfer link' })).toBeVisible()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Copy link' }).click()
  const url = await page.evaluate(() => navigator.clipboard.readText())
  expect(url).toMatch(/\/import#v1\./)

  const phone = await browser.newContext()
  const p2 = await phone.newPage()
  const requested = []
  p2.on('request', (r) => requested.push(r.url()))
  await p2.goto(url)
  await expect(p2.getByText('This link carries:')).toBeVisible()
  await expect(p2).toHaveURL(/\/import$/) // fragment cleared from the address bar
  await p2.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(p2).toHaveURL(/\/$/)
  await expect(p2.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  const payload = url.split('#')[1]
  expect(requested.some((u) => u.includes(payload.slice(3, 40)))).toBe(false)
  await phone.close()
})

test('a damaged transfer link is refused without changing anything', async ({ page }) => {
  await page.goto('/import#v1.not-a-real-payload')
  await expect(page.locator('.me-msg--error')).toContainText(/damaged or incomplete/)
})

test('tool pages carry JSON-LD and a share-preview image', async ({ page, request }) => {
  await page.goto('/tax/the-math')
  const ld = await page.locator('script[type="application/ld+json"]').allTextContents()
  expect(ld.join(' ')).toContain('"TechArticle"')
  const og = await page.locator('meta[property="og:image"]').first().getAttribute('content')
  expect(og).toBeTruthy()
  const img = await request.get(new URL(og).pathname)
  expect(img.status()).toBe(200)
  expect(img.headers()['content-type']).toContain('image/png')
})

test('privacy mode masks every figure on the dashboard and is remembered', async ({ page }) => {
  await page.goto('/')
  await page.evaluate(() => {
    const now = Date.now()
    localStorage.setItem('ndtm_my_numbers_v1', JSON.stringify({ schemaVersion: 1, activeProfileId: 'p1', profiles: [{ id: 'p1', name: 'Me', createdAt: 1, updatedAt: 2, data: { version: 7,
      house: { outstandingBalance: 400000, monthlyInstalment: 2000, propertyValue: 1200000, savedAt: now },
      retire: { salary: 10000, oaBalance: 120000, saBalance: 80000, maBalance: 50000, savedAt: now },
      tax: { annualTax: 6200, marginalRate: 0.115, monthlyTakeHome: 7600, savedAt: now } } }] }))
  })
  await page.reload()
  const dash = page.locator('section.dash')
  await expect(dash).toContainText('S$1,050,000')
  const toggle = page.getByRole('button', { name: 'Hide numbers' })
  await expect(toggle).toHaveAttribute('aria-pressed', 'false')

  await toggle.click()
  await expect(page.getByRole('button', { name: 'Show numbers' })).toHaveAttribute('aria-pressed', 'true')
  await expect(dash).toContainText('Numbers hidden')
  // No amount, rate or score digit is left in the tiles or insights.
  // Public rules (the 55% TDSR limit, the S$15,300 SRS cap, "per S$1,000")
  // stay readable; nothing of the user's own is left.
  const raw = (await dash.locator('.dash-hero, .dash-tiles, .dash-insights').allInnerTexts()).join(' ')
  const text = raw.replace(/55%|S\$15,300|S\$1,000(?![\d,])/g, '')
  expect(text).not.toMatch(/S\$\s?\d/)
  expect(text).not.toMatch(/\d+(\.\d+)?%/)
  expect(raw).toContain('S$••••••')
  expect(raw).toContain('Bank limit 55%')

  await page.reload()
  await expect(page.getByRole('button', { name: 'Show numbers' })).toBeVisible()
  await page.getByRole('button', { name: 'Show numbers' }).click()
  await expect(dash).toContainText('S$1,050,000')
})

test('the one-page summary lists the key figures; the retirement notice shows once', async ({ page }) => {
  await page.goto('/start')
  await fillStep(page, { 'Monthly gross salary': '9100' })
  await page.getByRole('checkbox', { name: /CPF balances/ }).check()
  await page.getByRole('button', { name: 'Next' }).click()
  await fillStep(page, { 'Ordinary Account (OA)': '50000' })
  await page.getByRole('button', { name: 'Save and see my picture' }).click()
  await expect(page).toHaveURL(/\/$/)

  // Someone who started after WhatETF went is never told about it; an older profile is, once.
  const notice = page.getByRole('complementary', { name: 'What changed' })
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  await expect(notice).toHaveCount(0)
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ndtm_my_numbers_v1'))
    s.profiles[0].createdAt = Date.parse('2026-11-01')
    localStorage.setItem('ndtm_my_numbers_v1', JSON.stringify(s))
  })
  await page.reload()
  await expect(notice).toContainText('WhatETF has been retired')
  await notice.getByRole('button', { name: 'Got it' }).click()
  await expect(notice).toHaveCount(0)
  await page.reload()
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  await expect(notice).toHaveCount(0)

  await page.goto('/me')
  await page.getByRole('link', { name: /Print a one-page summary/ }).click()
  await expect(page).toHaveURL(/\/me\/summary$/)
  await expect(page.getByRole('heading', { level: 1, name: /My money summary/ })).toBeVisible()
  await expect(page.getByRole('table', { name: 'Key figures' })).toContainText('Net worth')
  await expect(page.getByRole('button', { name: 'Print / save as PDF' })).toBeVisible()
})

test('/house/afford: sizes the most you can buy and shows what stops it', async ({ page }) => {
  await page.goto('/house/afford')
  await expect(page.getByRole('heading', { level: 1, name: 'How much home can I buy?' })).toBeVisible()
  await expect(page.getByText('Enter an income and some cash or CPF above.')).toBeVisible()
  await page.getByLabel('Gross monthly income (household)').fill('8000')
  await page.getByLabel('Cash you can put in').fill('400000')
  await page.getByLabel('CPF Ordinary Account you can use').fill('300000')
  const max = page.getByTestId('afford-max')
  await expect(max).toContainText('S$')
  const before = await max.textContent()
  await page.getByLabel('Monthly loan repayments today').fill('2500')
  await expect(max).not.toHaveText(before)
  await expect(page.getByText('What stops it going higher.')).toBeVisible()
  await expect(page.getByRole('table', { name: 'Loan tenure' })).toContainText('35')
  await expect(page.getByRole('table', { name: 'Interest rate' })).toContainText('(yours)')
  // HDB: the Mortgage Servicing Ratio becomes the limit.
  await page.getByRole('button', { name: 'HDB flat' }).click()
  await page.getByLabel('Monthly loan repayments today').fill('0')
  await expect(page.getByText(/MSR/).first()).toBeVisible()
})

test('/house/afford: a link from the sale calculator carries the proceeds over', async ({ page }) => {
  // Junk values are ignored rather than trusted.
  await page.goto('/house/afford?cash=abc&cpf=-5')
  await expect(page.getByLabel('Cash you can put in')).toHaveValue('')
  await page.goto('/house/afford?cash=250000&cpf=90000&kind=hdb&bogus=1')
  await expect(page.getByLabel('Cash you can put in')).toHaveValue(/250,?000/)
  await expect(page.getByLabel('CPF Ordinary Account you can use')).toHaveValue(/90,?000/)
  await expect(page.getByRole('button', { name: 'HDB flat' })).toHaveAttribute('aria-pressed', 'true')
})

test('net worth history: one point a day, a change line on the home page, and a history page', async ({ page }) => {
  const KEY = 'ndtm_my_numbers_v1'
  const profile = (oa) => JSON.stringify({
    schemaVersion: 1, activeProfileId: 'h', profiles: [{
      id: 'h', name: 'My Numbers', createdAt: 1, updatedAt: 1,
      data: {
        version: 8,
        retire: { source: 'manual', savedAt: Date.now(), salary: 9000, oaBalance: oa, saBalance: 80000, maBalance: 60000, investmentBalance: 150000, monthlyContribution: 1500 },
      },
    }],
  })
  // Day 1: a net worth and a single point, so no change line and no history link yet.
  await page.clock.setFixedTime(new Date('2026-11-01T04:00:00Z'))
  await page.addInitScript(([k, p]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, p) }, [KEY, profile(120000)])
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  await expect(page.getByTestId('net-worth-delta')).toHaveCount(0)
  await page.goto('/me/history')
  await expect(page.getByRole('heading', { name: 'Not enough days yet' })).toBeVisible()

  // Two weeks later the OA balance is S$10,000 higher.
  await page.evaluate((k) => {
    const store = JSON.parse(localStorage.getItem(k))
    store.profiles[0].data.retire.oaBalance = 130000
    localStorage.setItem(k, JSON.stringify(store))
  }, KEY)
  await page.clock.setFixedTime(new Date('2026-11-15T04:00:00Z'))
  await page.goto('/')
  await expect(page.getByTestId('net-worth-delta')).toHaveText('+S$10,000 since 1 Nov')
  await page.getByRole('link', { name: /See how your net worth has moved/ }).click()
  await expect(page).toHaveURL(/\/me\/history$/)
  await expect(page.getByRole('heading', { name: /S\$420,000 on 15 Nov 2026/ })).toBeVisible()
  await expect(page.getByRole('img', { name: /Net worth from S\$410,000 on 1 Nov 2026 to S\$420,000 on 15 Nov 2026, 2 points/ })).toBeVisible()
  await expect(page.getByText('+S$10,000')).not.toHaveCount(0)
  await page.getByText(/Show the data/).click()
  await expect(page.getByRole('table', { name: /Net worth by day/ })).toContainText('1 Nov 2026')

  // The points download as a spreadsheet-ready CSV, real figures, Singapore dates.
  const [csvDownload] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download as CSV' }).click(),
  ])
  expect(csvDownload.suggestedFilename()).toBe('natdtm-net-worth-2026-11-15.csv')
  const { readFileSync } = await import('node:fs')
  expect(readFileSync(await csvDownload.path(), 'utf8')).toBe('date,net_worth_sgd\r\n2026-11-01,410000\r\n2026-11-15,420000\r\n')

  // The printable summary quotes the same movement.
  await page.goto('/me/summary')
  await expect(page.getByTestId('sum-history')).toContainText('from S$410,000 on 1 November 2026 to S$420,000 on 15 November 2026 (up S$10,000)')
  await page.goBack()

  // Clearing removes the points but not the numbers.
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Clear this history' }).click()
  await expect(page.getByRole('heading', { name: 'Not enough days yet' })).toBeVisible()
})

test('the money summary can be saved as a picture, made on the device', async ({ page }) => {
  const KEY = 'ndtm_my_numbers_v1'
  const store = JSON.stringify({
    schemaVersion: 1,
    activeProfileId: 'h',
    profiles: [{
      id: 'h', name: 'My Numbers', createdAt: 1, updatedAt: 1,
      data: { version: 8, retire: { source: 'manual', savedAt: Date.now(), salary: 9000, oaBalance: 120000, saBalance: 80000, maBalance: 60000, investmentBalance: 150000, monthlyContribution: 1500 } },
    }],
  })
  await page.addInitScript(([k, p]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, p) }, [KEY, store])
  const outbound = []
  page.on('request', (r) => { if (r.method() !== 'GET' || r.postData()) outbound.push(r.url()) })

  await page.goto('/me/summary')
  for (const hide of [false, true]) {
    const box = page.getByLabel('Leave out the amounts')
    if (hide) await box.check()
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Save as image' }).click(),
    ])
    expect(download.suggestedFilename()).toMatch(/^natdtm-summary-\d{4}-\d{2}-\d{2}\.png$/)
    const fs = await import('node:fs')
    const buf = fs.readFileSync(await download.path())
    expect([...buf.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
    expect(buf.readUInt32BE(16)).toBe(1080)
    expect(buf.readUInt32BE(20)).toBe(1350)
    await expect(page.getByRole('status')).toContainText('nothing was uploaded')
  }
  expect(outbound).toEqual([])
})

test('a net worth goal shows progress and a straight-line date, and can be removed', async ({ page }) => {
  const KEY = 'ndtm_my_numbers_v1'
  const profile = (oa) => JSON.stringify({
    schemaVersion: 1, activeProfileId: 'h', profiles: [{
      id: 'h', name: 'My Numbers', createdAt: 1, updatedAt: 1,
      data: { version: 8, retire: { source: 'manual', savedAt: Date.now(), salary: 9000, oaBalance: oa, saBalance: 80000, maBalance: 60000, investmentBalance: 150000, monthlyContribution: 1500 } },
    }],
  })
  await page.clock.setFixedTime(new Date('2026-11-01T04:00:00Z'))
  await page.addInitScript(([k, p]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, p) }, [KEY, profile(120000)])
  await page.goto('/')
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  await expect(page.getByTestId('net-worth-goal')).toHaveCount(0)

  await page.goto('/me/history')
  // A blank or zero goal is refused with a message.
  await page.getByRole('button', { name: 'Set goal' }).click()
  await expect(page.locator('#goal-err')).toContainText('above zero')
  await page.getByLabel('Net worth goal (S$)').fill('1,000,000')
  await page.getByRole('button', { name: 'Set goal' }).click()
  await expect(page.getByTestId('goal-progress')).toContainText('S$410,000 of S$1,000,000 · 41%')
  await expect(page.getByTestId('goal-progress')).toContainText('Come back after a couple of weeks')

  // Two weeks later, S$10,000 higher: 10,000 over 14 days, 590,000 to go, so about 826 days.
  await page.evaluate((k) => {
    const store = JSON.parse(localStorage.getItem(k))
    store.profiles[0].data.retire.oaBalance = 130000
    localStorage.setItem(k, JSON.stringify(store))
  }, KEY)
  await page.clock.setFixedTime(new Date('2026-11-15T04:00:00Z'))
  await page.goto('/')
  await expect(page.getByTestId('net-worth-goal')).toHaveText('42% of your S$1,000,000 goal')
  await page.goto('/me/history')
  await expect(page.getByTestId('goal-progress')).toContainText('S$420,000 of S$1,000,000 · 42%')
  await expect(page.getByTestId('goal-progress')).toContainText(/reach it around \w+ 2029/)
  await expect(page.getByRole('progressbar', { name: /Progress to your net worth goal/ })).toHaveAttribute('aria-valuenow', '42')

  // The chart draws the goal only when it sits inside the plotted range; here S$1M is far above it.
  await expect(page.getByTestId('hist-goal-line')).toHaveCount(0)
  await expect(page.getByTestId('hist-goal-note')).toContainText('S$1,000,000 goal is above this chart')
  await page.getByLabel('Change the goal (S$)').fill('415,000')
  await page.getByRole('button', { name: 'Update' }).click()
  await expect(page.getByTestId('hist-goal-line')).toHaveCount(1)
  await expect(page.getByTestId('hist-goal-note')).toHaveCount(0)
  await page.getByLabel('Change the goal (S$)').fill('1,000,000')
  await page.getByRole('button', { name: 'Update' }).click()

  // The printable summary carries the goal too.
  await page.goto('/me/summary')
  await expect(page.getByTestId('sum-goal')).toHaveText('42% of your S$1,000,000 goal: S$420,000 so far, S$580,000 to go.')
  await page.goBack()

  await page.getByRole('button', { name: 'Remove goal' }).click()
  await expect(page.getByTestId('goal-progress')).toHaveCount(0)
  await page.goto('/')
  await expect(page.getByTestId('net-worth-goal')).toHaveCount(0)
})

test('cash savings from MyLedger carry into the home ceiling insight and the affordability form', async ({ page }) => {
  const KEY = 'ndtm_my_numbers_v1'
  const profile = JSON.stringify({
    schemaVersion: 1, activeProfileId: 'h', profiles: [{
      id: 'h', name: 'My Numbers', createdAt: 1, updatedAt: 1,
      data: {
        version: 8,
        retire: { source: 'manual', savedAt: Date.now(), salary: 10000, oaBalance: 150000, saBalance: 80000, maBalance: 60000, investmentBalance: 150000, monthlyContribution: 1500 },
        flow: { source: 'auto', savedAt: Date.now(), livingExpenses: 3000, monthlySurplus: 1000, trueSavingsRate: 0.3, cashSavingsRate: 0.2, runwayMonths: 8, liquidSavings: 120000 },
      },
    }],
  })
  await page.addInitScript(([k, p]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, p) }, [KEY, profile])
  await page.goto('/')
  await expect(page.getByText(/is the most home these numbers could buy/)).toBeVisible()
  const working = page.getByRole('link', { name: /See the working in HouseMuch/ })
  if (!(await working.isVisible())) await page.getByText(/is the most home these numbers could buy/).click()
  await working.click()
  await expect(page).toHaveURL(/\/house\/afford$/)
  await expect(page.getByLabel('Cash you can put in')).toHaveValue(/120,?000/)
  await expect(page.getByLabel('CPF Ordinary Account you can use')).toHaveValue(/150,?000/)
})

test('/house/afford: a long tenure or an older buyer gets the MAS reduced loan cap', async ({ page }) => {
  await page.goto('/house/afford')
  await page.getByLabel('Gross monthly income (household)').fill('12000')
  await page.getByLabel('Cash you can put in').fill('300000')
  await page.getByLabel('CPF Ordinary Account you can use').fill('200000')
  await page.locator('[data-more]').first().click()
  await page.getByLabel('Loan tenure').fill('35')
  await expect(page.getByTestId('afford-limits')).toContainText('Loan cap 55%')
  await page.getByLabel('Loan tenure').fill('25')
  await expect(page.getByTestId('afford-limits')).toHaveCount(0)
  await page.getByLabel('Your age').fill('45')
  await expect(page.getByTestId('afford-limits')).toContainText('past age 65')
  // HDB loan: tenure is cut to end by 65 instead.
  await page.getByRole('button', { name: 'HDB flat' }).click()
  await page.getByRole('button', { name: 'HDB loan' }).click()
  await expect(page.getByTestId('afford-limits')).toContainText('runs 20 years')
})

test('/house/afford: HDB grants for first-timers raise the ceiling and show in the split', async ({ page }) => {
  await page.goto('/house/afford')
  await page.getByRole('button', { name: 'HDB flat' }).click()
  await page.getByRole('button', { name: 'HDB loan' }).click()
  await page.getByLabel('Gross monthly income (household)').fill('6000')
  await page.getByLabel('Cash you can put in').fill('20000')
  await page.getByLabel('CPF Ordinary Account you can use').fill('40000')
  const max = page.getByTestId('afford-max')
  const before = await max.textContent()
  await page.getByRole('button', { name: /HDB grants/ }).click()
  await page.getByLabel('Who is buying').selectOption('first')
  await expect(page.getByTestId('afford-grants')).toContainText('S$130,000')
  await expect(max).not.toHaveText(before)
  await expect(page.getByText('Of that, paid by HDB grants')).toBeVisible()
})

test('/house/afford: an HDB loan ends 20 years before the lease, and singles get their own grants', async ({ page }) => {
  await page.goto('/house/afford')
  await page.getByRole('button', { name: 'HDB flat' }).click()
  await page.getByRole('button', { name: 'HDB loan' }).click()
  await page.getByLabel('Gross monthly income (household)').fill('4000')
  await page.getByLabel('Cash you can put in').fill('20000')
  await page.getByLabel('CPF Ordinary Account you can use').fill('60000')
  await page.locator('[data-more]').first().click()
  await page.getByLabel('Lease left on the flat').fill('35')
  await expect(page.getByTestId('afford-limits')).toContainText('runs 15 years')
  await page.getByRole('button', { name: /HDB grants/ }).click()
  await page.getByLabel('Who is buying').selectOption('single')
  // S$4,000: Enhanced grant S$10,000 plus the S$40,000 resale grant.
  await expect(page.getByTestId('afford-grants')).toContainText('S$50,000')
})

test('profiles too big for one QR code each get their own, and the link carries them all', async ({ page, browser }) => {
  let seed = 7 // random-looking text, so it does not compress
  const noise = (n) => Array.from({ length: n }, () => String.fromCharCode(97 + ((seed = (seed * 48271) % 2147483647) % 26))).join('')
  const profiles = ['Me', 'Joint', 'Mum'].map((name, i) => ({
    id: `p${i}`, name, createdAt: 1, updatedAt: 2, data: { version: 8, tax: { monthlyTakeHome: 7600, savedAt: 1, inputs: { note: noise(1200 + i) + i } } },
  }))
  await page.addInitScript((s) => localStorage.setItem('ndtm_my_numbers_v1', s), JSON.stringify({ schemaVersion: 1, activeProfileId: 'p0', profiles }))
  await page.goto('/me')
  await page.getByRole('button', { name: 'Make a transfer link' }).click()
  await expect(page.getByRole('img', { name: 'QR code for Me' })).toBeVisible()
  await page.getByRole('group', { name: 'Profile to scan' }).getByRole('button', { name: 'Mum' }).click()
  await expect(page.getByRole('img', { name: 'QR code for Mum' })).toBeVisible()
  await page.context().grantPermissions(['clipboard-read', 'clipboard-write'])
  await page.getByRole('button', { name: 'Copy link' }).click()
  const url = await page.evaluate(() => navigator.clipboard.readText())

  const phone = await browser.newContext()
  const p2 = await phone.newPage()
  await p2.goto(url)
  await expect(p2.locator('.me-profiles li')).toHaveCount(3)
  await expect(p2.locator('.me-warn')).toHaveCount(0) // nothing here to lose
  await p2.getByRole('button', { name: 'Import', exact: true }).click()
  await expect(p2).toHaveURL(/\/$/)
  expect(await p2.evaluate(() => JSON.parse(localStorage.getItem('ndtm_my_numbers_v1')).profiles.map((p) => p.name))).toEqual(['Me', 'Joint', 'Mum'])
  await phone.close()
})
