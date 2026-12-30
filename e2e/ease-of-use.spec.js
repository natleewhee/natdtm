import { test, expect } from '@playwright/test'

// Finding every calculator, the same figures on every page, and pages that
// fit a phone and a keyboard.

const KEY = 'ndtm_my_numbers_v1'
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true }
const now = Date.now()
const household = {
  tax: { source: 'manual', savedAt: now, age: 38 },
  retire: { source: 'manual', savedAt: now, salary: 9000, oaBalance: 90000, saBalance: 70000, maBalance: 45000, investmentBalance: 80000 },
  house: { source: 'manual', savedAt: now, propertyType: 'hdb', propertyValue: 650000, outstandingBalance: 280000, monthlyInstalment: 1500 },
  drive: { source: 'mine', savedAt: now, carValue: 60000, loanOutstanding: 40000, monthlyInstalment: 900 },
  flow: { source: 'manual', savedAt: now, livingExpenses: 3000, liquidSavings: 50000 },
}
const seed = (page) => page.addInitScript(([k, d]) => {
  if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify({ schemaVersion: 1, activeProfileId: 'p', profiles: [{ id: 'p', name: 'Me', createdAt: 1, updatedAt: 1, data: { version: 8, ...d } }] }))
}, [KEY, household])

test('MyLedger shows the same net worth and TDSR as the home page', async ({ page }) => {
  await seed(page)
  await page.goto('/')
  await expect(page.locator('.dash-hero-value')).toHaveText('S$725,000')
  await expect(page.getByText('26.7%')).toBeVisible()
  await page.goto('/ledger')
  await expect(page.locator('#pos-cl')).toHaveValue('40,000')
  await expect(page.getByText('Net worth today').locator('..')).toContainText('S$725,000')
  await expect(page.getByText('TDSR across every loan').locator('..')).toContainText('27%')
})

test('the tool menu lists every calculator and closes with Escape', async ({ page }) => {
  await page.goto('/house')
  const trigger = page.locator('.shell-tool-switcher button').first()
  await trigger.click()
  await expect(page.locator('#shell-tool-menu a')).toHaveCount(7)
  await expect(page.locator('#shell-tool-menu a[href="/house/afford"]')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('#shell-tool-menu')).toHaveCount(0)
  await expect(trigger).toBeFocused()
})

test.describe('on a phone', () => {
  test.use(phone)

  test('the Tools sheet lists both extra calculators and keeps Tab inside', async ({ page }) => {
    await page.goto('/house/afford')
    await page.locator('button.tabbar-tab').click()
    const sheet = page.getByRole('dialog', { name: 'All tools' })
    await expect(sheet.locator('a')).toHaveCount(7)
    await expect(sheet.locator('a[aria-current="page"]')).toHaveAttribute('href', '/house/afford')
    await expect(sheet.locator('a').first()).toBeFocused()
    await page.keyboard.press('Shift+Tab')
    await expect(sheet.locator('a').last()).toBeFocused()
    await page.keyboard.press('Tab')
    await expect(sheet.locator('a').first()).toBeFocused()
  })

  test('Renew or Replace fits, knows your salary, and sets the loan limit from the OMV', async ({ page }) => {
    await seed(page)
    await page.goto('/drive/renew-or-replace')
    const clipped = await page.locator('main').evaluate((main) => [...main.querySelectorAll('div, button')].filter((e) => !e.closest('.shell-header') && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1).map((e) => e.textContent.slice(0, 40)))
    expect(clipped).toEqual([])
    await expect(page.getByText(/up to 60% of the price/)).toBeVisible()
    await page.locator('#ror-car-omv-2').fill('18000')
    await expect(page.getByText(/up to 70% of the price/)).toBeVisible()
    await page.getByText('Add salary & downpayment').click()
    await expect(page.locator('#ror-monthly-gross-salary')).toHaveValue('9,000')
    await page.getByRole('button', { name: /Compare options/ }).click()
    await expect(page.getByText('Our assessment')).toBeInViewport()
  })

  test('Renew or Replace asks for an option when none is picked', async ({ page }) => {
    await page.goto('/drive/renew-or-replace')
    for (const name of [/Renew 5 years/, /Renew 10 years/, /Buy new car/]) await page.getByRole('button', { name }).click()
    await expect(page.getByRole('button', { name: 'Pick at least one option above' })).toBeDisabled()
  })

  test('the side-by-side table shows its figures without scrolling', async ({ page }) => {
    await seed(page)
    await page.goto('/ledger')
    await expect(page.locator('.ledger-compare')).toBeVisible()
    const spill = await page.locator('.ledger-compare').evaluate((t) => t.scrollWidth - t.parentElement.clientWidth)
    expect(spill).toBeLessThanOrEqual(1)
  })

  test('no field is small enough to make an iPhone zoom in', async ({ page }) => {
    for (const route of ['/start', '/tax', '/house', '/drive', '/drive/renew-or-replace', '/ledger', '/insure/check']) {
      await page.goto(route)
      await page.waitForLoadState('networkidle')
      const small = await page.evaluate(() => [...document.querySelectorAll('input:not([type=range]):not([type=checkbox]):not([type=file]), select, textarea')].filter((e) => e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.id || e.placeholder))
      expect(small, route).toEqual([])
    }
  })
})
