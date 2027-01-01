import { test, expect } from '@playwright/test'

// Trying something in a tool must not change what you own, and a figure given
// once must reach every tool that uses it.

const KEY = 'ndtm_my_numbers_v1'

async function setUp(page) {
  await page.goto('/')
  await page.evaluate((key) => {
    const now = Date.now()
    localStorage.setItem(key, JSON.stringify({
      schemaVersion: 1, activeProfileId: 'p1',
      profiles: [{ id: 'p1', name: 'Me', createdAt: now, updatedAt: now, data: {
        version: 8,
        tax: { monthlyTakeHome: 5400, annualTax: 2384, marginalRate: 0.07, age: 34, source: 'onboarding', savedAt: now, inputs: { age: '34', residency: 'citizen', monthlySalary: '7000' } },
        house: { propertyType: 'hdb', propertyValue: 600000, outstandingBalance: 320000, monthlyInstalment: 1500, cpfServicing: 1200, source: 'onboarding', savedAt: now },
        retire: { salary: 7000, oaBalance: 60000, saBalance: 40000, maBalance: 30000, investmentBalance: 80000, monthlyContribution: 500, source: 'onboarding', savedAt: now,
          inputs: { currentAge: '34', residency: 'citizen', salary: '7000', startingOA: '60000', startingSA: '40000', startingMA: '30000', investmentStart: '80000', investmentMonthly: '500' } },
        flow: { livingExpenses: 2500, liquidSavings: 50000, source: 'onboarding', savedAt: now },
      } }],
    }))
  }, KEY)
}
const slot = (page, name) => page.evaluate(([key, n]) => JSON.parse(localStorage.getItem(key)).profiles[0].data[n], [KEY, name])

async function trySale(page) {
  await page.goto('/house')
  await page.getByLabel('Purchase price', { exact: true }).fill('450000')
  await page.getByLabel('Purchase date', { exact: true }).fill('2019-06-01')
  await page.getByLabel('Sale price', { exact: true }).fill('700000')
  await page.getByLabel('Sale date', { exact: true }).fill('2027-03-01')
  await page.getByRole('button', { name: 'Calculate my true profit/loss' }).click()
}

test('a trial sale leaves your saved home alone until you update it', async ({ page }) => {
  await setUp(page)
  await trySale(page)
  const card = page.getByTestId('own-home')
  await expect(card).toContainText('S$320,000 owed')
  await expect.poll(async () => (await slot(page, 'house')).salePrice).toBe(700000)
  expect(await slot(page, 'house')).toMatchObject({ propertyValue: 600000, outstandingBalance: 320000, monthlyInstalment: 1500 })

  await card.getByRole('button', { name: 'Update my home' }).click()
  await expect(card).toHaveCount(0)
  expect(await slot(page, 'house')).toMatchObject({ propertyValue: 700000, outstandingBalance: 0 })
})

test('RetireWell counts a sale as a what-if, leaves your balances alone, and takes it out again', async ({ page }) => {
  await setUp(page)
  await page.goto('/retire')
  await page.getByRole('button', { name: 'Check my retirement readiness' }).click()
  const answer = page.getByRole('region', { name: 'Your answer' })
  await expect(answer).toContainText('S$')
  const before = await answer.innerText()

  await trySale(page)
  await expect.poll(async () => (await slot(page, 'house')).cashProceeds).toBeGreaterThan(0)
  await page.goto('/retire')
  await page.getByRole('button', { name: 'Use these numbers' }).click()
  await expect.poll(() => answer.innerText()).not.toBe(before)
  await page.reload()
  await expect(page.getByText(/As if you had sold/)).toBeVisible()
  expect(await slot(page, 'retire')).toMatchObject({ investmentBalance: 80000, oaBalance: 60000, inputs: { investmentStart: '80000', startingOA: '60000' } })
  await page.getByRole('button', { name: 'Take the sale out' }).click()
  await expect.poll(() => answer.innerText()).toBe(before)
})

test('RetireWell already counts the CPF that pays your home loan', async ({ page }) => {
  await setUp(page)
  await page.goto('/retire')
  await expect.poll(async () => (await slot(page, 'retire')).inputs).toMatchObject({ hasHousingDraw: true, housingOaMonthly: '1200', housingOaUntilAge: '59' })
})

test('a salary changed in TaxWise is your salary in every tool', async ({ page }) => {
  await setUp(page)
  await page.goto('/tax')
  await page.getByLabel(/monthly salary/i).first().fill('9000')
  await page.getByRole('button', { name: 'Work out my tax' }).click()
  await expect.poll(async () => (await slot(page, 'retire')).salary).toBe(9000)
  expect((await slot(page, 'retire')).oaBalance).toBe(60000)
  await page.goto('/retire')
  await expect(page.getByLabel('Monthly salary', { exact: true })).toHaveValue(/9,?000/)
})

test('TaxWise does not put an older salary back', async ({ page }) => {
  await setUp(page)
  await page.goto('/retire')
  await page.getByLabel('Monthly salary', { exact: true }).fill('9000')
  await page.getByRole('button', { name: 'Check my retirement readiness' }).click()
  await expect.poll(async () => (await slot(page, 'retire')).salary).toBe(9000)
  await page.goto('/tax')
  await page.getByLabel('Age', { exact: true }).fill('35')
  await page.getByRole('button', { name: 'Work out my tax' }).click()
  await expect.poll(async () => (await slot(page, 'tax')).age).toBe(35)
  expect((await slot(page, 'retire')).salary).toBe(9000)
})

test('a retirement spend filled in from today follows your spending; MyLedger does not read it as a plan', async ({ page }) => {
  await setUp(page)
  await page.goto('/retire')
  await expect(page.getByLabel('Desired monthly withdrawal', { exact: true })).toHaveValue(/2,?500/)
  await expect.poll(async () => (await slot(page, 'retire')).inputs?.desiredMonthlyWithdrawal).toBe('')
})

test('deleting a profile asks first', async ({ page }) => {
  await setUp(page)
  await page.reload()
  await page.getByTitle('Switch profile').click()
  await page.getByRole('button', { name: '+ New profile' }).click()
  await page.getByPlaceholder('Profile 2').fill('Joint')
  await page.getByPlaceholder('Profile 2').press('Enter')
  const trigger = page.getByTitle('Switch profile')
  await expect(trigger).toContainText('Joint')
  // Creating a profile remounts the page, which can close a menu opened too soon.
  await expect(async () => {
    if (await trigger.getAttribute('aria-expanded') !== 'true') await trigger.click()
    await expect(page.getByRole('button', { name: 'Delete Me' })).toBeVisible({ timeout: 500 })
  }).toPass()
  page.once('dialog', (d) => d.dismiss())
  await page.getByRole('button', { name: 'Delete Me' }).click()
  await expect(page.getByRole('button', { name: 'Delete Me' })).toBeVisible()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Delete Me' }).click()
  await expect(page.getByRole('button', { name: 'Delete Me' })).toHaveCount(0)
})
