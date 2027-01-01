// Typing it any way works, a button never sits grey without a reason, and a
// refresh or the browser's Back never costs you what you typed.
import { test, expect } from '@playwright/test'

test('InsureCheck: any way of typing an amount works, and the button says what is missing', async ({ page }) => {
  await page.goto('/insure/check')
  await page.getByRole('button', { name: 'Add your age and your income' }).click()
  await expect(page.locator('#ic-age')).toBeFocused()
  await page.locator('#ic-age').fill('12')
  for (const typed of ['$80,000', 'S$80000', '80 000', '80k']) {
    await page.locator('#ic-income').fill(typed)
    await page.locator('#ic-income').blur()
    await expect(page.locator('#ic-income'), typed).toHaveValue('80,000')
  }
  await expect(page.getByRole('button', { name: 'Add an age from 16 to 100' })).toBeVisible()
  await page.locator('#ic-age').fill('34')
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: 'Add an answer above' }).click()
  await expect(page.getByRole('button', { name: "Yes, I'm covered" })).toBeFocused()
})

test('InsureCheck: browser Back and a refresh stay inside the check', async ({ page }) => {
  await page.goto('/insure')
  await page.goto('/insure/check')
  await page.locator('#ic-age').fill('34')
  await page.locator('#ic-income').fill('80k')
  await page.getByRole('button', { name: /^Next/ }).click()
  await page.getByRole('button', { name: "Yes, I'm covered" }).click()
  await page.getByRole('button', { name: /^Next/ }).click()
  await expect(page.getByText('Who depends on your income?')).toBeVisible()
  await page.reload()
  await expect(page.getByText('Who depends on your income?')).toBeVisible()
  await page.goBack()
  await expect(page.getByText('Do you have hospitalisation insurance?')).toBeVisible()
  await page.goBack()
  await expect(page.locator('#ic-age')).toHaveValue('34')
  await page.goForward()
  await expect(page.getByText('Do you have hospitalisation insurance?')).toBeVisible()
  // The back arrow in the header does the same.
  await page.getByRole('button', { name: /back/i }).click()
  await expect(page.locator('#ic-age')).toBeVisible()
  // A later step in the address cannot skip the questions before it.
  await page.goto('/insure/check?step=5')
  await expect(page.getByText('Who depends on your income?')).toHaveCount(0)
  await expect(page.getByText('Do you have critical illness (CI) coverage?')).toBeVisible()
})

test('/house/afford: a CPF-only buyer is told about the cash rule, and an HDB loan has none', async ({ page }) => {
  await page.goto('/house/afford')
  await page.locator('#aff-income').fill('8000')
  await page.locator('#aff-cpf').fill('150000')
  await expect(page.getByText(/at least 5% of the price in cash, which CPF cannot pay/)).toBeVisible()
  await page.getByRole('button', { name: 'HDB flat' }).click()
  await page.getByRole('button', { name: 'HDB loan' }).click()
  await expect(page.getByTestId('afford-quick')).toContainText('You could buy up to S$')
})

test('/house/afford keeps what you typed, and only opening it saves nothing', async ({ page }) => {
  const slot = () => page.evaluate(() => JSON.parse(localStorage.getItem('ndtm_my_numbers_v1') ?? '{"profiles":[{"data":{}}]}').profiles[0].data.afford ?? null)
  await page.goto('/house/afford')
  await expect(page.locator('#aff-income')).toBeVisible()
  expect(await slot()).toBeNull()
  await page.getByRole('button', { name: 'HDB flat' }).click()
  await page.locator('#aff-income').fill('8000')
  await page.locator('#aff-cash').fill('90k')
  await page.reload()
  await expect(page.locator('#aff-income')).toHaveValue(/8,?000/)
  await expect(page.locator('#aff-cash')).toHaveValue(/90(k|,?000)/)
  await expect(page.getByRole('button', { name: 'HDB flat' })).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Your last figures are still here')).toBeVisible()
})

