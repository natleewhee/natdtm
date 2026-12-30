import { test, expect } from '@playwright/test'
import { openDetails } from './results-screens.js'

// 15 Feb 2027: filing season for YA 2027 (2026 income). Both 2026 and 2027
// are offered, and the default is the year being filed.
test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2027-02-15T10:00:00+08:00')
})

test('/tax offers two income years in filing season and defaults to YA 2027', async ({ page }) => {
  await page.goto('/tax')
  const group = page.getByRole('group', { name: 'Tax year' })
  await expect(group.getByRole('button')).toHaveCount(2)
  await expect(group.getByRole('button', { name: /YA 2027/ })).toHaveAttribute('aria-pressed', 'true')
  await expect(group.getByRole('button', { name: /YA 2028/ })).toHaveAttribute('aria-pressed', 'false')
})

test('switching to YA 2028 changes take-home at age 58 (19% employee CPF vs 18%)', async ({ page }) => {
  await page.goto('/tax')
  await page.getByLabel('Age', { exact: true }).fill('58')
  await page.getByLabel('Monthly salary', { exact: true }).fill('6000')
  await page.getByRole('button', { name: 'Work out my tax' }).click()
  await openDetails(page)
  const takeHome = page.getByText(/take-home/i).first()
  await expect(takeHome).toBeVisible()
  const cpfLine = page.getByText('− Your own CPF contribution')
  await expect(cpfLine).toBeVisible()
  // YA 2027 = 2026 income: 18% of S$6,000 x 12 = S$12,960.
  await expect(page.locator('body')).toContainText('12,960')
  await page.getByRole('group', { name: 'Tax year' }).getByRole('button', { name: /YA 2028/ }).click()
  // YA 2028 = 2027 income: 19% of S$6,000 x 12 = S$13,680.
  await expect(page.locator('body')).toContainText('13,680')
  await expect(page.locator('body')).not.toContainText('12,960')
})

test('the home tile reads "Income tax · YA 2027" after using TaxWise', async ({ page }) => {
  await page.goto('/tax')
  await page.getByLabel('Age', { exact: true }).fill('58')
  await page.getByLabel('Monthly salary', { exact: true }).fill('6000')
  await page.getByRole('button', { name: 'Work out my tax' }).click()
  await openDetails(page)
  await expect(page.getByText('− Your own CPF contribution')).toBeVisible()
  await page.goto('/')
  await expect(page.locator('.dash-tiles').getByRole('link', { name: /Income tax · YA 2027/ })).toBeVisible()
})

test('a share link carries the chosen year, and a year that is not offered falls back to the default', async ({ page }) => {
  await page.goto('/tax?shared=1&a=58&s=6000&y=2027')
  await expect(page.getByRole('group', { name: 'Tax year' }).getByRole('button', { name: /YA 2028/ })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/tax?shared=1&a=58&s=6000&y=2025')
  await expect(page.getByRole('group', { name: 'Tax year' }).getByRole('button', { name: /YA 2027/ })).toHaveAttribute('aria-pressed', 'true')
})

test('with one supported year (Dec 2026) the plain label stays', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-01T10:00:00+08:00')
  await page.goto('/tax')
  await expect(page.getByTestId('tax-year')).toHaveText('Income earned in 2026 · YA 2027')
  await expect(page.getByRole('group', { name: 'Tax year' })).toHaveCount(0)
})
