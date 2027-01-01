import { test, expect } from '@playwright/test'
import { openMore } from './results-screens.js'

// Rules that changed for 2027, checked in the real pages.

test('/house/afford: an HDB loan warns above HDB\'s income ceiling, a bank loan does not', async ({ page }) => {
  await page.goto('/house/afford')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'HDB flat', exact: true }).click()
  await page.getByRole('button', { name: 'HDB loan', exact: true }).click()
  await page.locator('#aff-cash').fill('50000')
  await page.locator('#aff-cpf').fill('100000')
  await page.locator('#aff-income').fill('18000')
  await expect(page.getByTestId('afford-hdb-income')).toContainText('S$16,000')
  await page.locator('#aff-income').fill('15000')
  await expect(page.getByTestId('afford-hdb-income')).toHaveCount(0)
  await page.locator('#aff-income').fill('18000')
  await page.getByRole('button', { name: 'Bank loan', exact: true }).click()
  await expect(page.getByTestId('afford-hdb-income')).toHaveCount(0)
})

test('/retire: CPF LIFE can start at 70, and the section follows it', async ({ page }) => {
  await page.goto('/retire')
  await openMore(page)
  await page.getByLabel('Current age', { exact: true }).fill('35')
  await page.getByLabel('Monthly salary', { exact: true }).fill('7000')
  await page.getByLabel('Desired monthly withdrawal', { exact: true }).fill('3000')
  await page.getByLabel('Start CPF LIFE at', { exact: true }).selectOption('70')
  await page.getByRole('button', { name: 'Check my retirement readiness' }).click()
  await page.getByRole('button', { name: 'CPF LIFE from 70' }).click()
  await expect(page.getByText('If you start at 65')).toBeVisible()
  await expect(page.getByText('If you start at 70')).toHaveCount(0)
})

test('car catalogue: prices quoted for an earlier year carry today\'s VES and EEAI', async ({ request }) => {
  const res = await request.get('/drive/api/car-catalog')
  expect(res.ok()).toBe(true)
  const { cars } = await res.json()
  expect(cars.length).toBeGreaterThan(0)
  for (const c of cars) expect(c.price).toBe(c.listPrice + c.priceAdjust)
  // A 2026-priced EV in the top rebate band is never cheaper from 2027 (no EEAI, a smaller
  // rebate). One with a small OMV stays level: its ARF was already rebated to zero both years.
  if (new Date() >= new Date('2027-01-01')) {
    const evs2026 = cars.filter((c) => !c.pricedFor && c.vesBand === 'A' && (c.rateTier === 'tesla' || (/Electric/.test(c.type) && !/Hybrid|PHEV|e-Power/i.test(c.type))))
    for (const c of evs2026) expect(c.priceAdjust).toBeGreaterThanOrEqual(0)
    const bigEvs = evs2026.filter((c) => c.omv > 25_000)
    for (const c of bigEvs) expect(c.priceAdjust).toBeGreaterThan(0)
  }
})
