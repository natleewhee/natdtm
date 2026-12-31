import { test, expect } from '@playwright/test'

// The overall experience: a press on Calculate lands on the answer, a missing
// field is named, nobody types their age or salary twice, and a save is confirmed.

const KEY = 'ndtm_my_numbers_v1'
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true }
const seed = (page, data) => page.addInitScript(([k, d]) => {
  if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, activeProfileId: 'p', profiles: [{ id: 'p', name: 'Me', createdAt: 1, updatedAt: 1, data: { version: 8, ...d } }] }))
}, [KEY, data])
const old = Date.parse('2026-01-01')

test.describe('on a phone', () => {
  test.use(phone)

  test('Calculate names what is missing, takes you there, then takes you to the answer', async ({ page }) => {
    await page.goto('/tax')
    await expect(page.getByLabel('Age', { exact: true })).toBeInViewport() // the tool, not a banner
    await page.getByRole('button', { name: 'Add your age and your salary' }).click()
    await expect(page.getByLabel('Age', { exact: true })).toBeFocused()
    await page.keyboard.type('35')
    await page.getByRole('button', { name: 'Add your salary' }).click()
    await expect(page.getByLabel('Monthly salary', { exact: true })).toBeFocused()
    await page.keyboard.type('8500')
    await page.getByRole('button', { name: 'Work out my tax' }).click()
    await expect(page.getByRole('heading', { name: /Set aside about S\$\d+ a month for tax/ })).toBeInViewport()
  })
})

test('the answer is still there on return, without moving the page or counting as a new check', async ({ page }) => {
  await seed(page, {
    tax: { source: 'auto', savedAt: old, age: 35, annualTax: 3557, marginalRate: 0.115, monthlyTakeHome: 6604, inputs: { age: '35', monthlySalary: '8500', residency: 'citizen', calculated: true } },
  })
  await page.goto('/tax')
  await expect(page.getByRole('heading', { name: /Set aside about/ })).toBeAttached()
  await page.waitForTimeout(500)
  const at = () => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).profiles[0].data.tax.savedAt, KEY)
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
  expect(await at()).toBe(old)
  await page.getByRole('button', { name: 'Work out my tax' }).click()
  await expect.poll(at).toBeGreaterThan(old)
})

test('setup answers fill every tool, and a raise follows through', async ({ page }) => {
  await seed(page, {
    tax: { source: 'manual', savedAt: old, age: 34 },
    retire: { source: 'manual', savedAt: old, salary: 8000 },
    house: { source: 'manual', savedAt: old, propertyType: 'hdb', propertyValue: 650000, outstandingBalance: 300000, monthlyInstalment: 1400 },
    flow: { source: 'manual', savedAt: old, livingExpenses: 2500 },
  })
  await page.goto('/retire')
  await expect(page.getByText('Filled in from your numbers. Change anything.')).toBeVisible()
  await expect(page.getByLabel('Current age', { exact: true })).toHaveValue('34')
  await expect(page.getByLabel('Monthly salary', { exact: true })).toHaveValue('8,000')
  await expect(page.getByLabel('Desired monthly withdrawal', { exact: true })).toHaveValue('2,500')
  await page.goto('/drive')
  await expect(page.locator('#salary-input')).toHaveValue('8,000')
  await page.goto('/house')
  await expect(page.getByRole('button', { name: 'HDB', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await page.goto('/insure/check')
  await expect(page.locator('#ic-age')).toHaveValue('34')
  await expect(page.getByText(/≈ S\$8,000 \/ month/)).toBeVisible()
  await page.evaluate((k) => {
    const s = JSON.parse(localStorage.getItem(k))
    s.profiles[0].data.retire.salary = 9000
    localStorage.setItem(k, JSON.stringify(s))
  }, KEY)
  await page.reload()
  await expect(page.getByText(/≈ S\$9,000 \/ month/)).toBeVisible()
})

test('typing over a filled money field replaces it', async ({ page }) => {
  await page.goto('/tax')
  await page.getByLabel('Monthly salary', { exact: true }).fill('7000')
  await page.getByLabel('Age', { exact: true }).fill('35')
  const salary = page.getByLabel('Monthly salary', { exact: true })
  await expect(salary).toHaveValue('7,000')
  await salary.selectText()
  await page.keyboard.type('1.2m', { delay: 20 })
  await expect(salary).toHaveValue('1.2m')
  await salary.blur()
  await expect(salary).toHaveValue('1,200,000')
})

test('home confirms an update once, and an empty setup saves nothing', async ({ page }) => {
  await page.goto('/start')
  await page.getByRole('button', { name: 'Save and see my picture' }).click()
  await expect(page.getByText(/Nothing to save yet/)).toBeVisible()
  await page.getByRole('checkbox', { name: /Savings, investments and spending/ }).check()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByLabel('Cash in the bank').fill('10000')
  await page.getByLabel('Cash in the bank').press('Enter') // Enter works like the button
  await expect(page.getByText('Saved. Here is your money on one screen.')).toBeVisible()

  await page.getByRole('link', { name: 'Update my numbers' }).click()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByLabel('Cash in the bank').fill('15000')
  await page.getByRole('button', { name: 'Save and see my picture' }).click()
  await expect(page.getByText('Saved. Your net worth is up S$5,000.')).toBeVisible()
  await page.reload()
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  await expect(page.getByText(/^Saved\./)).toHaveCount(0)
})
