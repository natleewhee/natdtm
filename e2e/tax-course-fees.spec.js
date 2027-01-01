import { test, expect } from '@playwright/test'
import { openDetails, openMore } from './results-screens.js'

test('TaxWise no longer offers Course Fees Relief and names its toggle groups', async ({ page }) => {
  await page.goto('/tax?shared=1&a=34&s=10000&cf=5000')
  // From Jan to Nov TaxWise offers two income years (two buttons); in Dec, one label.
  await expect(page.getByText(/Income earned in \d{4} · YA \d{4}/).first()).toBeVisible()
  await expect(page.getByRole('group', { name: 'Residency' })).toBeVisible()
  await page.getByRole('button', { name: /Other reliefs/ }).click()
  await expect(page.getByRole('group', { name: 'NSman status' })).toBeVisible()
  await expect(page.getByLabel(/Course fees/i)).toHaveCount(0)
  await expect(page.getByText('Course fees')).toHaveCount(0)
})

test('choosing Foreigner removes the CPF deduction from take-home', async ({ page }) => {
  await page.goto('/tax?shared=1&a=35&s=10000')
  await openDetails(page)
  await expect(page.getByText('− Your own CPF contribution')).toBeVisible()
  await page.getByRole('group', { name: 'Residency' }).getByRole('button', { name: 'Foreigner' }).click()
  await expect(page.getByText('− Your own CPF contribution')).toHaveCount(0)
})

test('Residency is exactly one named group containing the Foreigner button', async ({ page }) => {
  await page.goto('/tax?shared=1&a=35&s=10000')
  const group = page.getByRole('group', { name: 'Residency' })
  await expect(group).toHaveCount(1)
  await expect(group.getByRole('button', { name: 'Foreigner' })).toBeVisible()
})

test('Foreigner hides the CPF top-up fields and Citizen / PR restores their values', async ({ page }) => {
  await page.goto('/tax?shared=1&a=35&s=10000&rs=4000&rf=2000')
  await openMore(page)
  const self = page.locator('#tax-rstu-self')
  const family = page.locator('#tax-rstu-family')
  await expect(self).toBeVisible()
  await expect(self).toHaveValue(/4,?000/)
  const group = page.getByRole('group', { name: 'Residency' })
  await group.getByRole('button', { name: 'Foreigner' }).click()
  await expect(self).toHaveCount(0)
  await expect(family).toHaveCount(0)
  await expect(page.getByText("Foreigners have no CPF account, so CPF cash top-up relief doesn't apply.")).toBeVisible()
  await group.getByRole('button', { name: 'Citizen / PR' }).click()
  await expect(self).toHaveValue(/4,?000/)
  await expect(family).toHaveValue(/2,?000/)
})
