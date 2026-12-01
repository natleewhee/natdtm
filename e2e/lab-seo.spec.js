import { test, expect } from '@playwright/test'

test('robots.txt disallows /lab', async ({ request }) => {
  const res = await request.get('/robots.txt')
  expect(res.ok()).toBeTruthy()
  expect(await res.text()).toContain('Disallow: /lab')
})

test('/lab/world is noindex, nofollow', async ({ request }) => {
  const html = await (await request.get('/lab/world')).text()
  expect(html).toMatch(/<meta name="robots" content="noindex, nofollow"\/?>/)
})

test('/etf/portfolio still shows the avatar after scrolling to it', async ({ page }) => {
  await page.goto('/etf/portfolio?r=b&s=2')
  const card = page.getByRole('heading', { name: 'Diversification, at a glance' })
  await expect(card).toBeVisible()
  await card.scrollIntoViewIfNeeded()
  await expect(page.getByText(/Diversification score: \d+/)).toBeVisible()
  await expect(page.locator('canvas')).toHaveCount(1)
})

test('/etf/portfolio flags unrefreshed figures and lists their sources', async ({ page }) => {
  await page.goto('/etf/portfolio?r=b&s=2&m=1000')
  await expect(page.getByText(/These figures are from mid-2025 \(about \d+ months old\) and have not been refreshed/).first()).toBeVisible()
  const sources = page.getByText('Sources for the figures on this page')
  await sources.click()
  await expect(page.getByText(/Unit-trust fee level: an assumption/)).toBeVisible()
})
