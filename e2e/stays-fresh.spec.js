import { test, expect } from '@playwright/test'

// Figures handed from one tool to another keep up when they change, and
// what someone typed is never changed for them.

const seed = (page, data) => page.evaluate((d) => localStorage.setItem('ndtm_my_numbers_v1', JSON.stringify({
  schemaVersion: 1, activeProfileId: 'p1', profiles: [{ id: 'p1', name: 'Me', createdAt: 1, updatedAt: 2, data: { version: 8, ...d } }],
})), data)
const stored = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ndtm_my_numbers_v1')).profiles[0].data)
const now = Date.parse('2027-01-15T10:00:00+08:00')
const house = { source: 'manual', savedAt: now, propertyValue: 900000, outstandingBalance: 400000, monthlyInstalment: 2000, rate: 2.6, cpfServicing: 900 }
const drive = { source: 'manual', savedAt: now, monthlyInstalment: 1500, carValue: 150000, loanOutstanding: 60000 }

const change = (page, patch) => page.evaluate((p) => {
  const s = JSON.parse(localStorage.getItem('ndtm_my_numbers_v1'))
  for (const [k, v] of Object.entries(p)) s.profiles[0].data[k] = v && { ...s.profiles[0].data[k], ...v }
  localStorage.setItem('ndtm_my_numbers_v1', JSON.stringify(s))
}, patch)

test('MyLedger follows HouseMuch, DriveReady and TaxWise, and offers what you typed over', async ({ page }) => {
  await page.goto('/me')
  await seed(page, { house, drive })
  await page.goto('/ledger')
  await page.getByRole('button', { name: /Show how much you can actually invest/ }).click()
  await expect(page.locator('#flow-house-instalment')).toHaveValue('2,000')
  await expect(page.locator('#flow-car-instalment')).toHaveValue('1,500')
  await page.locator('#flow-house-instalment').fill('1800')
  await expect.poll(async () => (await stored(page)).flow?.inputs?.monthlyInstalment).toBe('1800')

  await page.goto('/me')
  await change(page, { house: { outstandingBalance: 390000, monthlyInstalment: 2100 }, drive: null })
  await page.goto('/ledger')
  await expect(page.locator('#flow-house-balance')).toHaveValue('390,000')
  await expect(page.locator('#flow-house-instalment')).toHaveValue('1,800')
  await expect(page.locator('#flow-car-instalment')).toHaveCount(0) // sold
  await expect(page.getByText('HouseMuch has S$2,100 a month.')).toBeVisible()
  await page.getByRole('button', { name: 'Use this' }).click()
  await expect(page.locator('#flow-house-instalment')).toHaveValue('2,100')
  await expect(page.getByText('HouseMuch has S$2,100 a month.')).toHaveCount(0)
})

test('DriveReady counts your home loan, follows it, and leaves a figure you typed', async ({ page }) => {
  await page.goto('/me')
  await seed(page, { house })
  await page.goto('/drive')
  await page.waitForLoadState('networkidle')
  await expect(page.getByText(/Already counting your other loan payments/)).toBeVisible()
  await page.getByRole('button', { name: /Other loans or a joint loan/ }).click()
  await expect(page.locator('#debt-input')).toHaveValue('2,000')
  await expect(page.getByText(/Filled with your home loan instalment/)).toBeVisible()

  await page.goto('/me')
  await change(page, { house: { monthlyInstalment: 2100 } })
  await page.goto('/drive')
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: /Other loans or a joint loan/ }).click()
  await expect(page.locator('#debt-input')).toHaveValue('2,100')
  await page.locator('#debt-input').fill('2500')
  await expect.poll(async () => (await stored(page)).drive?.inputs?.existingDebtRaw).toBe('2500')
  await page.reload()
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: /Other loans or a joint loan/ }).click()
  await expect(page.locator('#debt-input')).toHaveValue('2,500')
})

test('your age moves on a year after you gave it', async ({ page }) => {
  await page.clock.setFixedTime(now)
  await page.goto('/me')
  await seed(page, { retire: { inputs: { currentAge: '34', retirementAge: '65' } } })
  await page.goto('/retire')
  await expect(page.getByLabel('Current age', { exact: true })).toHaveValue('34')
  await expect.poll(async () => (await stored(page)).ageAt?.['retire.inputs.currentAge']?.age).toBe('34')
  await page.clock.setFixedTime(now + 400 * 86_400_000)
  await page.reload()
  await expect(page.getByLabel('Current age', { exact: true })).toHaveValue('35')
})
