import { test, expect } from '@playwright/test'
import { openMore } from './results-screens.js'

test('/house: instalments paid from CPF lower the cash, not the profit', async ({ page }) => {
  await page.goto('/house')
  await page.getByRole('button', { name: 'HDB', exact: true }).click()
  const inputs = {
    'Purchase price': '500000', 'Purchase date': '2016-01-01', 'CPF used at purchase': '60000', 'Loan taken': '400000',
    'Mortgage rate (p.a.)': '2.6', 'Loan tenure': '25', 'Sale price': '700000', 'Sale date': '2026-01-01',
  }
  await openMore(page)
  for (const [label, value] of Object.entries(inputs)) await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByRole('button', { name: 'Calculate my true profit/loss' }).click()
  const cash = page.getByText('Cash proceeds', { exact: true }).locator('..')
  await expect(cash).toContainText('S$345,973') // 1% agent commission included
  await expect(page.getByTestId('ask-cpf-servicing')).toBeVisible()

  await page.getByLabel('Instalments paid from CPF, per month', { exact: true }).fill('1500')
  await expect(cash).toContainText('S$142,005')
  await expect(page.getByTestId('ask-cpf-servicing')).toHaveCount(0)
  await expect(page.getByTestId('negative-cash')).toHaveCount(0)

  await page.getByLabel('Sale price', { exact: true }).fill('520000')
  await expect(page.getByTestId('negative-cash')).toContainText('market value')
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('ndtm_my_numbers_v1')).profiles[0].data.house)
  expect(saved.cashProceeds).toBe(0)
  expect(saved.cpfServicing).toBe(1500)
})
