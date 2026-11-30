import { test, expect } from '@playwright/test'

test('TaxWise no longer offers Course Fees Relief and names its toggle groups', async ({ page }) => {
  await page.goto('/tax?shared=1&a=34&s=10000&cf=5000')
  await expect(page.getByText(/Income earned in \d{4} · YA \d{4}/)).toBeVisible()
  await expect(page.getByRole('group', { name: 'Residency' })).toBeVisible()
  await page.getByRole('button', { name: /Other reliefs/ }).click()
  await expect(page.getByRole('group', { name: 'NSman status' })).toBeVisible()
  await expect(page.getByLabel(/Course fees/i)).toHaveCount(0)
  await expect(page.getByText('Course fees')).toHaveCount(0)
})

test('choosing Foreigner removes the CPF deduction from take-home', async ({ page }) => {
  await page.goto('/tax?shared=1&a=35&s=10000')
  await expect(page.getByText('− Your own CPF contribution')).toBeVisible()
  await page.getByRole('group', { name: 'Residency' }).getByRole('button', { name: 'Foreigner' }).click()
  await expect(page.getByText('− Your own CPF contribution')).toHaveCount(0)
})
