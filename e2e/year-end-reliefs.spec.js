import { test, expect } from '@playwright/test'

// The year-end relief deadline insight on the home dashboard. The clock is
// pinned so the result never depends on the real date.

async function fillStep(page, fields) {
  for (const [label, value] of Object.entries(fields)) {
    await page.getByLabel(label, { exact: true }).fill(value)
  }
}

async function onboard(page, { withHome = false } = {}) {
  await page.goto('/start')
  await fillStep(page, { Age: '34' })
  await page.getByRole('button', { name: 'Next' }).click()
  await fillStep(page, { 'Monthly gross salary': '8000' })
  await page.getByRole('button', { name: 'Next' }).click()
  await page.getByRole('button', { name: 'Skip' }).click() // CPF
  if (withHome) {
    await page.getByRole('button', { name: 'HDB' }).click()
    await fillStep(page, { 'What it would sell for today': '650000', 'Loan still outstanding': '300000', 'Monthly instalment (optional)': '1400' })
    await page.getByRole('button', { name: 'Next' }).click()
  } else {
    await page.getByRole('button', { name: 'Skip' }).click() // home
  }
  await page.getByRole('button', { name: 'Skip' }).click() // car
  await page.getByRole('button', { name: 'Save and see my picture' }).click()
  await expect(page).toHaveURL(/\/$/)
}

test('in December the home page shows the year-end relief deadline', async ({ page }) => {
  await page.clock.setFixedTime('2026-12-01T10:00:00+08:00')
  await onboard(page, { withHome: true })
  await expect(page.getByText(/S\$23,300 of tax relief room closes on 31 Dec/).first()).toBeVisible()
  await expect(page.getByText(/SRS contributions and CPF cash top-ups made by 31 Dec 2026 count for YA 2027\. S\$23,300 of room is left \(CPF top-ups also depend on room under your MediSave and SA\/RA limits\); using all of it would cut about S\$\d[\d,]* of tax\. 31 days left\. SRS banks may set an earlier cut-off than 31 Dec\./)).toBeVisible()
  // The year-end fact covers SRS, so the per-S$1,000 insight steps aside and TDSR headroom stays.
  await expect(page.getByText(/Each S\$1,000 of SRS lowers your tax/)).toHaveCount(0)
  await expect(page.getByText(/of TDSR room left/).first()).toBeVisible()
})

test('outside 1 Oct to 31 Dec the insight is not shown', async ({ page }) => {
  await page.clock.setFixedTime('2026-09-30T10:00:00+08:00')
  await onboard(page)
  await expect(page.getByRole('heading', { name: /^Your money/ })).toBeVisible()
  await expect(page.getByText(/tax relief room closes on 31 Dec/)).toHaveCount(0)
})
