import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { RESULT_SCREENS } from './results-screens.js'

// Every calculator that offers "Save as image" on its results: the file is a
// 1080x1350 PNG, made on the device (no request leaves the page for it), and
// the "leave out the amounts" option still produces a valid image.
const WITH_IMAGE = ['HouseMuch results', 'RetireWell results', 'DriveReady results', 'HouseMuch affordability', 'TaxWise results', 'MyLedger cashflow diagram', 'DriveReady comparison', 'Renew or Replace results', 'MyLedger scenario comparison']

for (const name of WITH_IMAGE) {
  test(`${name} can be saved as an image`, async ({ browser }) => {
    test.setTimeout(120_000)
    const screen = RESULT_SCREENS.find((s) => s.name === name)
    expect(screen, `no results screen called ${name}`).toBeTruthy()
    const context = await browser.newContext({ serviceWorkers: 'block', acceptDownloads: true })
    const page = await context.newPage()
    try {
      if (screen.clock) await page.clock.setFixedTime(screen.clock)
      await screen.reach(page)
      const box = page.getByTestId('save-result-image').first()
      await box.scrollIntoViewIfNeeded()
      for (const hide of [false, true]) {
        if (hide) await box.getByLabel('Leave out the amounts').check()
        const posts = []
        page.on('request', (r) => { if (r.method() !== 'GET') posts.push(r.url()) })
        const [download] = await Promise.all([
          page.waitForEvent('download'),
          box.getByRole('button', { name: 'Save as image' }).click(),
        ])
        expect(download.suggestedFilename()).toMatch(/^natdtm-[a-z0-9-]+-\d{4}-\d{2}-\d{2}\.png$/)
        const buf = readFileSync(await download.path())
        expect([...buf.subarray(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47])
        expect(buf.readUInt32BE(16)).toBe(1080)
        expect(buf.readUInt32BE(20)).toBe(1350)
        await expect(box.getByRole('status')).toContainText('nothing was uploaded')
        expect(posts).toEqual([])
      }
    } finally {
      await context.close()
    }
  })
}

// InsureCheck has no scripted results screen (it reads the quiz answers from
// session storage), so its share sheet is reached directly.
test('InsureCheck score can be saved as an image from the share sheet', async ({ browser }) => {
  const inputs = JSON.stringify({
    age: 40, annualIncome: 160000, incomeMode: 'annual', hasHosp: 'yes', riskProfile: 'balanced',
    hasDependents: 'yes', hasCI: 'yes', ciAmount: 500000, ciBand: null, hasECI: 'no', eciAmount: null,
    eciBand: null, hasLife: 'yes', lifeAmount: 1800000, lifeBand: null, outstandingDebt: 875000,
    monthlyLoanPayments: 4400, monthlyPremium: 800, yearlyPremium: null, premiumMode: 'monthly',
    hasDI: 'no', diMonthlyBenefit: null, primaryConcern: 'undercovered',
  })
  const context = await browser.newContext({ acceptDownloads: true, serviceWorkers: 'block' })
  await context.addInitScript((i) => { try { sessionStorage.setItem('iga_inputs', i) } catch {} }, inputs)
  const page = await context.newPage()
  try {
    await page.goto('/insure/loading')
    await page.waitForURL('**/insure/results', { timeout: 20_000 })
    await page.getByRole('button', { name: 'Share my score' }).click()
    const box = page.getByTestId('save-result-image')
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      box.getByRole('button', { name: 'Save as image' }).click(),
    ])
    expect(download.suggestedFilename()).toMatch(/^natdtm-insurecheck-\d{4}-\d{2}-\d{2}\.png$/)
    const buf = readFileSync(await download.path())
    expect(buf.readUInt32BE(16)).toBe(1080)
    expect(buf.readUInt32BE(20)).toBe(1350)
  } finally {
    await context.close()
  }
})
