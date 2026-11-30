import { test, expect } from '@playwright/test'

// The year-end relief deadline insight on the home dashboard. The clock is
// pinned so the result never depends on the real date.

async function fillStep(page, fields) {
  for (const [label, value] of Object.entries(fields)) {
    await page.getByLabel(label, { exact: true }).fill(value)
  }
}

async function onboard(page) {
  await page.goto('/start')
  await fillStep(page, { Age: '34' })
  await page.getByRole('button', { name: 'Next' }).click()
  await fillStep(page, { 'Monthly gross salary': '8000' })
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Skip' }).click() // CPF
  await page.getByRole('button', { name: 'Skip' }).click() // home
  await page.getByRole('button', { name: 'Skip' }).click() // car
  await page.getByRole('button', { name: 'Save and see my picture' }).click()
  await expect(page).toHaveURL(/\/$/)
}

test('in December the home page shows the year-end relief deadline', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-01T10:00:00+08:00')
  await onboard(page)
  await expect(page.getByText(/S\$23,300 of tax relief room closes on 31 Dec/).first()).toBeVisible()
  await expect(page.getByText(/SRS contributions and CPF cash top-ups made by 31 Dec 2026 count for YA 2027\. S\$23,300 of room is left; using all of it would cut about S\$\d[\d,]* of tax\. 31 days left\./)).toBeVisible()
})

test('outside 1 Oct to 31 Dec the insight is not shown', async ({ page }) => {
  await page.clock.setFixedTime('2026-09-30T10:00:00+08:00')
  await onboard(page)
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  await expect(page.getByText(/tax relief room closes on 31 Dec/)).toHaveCount(0)
})