test('Renew or Replace and a used car in DriveReady survive a refresh', async ({ page }) => {
  await page.goto('/drive/renew-or-replace')
  await page.locator('#ror-car-omv').fill('31000')
  await page.getByRole('button', { name: 'Buy used car' }).click()
  await page.reload()
  await expect(page.locator('#ror-car-omv')).toHaveValue(/31,?000/)
  await expect(page.locator('#ror-asking-price')).toBeVisible()

  await page.goto('/drive')
  await page.waitForLoadState('networkidle') // typing before the page is live is lost
  await page.locator('#salary-input').fill('9000')
  await page.locator('#down-input').fill('50000')
  await page.getByRole('button', { name: 'Used Car' }).click()
  await page.locator('#used-price-A').fill('80k')
  await page.locator('#used-omv-A').fill('27000')
  await page.locator('#used-omv-A').blur()
  await page.getByRole('button', { name: 'New Car' }).click()
  await page.getByRole('button', { name: 'Used Car' }).click()
  await expect(page.locator('#used-price-A')).toHaveValue('80,000')
  await page.reload()
  await expect(page.locator('#used-price-A')).toHaveValue('80,000')
  await expect(page.locator('#used-omv-A')).toHaveValue('27,000')
})

test('HouseMuch asks for a possible sale instead of working out an impossible one', async ({ page }) => {
  await page.goto('/house')
  await page.locator('#purchase-price').fill('500k')
  await page.locator('#purchase-date').fill('2020-06-01')
  await page.locator('#sale-price').fill('600k')
  await page.locator('#sale-date').fill('2019-06-01')
  await expect(page.getByRole('button', { name: 'Add a sale date after the day you bought' })).toBeVisible()
  await page.locator('#sale-date').fill('2026-06-01')
  await page.locator('#loan-taken').fill('5000000')
  await page.getByRole('button', { name: 'Add a loan no bigger than the price you paid' }).click()
  await expect(page.locator('#loan-taken')).toBeFocused()
})

test('InsureCheck: going back and clearing an answer cannot lead to a score, and amounts stay in their own step', async ({ page }) => {
  await page.goto('/insure/check')
  const next = () => page.getByRole('button', { name: /^Next/ }).click()
  await page.locator('#ic-age').fill('34')
  await page.locator('#ic-income').fill('80k'); await next()
  await page.getByRole('button', { name: "Yes, I'm covered" }).click(); await next()
  await next()
  await page.getByRole('button', { name: 'Yes', exact: true }).click()
  await page.getByRole('textbox', { name: 'CI sum assured', exact: true }).fill('200k'); await next()
  await page.getByRole('button', { name: 'Yes', exact: true }).click()
  await page.getByRole('textbox', { name: 'Life / TPD sum assured' }).fill('900k')
  await page.goBack()
  await expect(page.getByRole('textbox', { name: 'CI sum assured', exact: true })).toHaveValue('200,000')
  for (const n of [3, 2, 1]) { await page.goBack(); await expect(page.getByText(`${n} of 5`, { exact: true }).first()).toBeVisible() }
  await page.locator('#ic-income').fill('')
  await page.goForward()
  await expect(page.getByRole('button', { name: 'Add your income' })).toBeVisible()
})

test('a sale link fills /house/afford once; your changes then survive a refresh', async ({ page }) => {
  await page.goto('/house/afford?cash=300000&cpf=100000&kind=private')
  await expect(page.locator('#aff-cash')).toHaveValue(/300,?000/)
  await page.reload()
  await expect(page.locator('#aff-cash')).toHaveValue(/300,?000/)
  await page.locator('#aff-cash').fill('90000')
  await page.reload()
  await expect(page.locator('#aff-cash')).toHaveValue(/90,?000/)
})

test('DriveReady: tabbing through a used car keeps the answer, and a newer salary beats the old address', async ({ page }) => {
  await page.goto('/drive')
  await page.waitForLoadState('networkidle') // typing before the page is live is lost
  await page.locator('#salary-input').fill('9000')
  await page.locator('#down-input').fill('50000')
  await page.getByRole('button', { name: 'Used Car' }).click()
  await page.locator('#used-price-A').fill('80k')
  await page.locator('#used-omv-A').fill('27000')
  await page.getByRole('button', { name: /^Check if I can afford/ }).click()
  await expect(page).toHaveURL(/go=1/)
  await page.locator('#used-price-A').focus()
  await page.keyboard.press('Tab')
  await expect(page).toHaveURL(/go=1/)
  await page.evaluate(() => {
    const k = 'ndtm_my_numbers_v1', s = JSON.parse(localStorage.getItem(k))
    s.profiles[0].data.drive.inputs.salaryRaw = '12000'
    localStorage.setItem(k, JSON.stringify(s))
  })
  await page.reload()
  await expect(page.locator('#salary-input')).toHaveValue('12,000')
})
