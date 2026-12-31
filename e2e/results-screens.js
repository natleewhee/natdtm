// Scripted flows that take each calculator to its RESULTS screen, for the
// accessibility sweep in a11y.spec.js. A page scanned in its empty input state
// says nothing about the answer screen, which has its own cards, colours and
// charts, so each flow ends by waiting for something that exists only on the
// results screen. If a flow can't reach it, that fails loudly instead of the
// sweep quietly auditing the wrong page.
//
// The inputs are the ones real-numbers.spec.js already checks against the
// engine (e2e/fixtures/expectations.json), so these screens show real figures
// rather than empty or error states.

import { expect } from '@playwright/test'
import { readFileSync } from 'node:fs'

const fx = JSON.parse(readFileSync(new URL('./fixtures/expectations.json', import.meta.url), 'utf8'))

/** Opens every closed drawer of detail, so the tables and charts are on screen too. */
export async function openDetails(page) {
  const closed = page.locator('[data-fold][aria-expanded="false"]')
  await expect(page.locator('.result-anchor [data-fold]').first()).toBeVisible()
  while (await closed.count()) await closed.first().click()
}

/** Opens the optional parts of a form, so every field in it can be filled or checked. */
export async function openMore(page) {
  await page.waitForLoadState('networkidle')
  const closed = page.locator('[data-more][aria-expanded="false"]')
  while (await closed.count()) await closed.first().click()
}

async function fillAll(page, inputs) {
  // Typing before the page is interactive is lost, and the button then rightly asks for it again.
  await openMore(page)
  for (const [label, value] of Object.entries(inputs)) {
    await page.getByLabel(label, { exact: true }).fill(value)
  }
}

/**
 * @typedef {{ name: string, route: string, clock?: string, reach: (page: import('@playwright/test').Page) => Promise<void> }} ResultScreen
 * `route` is only a label for failure messages; `reach` does the navigation.
 */

