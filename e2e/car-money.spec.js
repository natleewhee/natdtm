import { test, expect } from '@playwright/test'

// Money rules in DriveReady and Renew or Replace, and answers for the inputs
// people really type.

const history = ['2026-10', '2026-11', '2026-12'].flatMap((month, i) => [1, 2].map((biddingNo) => ({
  month, biddingNo, catA: { premium: 130000 - i * 10000 }, catB: { premium: 120000 - i * 10000 },
})))
  .concat([{ month: '2020-01', biddingNo: 1, catA: { premium: 40000 }, catB: { premium: 45000 } }])

test.beforeEach(async ({ page }) => {
  await page.clock.setFixedTime('2027-01-15T10:00:00+08:00')
  await page.route('**/drive/api/coe-history', (r) => r.fulfill({ json: { history } }))
})

const compare = (page) => page.getByRole('button', { name: 'Compare options' }).click()

test('renewing costs the average of the last three months of bids, and the rebate follows what the car paid', async ({ page }) => {
  await page.goto('/drive/renew-or-replace')
  await expect(page.getByText(/COE renewal price \(PQP, Cat A\)/)).toContainText('S$120,000')
  // 7 years old, 36 months left: S$40,000 x 36/120, not today's premium.
  await expect(page.getByText('COE rebate now').locator('..')).toContainText('S$12,000')
})

test('Renew or Replace understands 180k and never invents a price', async ({ page }) => {
  await page.goto('/drive/renew-or-replace')
  await page.waitForLoadState('networkidle')
  const price = page.getByLabel('Car price (incl. COE)')
  await price.fill('180k')
  await price.blur()
  await expect(price).toHaveValue('180,000')
  await price.fill('')
  await expect(page.getByRole('button', { name: 'Compare options' })).toHaveCount(0)
  await page.getByRole('button', { name: /the new car's price/ }).click()
  await expect(price).toBeFocused()
})

test('options that are close are named, and a dearer one is not called equal', async ({ page }) => {
  await page.goto('/drive/renew-or-replace')
  await page.getByLabel('Car price (incl. COE)').fill('400000')
  await compare(page)
  await expect(page.getByText('Our assessment')).toBeVisible()
  await expect(page.locator('#ror-results')).not.toContainText('All options')
})

test('DriveReady with no cash says how much is needed', async ({ page }) => {
  await page.goto('/drive?carA=mazdacx5')
  await page.waitForLoadState('networkidle') // typing before the page is live is lost
  await page.locator('#salary-input').fill('7000')
  await page.locator('#down-input').fill('0')
  await page.getByRole('button', { name: /Check if I can afford/ }).click()
  await expect(page.locator('.result-anchor').last()).toContainText(/You need at least|short/i)
  await expect(page.locator('.result-anchor').last()).not.toContainText('Your answer appears here')
})

test('a cheap used car that pays for itself still gets a verdict', async ({ page }) => {
  await page.goto('/drive/renew-or-replace')
  await page.getByRole('button', { name: /Buy used car/ }).click()
  await page.getByLabel('Asking price').fill('80')
  await compare(page)
  await expect(page.locator('#ror-results')).toContainText('Buying used is meaningfully cheaper')
})

test('/drive: the COE category comes from the car, the loan limit from its OMV', async ({ page }) => {
  await page.goto('/drive')
  await page.waitForLoadState('networkidle')
  const search = page.getByPlaceholder(/Tesla, BYD/).first()
  await search.fill('Tesla Model 3')
  await expect(page.getByRole('button', { name: /^Tesla Model 3 ?Electric/ })).toContainText('Cat A · 60% loan')
  await search.fill('CX-5')
  await expect(page.getByRole('button', { name: /Mazda CX-5/ })).toContainText('Cat B · 70% loan')
})

test('/drive: a car out of reach points to the real ceiling', async ({ page }) => {
  await page.goto('/drive?salary=6000&down=40000&carA=bmwx5&go=1')
  const hint = page.getByText(/affordability ceiling is roughly/)
  await expect(hint).toContainText(/roughly S\$1\d\d,\d{3}/)
})
