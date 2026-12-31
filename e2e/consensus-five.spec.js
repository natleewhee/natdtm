import { test, expect } from '@playwright/test'
import { readFileSync } from 'node:fs'
import { openMore } from './results-screens.js'

// The flows behind "your money" staying true: pricing a car, re-running
// setup, cash and CPF-paid mortgages, and retiring before CPF unlocks.

const fx = JSON.parse(readFileSync(new URL('./fixtures/expectations.json', import.meta.url), 'utf8'))
const KEY = 'ndtm_my_numbers_v1'

const seed = (page, data) => page.addInitScript(([k, d]) => {
  if (localStorage.getItem(k)) return
  localStorage.setItem('ndtm_notice_etf_retired_v1', '1')
  localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, activeProfileId: 'p', profiles: [{ id: 'p', name: 'Me', createdAt: 1, updatedAt: 1, data: { version: 8, ...d } }] }))
}, [KEY, data])
const stored = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)).profiles[0].data, KEY)
const now = Date.now()
const RETIRE = { source: 'manual', savedAt: now, salary: 12000, oaBalance: 60000, saBalance: 50000, maBalance: 20000, investmentBalance: 40000, monthlyContribution: 0 }
const heroWorth = (page) => page.locator('.dash-hero-worth')

async function priceCar(page) {
  const d = fx.drive
  await page.route('**/drive/api/coe', (r) => r.fulfill({ json: { status: 'live', catA: { premium: d.coe.catA }, catB: { premium: d.coe.catB }, month: '2026-11', biddingNo: 2 } }))
  await page.route('**/drive/api/car-catalog', (r) => r.fulfill({ json: { cars: [d.car], updatedAt: '2026-11-30' } }))
  await page.goto(`/drive?carA=${d.car.id}&tenure=${d.tenure}`)
  for (const [label, value] of Object.entries(d.inputs)) await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByRole('button', { name: /Check if I can afford|See my answer/ }).click()
  await expect(page.getByTestId('own-car')).toBeVisible()
}

test('pricing a car leaves the dashboard alone until you say it is yours, and can be undone', async ({ page }) => {
  await seed(page, { retire: RETIRE })
  await priceCar(page)
  await page.goto('/')
  await expect(heroWorth(page)).toContainText('S$170,000')
  await expect(page.getByRole('link', { name: /Debt servicing/ })).toHaveCount(0)

  await priceCar(page)
  await page.getByRole('button', { name: 'Add to my numbers' }).click()
  await expect(page.getByText('This car is in your numbers')).toBeVisible()
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Debt servicing/ })).toBeVisible()
  await expect(heroWorth(page)).not.toContainText('S$170,000')

  await priceCar(page)
  await page.getByRole('button', { name: 'Remove from my numbers' }).click()
  await expect(page.getByText('Is this your car?')).toBeVisible()
  await page.goto('/')
  await expect(heroWorth(page)).toContainText('S$170,000')
})

test('a car saved by the old automatic hand-off is asked about once', async ({ page }) => {
  const drive = { source: 'auto', savedAt: now, carLabel: 'BMW X1', carValue: 200000, loanOutstanding: 120000, monthlyInstalment: 1700, tenureRemaining: 7, salary: 12000 }
  await seed(page, { retire: RETIRE, drive })
  await page.goto('/')
  const ask = page.getByRole('complementary', { name: 'Check your car' })
  await expect(ask).toContainText('Is the BMW X1 yours?')
  await expect(heroWorth(page)).toContainText('S$250,000')
  await ask.getByRole('button', { name: 'Remove it' }).click()
  await expect(ask).toHaveCount(0)
  await expect(heroWorth(page)).toContainText('S$170,000')
})

test('Update my numbers: a raise reaches TaxWise, a sold car goes, cash counts', async ({ page }) => {
  await page.goto('/start')
  const next = () => page.getByRole('button', { name: 'Next' }).click()
  const fill = (label, v) => page.getByLabel(label, { exact: true }).fill(v)
  const tick = (name) => page.getByRole('checkbox', { name })
  await fill('Age', '34'); await fill('Monthly gross salary', '7000')
  await tick(/A car I own/).check(); await tick(/Savings, investments/).check(); await next()
  await fill('What it is worth today', '80000'); await fill('Car loan outstanding', '30000'); await fill('Monthly car instalment', '900'); await next()
  await fill('Invested today (stocks, ETFs, funds)', '40000')
  await page.getByRole('button', { name: 'Save and see my picture' }).click()
  await expect(heroWorth(page)).toContainText('S$90,000')

  await page.getByRole('link', { name: 'Update my numbers' }).click()
  await fill('Monthly gross salary', '9000')
  await tick(/A car I own/).uncheck()
  await expect(page.getByText('Saving will remove the car and car loan from your numbers.')).toBeVisible()
  await next()
  await fill('Cash in the bank', '25k')
  await page.getByRole('button', { name: 'Save and see my picture' }).click()
  await expect(heroWorth(page)).toContainText('S$65,000')
  await expect(heroWorth(page)).toContainText('cash')
  await expect(page.getByRole('link', { name: /Debt servicing/ })).toHaveCount(0)

  await page.goto('/tax')
  await expect(page.getByLabel('Monthly salary', { exact: true })).toHaveValue('9,000')
  // MyLedger's position and its Capacity form both start from the same cash.
  await page.goto('/ledger')
  await expect(page.getByLabel('Cash / savings')).toHaveValue(/25,?000/)
})

test('a mortgage paid from CPF does not eat into free-to-invest', async ({ page }) => {
  const house = (cpfServicing) => ({ source: 'manual', savedAt: now, propertyType: 'hdb', propertyValue: 650000, outstandingBalance: 300000, monthlyInstalment: 1400, cpfServicing })
  await seed(page, { retire: { ...RETIRE, salary: 8000 }, house: house(1400), flow: { source: 'manual', savedAt: now, livingExpenses: 2500 } })
  await page.goto('/')
  await expect(page.getByRole('link', { name: /Free to invest/ })).toContainText('S$3,900/mo')
  await expect(page.getByRole('link', { name: /Debt servicing/ })).toContainText('17.5%')
})

test('retiring at 45 on mostly CPF is not "On track", and says when spendable money runs out', async ({ page }) => {
  await page.goto('/retire')
  const inputs = {
    'Current age': '35', 'Envisioned retirement age': '45', 'Plan until age': '95', 'Monthly salary': '8000',
    'Current CPF Ordinary Account': '200000', 'Current CPF Special Account': '150000', 'Current CPF MediSave Account': '50000',
    'Current portfolio value': '20000', 'Monthly contribution': '600', 'Assumed annual return': '4', 'Desired monthly withdrawal': '1500',
  }
  await openMore(page)
  for (const [label, value] of Object.entries(inputs)) await page.getByLabel(label, { exact: true }).fill(value)
  await page.getByRole('button', { name: 'Check my retirement readiness' }).click()
  await expect(page.getByText('CPF locked', { exact: true })).toBeVisible()
  await expect(page.getByTestId('cpf-locked')).toContainText('runs out at age 51')
  await page.getByLabel('Envisioned retirement age', { exact: true }).fill('65')
  await expect(page.getByText('On track', { exact: true })).toBeVisible()
  await expect(page.getByTestId('cpf-locked')).toHaveCount(0)
  // Foreigners earn no CPF contributions.
  await page.getByRole('button', { name: 'Foreigner' }).click()
  await expect(page.getByText(/your monthly CPF contribution is/)).toHaveCount(0)
  expect((await stored(page)).retire.inputs.residency).toBe('foreigner')
})
