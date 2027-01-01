import { test, expect } from '@playwright/test'

// Two optional, just-for-fun extras: the Kopi converter under an answer, and
// Money town (/town). Neither may get in the way of an answer, show a number
// someone chose to hide, or leave anyone out when 3D can't run.

const KEY = 'ndtm_my_numbers_v1'
const DATA = {
  house: { savedAt: 1, propertyValue: 650000, outstandingBalance: 300000, monthlyInstalment: 1500, propertyType: 'hdb' },
  retire: { savedAt: 1, salary: 8000, oaBalance: 120000, saBalance: 80000, maBalance: 50000, investmentBalance: 90000 },
  insure: { savedAt: 1, score: 70, monthlyPremium: 300 },
  drive: { savedAt: 1, source: 'mine', carValue: 90000, loanOutstanding: 40000, monthlyInstalment: 900 },
  flow: { savedAt: 1, liquidSavings: 60000 },
}
const seed = (page, data = DATA) => page.addInitScript(([k, d]) => {
  if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, activeProfileId: 'p', profiles: [{ id: 'p', name: 'Me', createdAt: 1, updatedAt: 1, data: { version: 8, ...d } }] }))
}, [KEY, data])

test('net worth converts to kopi on request, and not while numbers are hidden', async ({ page }) => {
  await seed(page)
  await page.goto('/')
  const btn = page.getByRole('button', { name: 'What’s that in kopi?' })
  await expect(page.getByText('plates of chicken rice')).toBeHidden()
  await btn.click()
  // 650,000 - 300,000 + 250,000 + 90,000 + 50,000 + 60,000 = S$800,000, at S$1.45 a kopi.
  await expect(page.locator('.kopi-list')).toContainText('551,724 kopi')
  await page.getByRole('button', { name: 'Hide numbers' }).click()
  await expect(page.locator('.kopi')).toHaveCount(0)
})

test('a tax answer can be read in kopi', async ({ page }) => {
  await page.goto('/tax?shared=1&a=34&s=10000')
  await page.getByRole('button', { name: 'What’s that in kopi?' }).click()
  await expect(page.locator('.kopi-panel')).toContainText('Tax for the year is about')
})

test('the home page leads to a town built from saved numbers', async ({ page }) => {
  await seed(page)
  await page.goto('/')
  await page.getByRole('link', { name: /See it all as a town/ }).click()
  await expect(page.getByRole('heading', { name: 'Your money town' })).toBeVisible()
  await expect(page.locator('.town-view')).toHaveAttribute('data-state', /ready|failed/)
  await page.getByRole('button', { name: /^Home/ }).click()
  await expect(page.getByText('You own S$350,000 of it')).toBeVisible()
  await expect(page.getByRole('button', { name: /^Car/ })).toBeVisible()
})

test('tapping the 3D town opens that building in the list', async ({ page }) => {
  await seed(page)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/town')
  await expect(page.locator('.town-view')).toHaveAttribute('data-state', 'ready')
  const label = page.locator('[data-label="cpf"]')
  await expect(label).toBeVisible()
  const b = await label.boundingBox()
  await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
  await expect(page.getByRole('button', { name: /^CPF/ })).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByText('S$250,000 across three towers')).toBeVisible()
})

test('hidden numbers stay hidden in the town', async ({ page }) => {
  await seed(page)
  await page.addInitScript(() => localStorage.setItem('ndtm_privacy_v1', '1'))
  await page.goto('/town')
  for (const name of [/^Home/, /^CPF/, /^Insurance/]) {
    await page.getByRole('button', { name }).click()
    await expect(page.locator('.town-wrap')).not.toContainText(/S\$\d|\d\/100/)
  }
})

test('without WebGL the list still tells the whole story', async ({ page }) => {
  await page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })
  await page.goto('/town')
  await expect(page.getByRole('heading', { name: 'A sample money town' })).toBeVisible()
  await expect(page.getByText('This browser can’t draw the 3D town.')).toBeVisible()
  await page.getByRole('button', { name: /^CPF/ }).click()
  await expect(page.getByText('S$200,000 across three towers')).toBeVisible()
})

test('three.js is only downloaded by the town', async ({ page }) => {
  await seed(page)
  const big = []
  page.on('response', async (r) => {
    if (!/\/_next\/static\/.*\.js/.test(r.url())) return
    const body = await r.text().catch(() => '')
    if (body.includes('WebGLRenderer')) big.push(r.url())
  })
  await page.goto('/')
  await page.waitForLoadState('networkidle')
  expect(big).toEqual([])
})
