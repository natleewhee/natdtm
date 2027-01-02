import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

// Two optional, just-for-fun extras that share a 3D figure: Future You under
// RetireWell's answer, and the penalty kick at a net worth goal. Neither may
// get in the way of an answer, disagree with it, or leave anyone out when 3D
// can't run.

const KEY = 'ndtm_my_numbers_v1'
const seed = (page, data) => page.addInitScript(([k, d]) => {
  if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, activeProfileId: 'p', profiles: [{ id: 'p', name: 'Me', createdAt: 1, updatedAt: 1, data: { version: 8, ...d } }] }))
}, [KEY, data])
// Net worth S$400,000: CPF 250,000 and investments 150,000.
const RETIRE = { savedAt: 1, salary: 8000, oaBalance: 120000, saBalance: 80000, maBalance: 50000, investmentBalance: 150000 }
const noWebGL = (page) => page.addInitScript(() => { HTMLCanvasElement.prototype.getContext = () => null })

async function retireAnswer(page, spend) {
  await page.goto('/retire')
  await page.waitForLoadState('networkidle')
  for (const [id, v] of Object.entries({ 'current-age': '35', 'retirement-age': '65', salary: '8000', 'desired-withdrawal': spend, 'starting-oa': '120000', 'starting-sa': '80000', 'investment-start': '150000', 'investment-monthly': '500' })) await page.locator(`#${id}`).fill(v)
  await page.getByRole('button', { name: 'Check my retirement readiness' }).click()
}
const slide = (page, age) => page.getByLabel(/^Your age/).fill(String(age))

test('future you is closed until asked for, and follows the answer', async ({ page }) => {
  const big = []
  page.on('response', async (r) => {
    if (/\/_next\/static\/.*\.js/.test(r.url()) && (await r.text().catch(() => '')).includes('WebGLRenderer')) big.push(r.url())
  })
  await retireAnswer(page, '5500')
  const words = page.locator('.future-words')
  await expect(words).toHaveCount(0)
  await page.waitForLoadState('networkidle')
  expect(big).toEqual([])

  await page.getByRole('button', { name: 'Meet future you' }).click()
  await expect(page.locator('.future-panel .town-view')).toHaveAttribute('data-state', 'ready')
  await expect(words).toContainText('At 70')
  await expect(words).toHaveAttribute('data-scene', 'cloudy')
  await slide(page, 50)
  await expect(words).toHaveAttribute('data-scene', 'working')
  await slide(page, 90)
  await expect(words).toHaveAttribute('data-scene', 'back')
  const age = (await words.textContent()).match(/run out at (\d+)/)[1]
  await expect(page.locator('.result-anchor')).toContainText(`last until age ${age}`)
  await page.getByRole('button', { name: 'Change how I look' }).click()
  expect(await page.evaluate(() => localStorage.getItem('ndtm_look_v1'))).toBe('1')

  const { violations } = await new AxeBuilder({ page }).include('.future').withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations).toEqual([])
})

test('an on-track plan puts future you at the beach, in words too', async ({ page }) => {
  await noWebGL(page)
  await retireAnswer(page, '1500')
  await page.getByRole('button', { name: 'Meet future you' }).click()
  await expect(page.getByText('This browser can’t draw future you')).toBeVisible()
  await expect(page.locator('.future-words')).toHaveAttribute('data-scene', 'beach')
  await expect(page.locator('.future-words')).toContainText('S$1,500 a month')
})

test('the home page leads from a goal to a penalty placed by progress', async ({ page }) => {
  await seed(page, { retire: RETIRE, netWorthGoal: 1000000 })
  await page.goto('/')
  await page.getByRole('link', { name: /Take a shot at your goal/ }).click()
  await expect(page.getByRole('heading', { name: 'Shoot for your goal' })).toBeVisible()
  // 24 m, less 40% of the 18 m between the far spot and the near one.
  await expect(page.locator('.pen-wrap')).toContainText('40% of the way to S$1,000,000, so the ball is 16.8 m out')
  await expect(page.locator('.town-view')).toHaveAttribute('data-state', 'ready')
  await page.getByRole('button', { name: 'Left' }).click()
  await expect(page.locator('.pen-score')).toContainText('from 1')
})

test('a swipe shoots, and a tap does not', async ({ page }) => {
  await seed(page, { retire: RETIRE, netWorthGoal: 400000 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/penalty')
  await expect(page.locator('.pen-wrap')).toContainText('the keeper has stepped aside')
  await expect(page.locator('.town-view')).toHaveAttribute('data-state', 'ready')
  const b = await page.locator('.pen-canvas').boundingBox()
  const x = b.x + b.width / 2, y = b.y + b.height * 0.8
  await page.mouse.click(x, y)
  await expect(page.locator('.pen-score')).toHaveCount(0)
  await page.mouse.move(x, y)
  await page.mouse.down()
  await page.mouse.move(x, y - b.height * 0.3, { steps: 4 })
  await page.mouse.up()
  await expect(page.locator('.pen-score')).toContainText('from 1')
})

test('hidden numbers stay hidden on the pitch', async ({ page }) => {
  await seed(page, { retire: RETIRE, netWorthGoal: 1000000 })
  await page.addInitScript(() => localStorage.setItem('ndtm_privacy_v1', '1'))
  await page.goto('/penalty')
  await expect(page.locator('.pen-wrap')).toContainText('this is a practice spot')
  await expect(page.locator('.pen-wrap')).not.toContainText(/S\$|\d%|\d m/)
})

test('without WebGL or a goal you can still take a practice penalty', async ({ page }) => {
  await noWebGL(page)
  await page.goto('/penalty')
  await expect(page.getByRole('heading', { name: 'Penalty practice' })).toBeVisible()
  await expect(page.getByText('This browser can’t draw the pitch')).toBeVisible()
  await page.getByRole('button', { name: 'Middle' }).click()
  await page.getByRole('button', { name: 'Right' }).click()
  await expect(page.locator('.pen-score')).toContainText('from 2')
})
