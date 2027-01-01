import { test, expect } from '@playwright/test'

// Someone with one question, or little patience, gets an answer from a few
// fields. Whatever is folded away still counts, and the form says so.

const KEY = 'ndtm_my_numbers_v1'
const seed = (page, data) => page.addInitScript(([k, d]) => {
  if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, activeProfileId: 'p', profiles: [{ id: 'p', name: 'Me', createdAt: 1, updatedAt: 1, data: { version: 8, ...d } }] }))
}, [KEY, data])
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).profiles[0].data, KEY)
const fields = (page) => page.locator('.tool-card input, .tool-card select')

test('setup is one page: age and salary are enough', async ({ page }) => {
  await page.goto('/start')
  await expect(page.locator('.start-wrap input[type=text]')).toHaveCount(2)
  await page.getByLabel('Age', { exact: true }).fill('30')
  await page.getByLabel('Monthly gross salary', { exact: true }).fill('5000')
  await page.getByRole('button', { name: 'Save and see my picture' }).click()
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  await expect(page.getByRole('link', { name: /Income tax this year/ })).toContainText('S$')
  // Nothing is known about balances yet, so net worth is asked for, not shown as S$0.
  await expect(page.getByRole('link', { name: /Add your balances/ })).toHaveAttribute('href', '/start')
  expect((await stored(page)).netWorthHistory ?? []).toEqual([])
})

test('setup can stop at any page, and an unticked page keeps what was saved', async ({ page }) => {
  await seed(page, { retire: { source: 'manual', savedAt: 1, salary: 8000, oaBalance: 60000, saBalance: 50000, maBalance: 20000 } })
  await page.goto('/start')
  const cpf = page.getByRole('checkbox', { name: /CPF balances/ })
  await expect(cpf).toBeChecked()
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByLabel('Ordinary Account (OA)').fill('1')
  await page.getByRole('button', { name: 'Back' }).click()
  await cpf.uncheck()
  await page.getByRole('checkbox', { name: /A home I own/ }).check()
  await page.getByLabel('Monthly gross salary', { exact: true }).fill('9000')
  await page.getByRole('button', { name: 'Save and finish' }).click()
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  const d = await stored(page)
  expect(d.retire.salary).toBe(9000)
  expect(d.retire.oaBalance).toBe(60000)
  expect(d.house ?? null).toBeNull() // ticked, but nothing was entered
})

test('each calculator opens with only its main fields', async ({ page }) => {
  for (const [route, most] of [['/tax', 3], ['/retire', 8], ['/house', 7], ['/house/afford', 5]]) {
    await page.goto(route)
    await expect(page.locator('[data-more]').first()).toHaveAttribute('aria-expanded', 'false')
    expect(await fields(page).count(), route).toBeLessThanOrEqual(most)
  }
})

test('RetireWell answers from the main fields, and says what it assumed', async ({ page }) => {
  await page.goto('/retire')
  await expect(page.getByText(/I'll assume .*no bonus.*3% investment returns.*2\.5% inflation/)).toBeVisible()
  await page.getByLabel('Current age', { exact: true }).fill('35')
  await page.getByLabel('Monthly salary', { exact: true }).fill('7000')
  await page.getByLabel('Desired monthly withdrawal', { exact: true }).fill('3000')
  await page.getByRole('button', { name: 'Check my retirement readiness' }).click()
  await expect(page.getByRole('region', { name: 'Your answer' })).toContainText('S$')
  // CPF LIFE is estimated from CPF Board's table, beside the verdict.
  await page.getByRole('button', { name: 'CPF LIFE from 65' }).click()
  await expect(page.getByTestId('cpf-life-note')).toContainText('Standard Plan')
})

test('a figure in a closed section still counts and is named', async ({ page }) => {
  await page.goto('/tax?shared=1&a=40&s=12000&srs=15300')
  const more = page.getByRole('button', { name: /Other income, SRS and CPF top-ups/ })
  await expect(page.getByText('Already counting your SRS contributions.')).toBeVisible()
  await more.click()
  await expect(page.locator('#tax-srs')).toHaveValue('15,300')
  await page.locator('#tax-srs').fill('')
  await more.click()
  await expect(page.getByText(/Already counting/)).toHaveCount(0)
})

test('InsureCheck gives a score after five steps, with three more on offer', async ({ page }) => {
  await seed(page, { house: { source: 'manual', savedAt: 1, propertyType: 'hdb', propertyValue: 650000, outstandingBalance: 300000, monthlyInstalment: 1400 } })
  await page.goto('/insure/check')
  const next = () => page.getByRole('button', { name: /^Next/ }).click()
  await page.getByLabel('How old are you?').fill('34')
  await page.getByLabel('What is your income?').fill('80k'); await next()
  await page.getByRole('button', { name: "Yes, I'm covered" }).click(); await next()
  await page.getByRole('button', { name: /No one depends/ }).click(); await next()
  await page.getByRole('button', { name: 'No', exact: true }).click(); await next()
  await page.getByRole('button', { name: 'No', exact: true }).click()
  await expect(page.getByText('Already counting your loans.')).toBeVisible()
  await page.getByRole('button', { name: /3 optional steps/ }).click()
  await expect(page.getByLabel('Do you have any outstanding loans?')).toHaveValue('300,000')
  await page.getByRole('button', { name: /back/i }).click()
  await page.getByRole('button', { name: /Get my score/ }).click()
  await expect(page).toHaveURL(/\/insure\/(loading|results)/)
})
