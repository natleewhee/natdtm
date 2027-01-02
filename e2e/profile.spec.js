import { test, expect } from '@playwright/test'

// Switching / creating / deleting a profile must not reload the page —
// profile.js broadcasts a change event and the tools re-read via
// ProfileScope + the useActiveProfile hook.

test('creating and switching a profile does not reload the page', async ({ page }) => {
  await page.goto('/tax')
  await expect(page.getByTitle('Switch profile')).toBeVisible()

  // A value on window survives an in-place update but not a reload.
  await page.evaluate(() => { window.__noReloadSentinel = 'here' })

  // Open the switcher and create a second profile.
  await page.getByTitle('Switch profile').click()
  await page.getByRole('button', { name: '+ New profile' }).click()
  await page.getByPlaceholder(/^Profile \d$/).fill('Test B')
  await page.getByRole('button', { name: 'Add', exact: true }).click()

  // The trigger now shows the new active profile, and the page never reloaded.
  await expect(page.getByTitle('Switch profile')).toContainText('Test B')
  expect(await page.evaluate(() => window.__noReloadSentinel)).toBe('here')
  expect(page.url()).toContain('/tax')

  // Switch back to the original profile — still no reload.
  await page.getByTitle('Switch profile').click()
  await page.getByRole('menuitemradio', { name: /my numbers/i }).click()
  await expect(page.getByTitle('Switch profile')).toContainText(/my numbers/i)
  expect(await page.evaluate(() => window.__noReloadSentinel)).toBe('here')
})

test('clearing from the profile menu empties the open tool, address bar included', async ({ page }) => {
  await page.goto('/drive?salary=7000')
  const store = () => page.evaluate(() => JSON.parse(localStorage.getItem('ndtm_my_numbers_v1')))
  await expect.poll(async () => (await store()).profiles[0].data.drive?.inputs?.salaryRaw).toBe('7000')

  // Saying no changes nothing.
  page.once('dialog', (d) => d.dismiss())
  await page.getByTitle('Switch profile').click()
  await page.getByRole('button', { name: 'Clear my numbers' }).click()
  expect((await store()).profiles[0].data.drive.inputs.salaryRaw).toBe('7000')

  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Clear my numbers' }).click()
  await expect.poll(async () => (await store()).profiles[0].data.drive?.inputs?.salaryRaw || '').toBe('')
  await expect(page).not.toHaveURL(/salary=/)

  await page.reload()
  await expect(page.getByTitle('Switch profile')).toContainText(/my numbers/i)
  expect(JSON.stringify(await store())).not.toContain('7000')
})

test('clearing from /me confirms it and brings the home page back to its first-visit state', async ({ page }) => {
  await page.goto('/me')
  await page.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('ndtm_my_numbers_v1'))
    s.profiles[0].data.flow = { source: 'manual', savedAt: Date.now(), liquidSavings: 43210, livingExpenses: 2000 }
    localStorage.setItem('ndtm_my_numbers_v1', JSON.stringify(s))
  })
  await page.reload()
  page.once('dialog', (d) => d.accept())
  await page.getByRole('button', { name: 'Clear my numbers' }).click()
  await expect(page.getByRole('status')).toContainText('Cleared.')
  expect(await page.evaluate(() => localStorage.getItem('ndtm_my_numbers_v1'))).not.toContain('43210')

  await page.goto('/')
  await expect(page.getByRole('link', { name: 'Set up my numbers' })).toBeVisible()
})

test('an InsureCheck result stays with the profile it was worked out for', async ({ page }) => {
  await page.goto('/me')
  await page.evaluate(() => sessionStorage.setItem('iga_inputs', JSON.stringify({
    age: 35, annualIncome: 90000, outstandingDebt: 0, dependents: 1, monthlyPremium: 450, deathCoverage: 500000,
    tpdCoverage: 500000, ciCoverage: 100000, hospitalPlan: 'private', disabilityIncome: 0, gender: 'female', smoker: false,
  })))
  await page.goto('/insure/loading')
  await expect(page).toHaveURL(/\/insure\/results$/)
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('ndtm_my_numbers_v1')).profiles.map((p) => p.data.insure?.monthlyPremium ?? null))
  await expect.poll(saved).toEqual([450])

  await page.getByTitle('Switch profile').click()
  await page.getByRole('button', { name: '+ New profile' }).click()
  await page.getByPlaceholder(/^Profile \d$/).fill('Mum')
  await page.getByRole('button', { name: 'Add', exact: true }).click()
  await expect(page).toHaveURL(/\/insure\/check/)
  expect(await saved()).toEqual([450, null])
})