/** @type {ResultScreen[]} */
export const RESULT_SCREENS = [
  {
    name: 'HouseMuch results',
    route: '/house',
    clock: fx.clock,
    async reach(page) {
      await page.goto('/house')
      await fillAll(page, fx.house.inputs)
      await page.getByRole('button', { name: 'Calculate my true profit/loss' }).click()
      await expect(page.getByText(fx.house.expected.hero, { exact: true }).first()).toBeVisible()
      await openDetails(page)
    },
  },
  {
    name: 'RetireWell results',
    route: '/retire',
    clock: fx.clock,
    async reach(page) {
      await page.goto('/retire')
      await fillAll(page, fx.retire.inputs)
      await page.getByRole('button', { name: 'Check my retirement readiness' }).click()
      await expect(page.getByText(fx.retire.expected.hero, { exact: true }).first()).toBeVisible()
      await openDetails(page)
    },
  },
  {
    name: 'DriveReady results',
    route: '/drive',
    clock: fx.clock,
    async reach(page) {
      const d = fx.drive
      // Live data can't move the page: COE and the car catalogue are stubbed.
      await page.route('**/drive/api/coe', (route) => route.fulfill({
        json: { status: 'live', catA: { premium: d.coe.catA }, catB: { premium: d.coe.catB }, month: '2026-11', biddingNo: 2 },
      }))
      await page.route('**/drive/api/car-catalog', (route) => route.fulfill({
        json: { cars: [d.car], updatedAt: '2026-11-30' },
      }))
      await page.goto(`/drive?carA=${d.car.id}&tenure=${d.tenure}`)
      await fillAll(page, d.inputs)
      await page.getByRole('button', { name: /Check if I can afford/ }).click()
      await expect(page.getByText(d.expected.verdict, { exact: true }).first()).toBeVisible()
      await openDetails(page)
      // The stat boxes count up to their value; audit them at rest.
      await expect(page.getByText('Monthly instalment', { exact: true }).first().locator('..')).toContainText(d.expected['Monthly instalment'], { timeout: 10_000 })
    },
  },
  {
    name: 'DriveReady comparison',
    route: '/drive?mode=compare',
    clock: fx.clock,
    async reach(page) {
      const d = fx.drive
      // Two catalogue cars so both slots resolve; the second is a pricier,
      // different-banded sibling of the fixture car.
      const second = { ...d.car, id: 'corolla-plus', name: 'Toyota Corolla Altis Plus', short: 'Corolla Plus', price: d.car.price + 20000, rank: 3 }
      await page.route('**/drive/api/coe', (route) => route.fulfill({
        json: { status: 'live', catA: { premium: d.coe.catA }, catB: { premium: d.coe.catB }, month: '2026-11', biddingNo: 2 },
      }))
      await page.route('**/drive/api/car-catalog', (route) => route.fulfill({
        json: { cars: [d.car, second], updatedAt: '2026-11-30' },
      }))
      await page.goto(`/drive?mode=compare&carA=${d.car.id}&carB=${second.id}&tenure=${d.tenure}`)
      await fillAll(page, d.inputs)
      await page.getByRole('button', { name: /^Compare .* vs .*/ }).click()
      await expect(page.getByText('Side-by-side comparison', { exact: true })).toBeVisible()
      await expect(page.getByText('Monthly diff:', { exact: true })).toBeVisible()
      await openDetails(page)
      // Stat boxes count up on both sides; wait for the first to settle.
      await expect(page.getByText('Monthly instalment', { exact: true }).first().locator('..')).toContainText(d.expected['Monthly instalment'], { timeout: 10_000 })
    },
  },
  {
    name: 'HouseMuch affordability',
    route: '/house/afford',
    async reach(page) {
      await page.goto('/house/afford')
      await page.getByRole('button', { name: 'HDB flat' }).click()
      await page.getByLabel('Gross monthly income (household)').fill('9000')
      await page.getByLabel('Monthly loan repayments today').fill('800')
      await page.getByLabel('Cash you can put in').fill('120000')
      await page.getByLabel('CPF Ordinary Account you can use').fill('150000')
      await expect(page.getByTestId('afford-max')).toContainText('S$')
      await expect(page.getByText('What stops it going higher.')).toBeVisible()
    },
  },
  {
    name: 'Renew or Replace results',
    route: '/drive/renew-or-replace',
    async reach(page) {
      await page.goto('/drive/renew-or-replace')
      await page.getByRole('button', { name: /Compare options/ }).click()
      await expect(page.getByText('Our assessment').first()).toBeVisible()
    },
  },
  {
    name: 'MyLedger scenario comparison',
    route: '/ledger',
    async reach(page) {
      await page.goto('/ledger')
      await openMore(page)
      await page.locator('#a-age').fill('40')
      await page.locator('#a-retire').fill('65')
      await page.locator('#a-life').fill('90')
      await page.locator('#a-salary').fill('8000')
      await page.locator('#pos-cash').fill('200000')
      await page.locator('#pos-inv').fill('300000')
      await page.locator('#a-ref').fill('4000')
      await page.locator('#pos-pv').fill('1000000')
      await page.locator('#pos-mb').fill('300000')
      await page.getByRole('button', { name: '+ Add a what-if path' }).click()
      await page.getByRole('button', { name: '+ Add a move' }).click()
      await page.getByRole('button', { name: 'Move cash' }).click()
      await page.locator('input[id$="-amt"]').last().fill('120000')
      await page.getByRole('button', { name: '+ Add a move' }).click()
      await page.getByRole('button', { name: 'Buy / change a car' }).click()
      await expect(page.getByText('Side by side')).toBeVisible()
      await expect(page.getByText('Sustainable monthly withdrawal')).toBeVisible()
    },
  },
  {
    name: 'MyLedger cashflow diagram',
    route: '/ledger',
    async reach(page) {
      await page.goto('/ledger')
      await page.getByRole('button', { name: /how much you can actually invest/ }).click()
      await page.getByLabel('Age', { exact: true }).fill('34')
      await page.getByLabel('Monthly gross salary', { exact: true }).fill('9000')
      await page.getByRole('button', { name: 'Show me where it goes' }).click()
      await expect(page.getByRole('img', { name: /Sankey diagram of one month/ })).toBeVisible()
      await expect(page.getByText('Two pipes, and they cross')).toBeVisible()
    },
  },
  {
    name: 'TaxWise results',
    route: '/tax',
    async reach(page) {
      await page.goto('/tax')
      await page.getByLabel('Age', { exact: true }).fill('35')
      await page.getByLabel('Monthly salary', { exact: true }).fill('8500')
      await page.getByRole('button', { name: 'Work out my tax' }).click()
      await expect(page.getByText('Tax payable').first()).toBeVisible()
      await openDetails(page)
    },
  },
]
