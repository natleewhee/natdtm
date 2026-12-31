import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { openDetails, openMore } from './results-screens.js'

// Types real numbers into HouseMuch, RetireWell and DriveReady and checks the
// figures on screen. e2e/fixtures/expectations.json is kept engine-true by
// src/lib/shared/e2e-expectations.test.ts, so a page that wires a field to the
// wrong engine input fails here.
const fx = JSON.parse(readFileSync(new URL('./fixtures/expectations.json', import.meta.url), 'utf8'))

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime(fx.clock)
})

// A result row is a label span beside a value span.
const row = (page, label) => page.getByText(label, { exact: true }).first().locator('..')

async function fillAll(page, inputs) {
  await openMore(page)
  for (const [label, value] of Object.entries(inputs)) {
    await page.getByLabel(label, { exact: true }).fill(value)
  }
}

test('/house shows the engine-true profit, loan payoff and CPF refund', async ({ page }) => {
  // The fixture's sale date is a year before its clock; without pinning, the
  // page's "recent sale" rules drift as real time passes and this test ages.
  await page.clock.setFixedTime(fx.clock)
  await page.goto('/house')
  await fillAll(page, fx.house.inputs)
  await page.getByRole('button', { name: 'Calculate my true profit/loss' }).click()
  const e = fx.house.expected
  await expect(page.getByText(e.hero, { exact: true }).first()).toBeVisible()
  await openDetails(page)
  for (const [label, value] of Object.entries(e)) {
    if (label === 'hero') continue
    await expect(row(page, label)).toContainText(value)
  }
})

test('/retire shows the engine-true CPF balances, portfolio and nest egg', async ({ page }) => {
  await page.goto('/retire')
  await fillAll(page, fx.retire.inputs)
  await page.getByRole('button', { name: 'Check my retirement readiness' }).click()
  const e = fx.retire.expected
  await expect(page.getByText(e.hero, { exact: true }).first()).toBeVisible()
  await openDetails(page)
  for (const [label, value] of Object.entries(e)) {
    if (label === 'hero') continue
    await expect(row(page, label)).toContainText(value)
  }
})

test('/drive shows the engine-true instalment, loan, interest and take-home for a fixed car and COE', async ({ page }) => {
  const d = fx.drive
  // Live data can't move the number: COE and the car catalogue are stubbed.
  await page.route('**/drive/api/coe', (route) => route.fulfill({
    json: { status: 'live', catA: { premium: d.coe.catA }, catB: { premium: d.coe.catB }, month: '2026-11', biddingNo: 2 },
  }))
  await page.route('**/drive/api/car-catalog', (route) => route.fulfill({
    json: { cars: [d.car], updatedAt: '2026-11-30' },
  }))
  await page.goto(`/drive?carA=${d.car.id}&tenure=${d.tenure}`)
  await fillAll(page, d.inputs)
  await page.getByRole('button', { name: /Check if I can afford/ }).click()
  await expect(page.getByRole('heading', { name: 'Yes, you can afford this car.' })).toBeVisible()
  await openDetails(page)
  const e = d.expected
  for (const label of ['Monthly instalment', 'Actual loan', 'Total interest', 'Your take-home']) {
    // The stat boxes count up to their value, so allow for the animation.
    await expect(page.getByText(label, { exact: true }).first().locator('..')).toContainText(e[label], { timeout: 10_000 })
  }
  await expect(page.getByText(e.totalRepayable)).toBeVisible()
  await expect(page.getByText(e.verdict, { exact: true }).first()).toBeVisible()
})
