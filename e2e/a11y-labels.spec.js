import { test, expect } from '@playwright/test'
import { openDetails } from './results-screens.js'

// Every toggle group and form question is named for screen readers.

// Every button[aria-pressed] inside a role=group has an accessible name,
// and so does the group itself (aria-label, or the text of the element
// aria-labelledby points at).
async function expectNamedGroups(page, { min = 1 } = {}) {
  const report = await page.evaluate(() => {
    const textOf = (el) => (el.getAttribute('aria-label') || el.textContent || '').trim()
    const groupName = (g) => {
      const label = g.getAttribute('aria-label')
      if (label && label.trim()) return label.trim()
      const ids = (g.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean)
      return ids.map((id) => document.getElementById(id)?.textContent?.trim() || '').join(' ').trim()
    }
    const buttons = [...document.querySelectorAll('[role="group"] button[aria-pressed]')]
    const groups = new Set(buttons.map((b) => b.closest('[role="group"]')))
    return {
      groups: groups.size,
      unnamedButtons: buttons.filter((b) => !textOf(b)).map((b) => b.outerHTML.slice(0, 80)),
      unnamedGroups: [...groups].filter((g) => !groupName(g)).map((g) => g.outerHTML.slice(0, 80)),
    }
  })
  expect(report.unnamedButtons).toEqual([])
  expect(report.unnamedGroups).toEqual([])
  expect(report.groups).toBeGreaterThanOrEqual(min)
}

test('/house names its toggle groups', async ({ page }) => {
  await page.goto('/house')
  await expect(page.getByRole('group', { name: 'Property type' })).toBeVisible()
  await page.getByRole('button', { name: /This is a joint loan/ }).click()
  await expect(page.getByRole('group', { name: 'Your share' })).toBeVisible()
  await expectNamedGroups(page, { min: 2 })
})

test('/start names Residency and the home and car questions', async ({ page }) => {
  await page.goto('/start')
  await expect(page.getByRole('group', { name: 'Residency' })).toBeVisible()
  await expectNamedGroups(page)
  await page.getByRole('button', { name: 'Skip' }).click() // income
  await page.getByRole('button', { name: 'Skip' }).click() // CPF
  await page.getByRole('button', { name: 'Skip' }).click() // home
  await expect(page.getByRole('group', { name: 'Do you own a home?' })).toBeVisible()
  await expectNamedGroups(page)
  await page.getByRole('button', { name: 'Skip' }).click() // car
  await expect(page.getByRole('group', { name: 'Do you own a car?' })).toBeVisible()
  await expectNamedGroups(page)
})

test('/tax results name the optimiser priority group', async ({ page }) => {
  await page.goto('/tax?shared=1&a=34&s=10000')
  await expect(page.getByRole('group', { name: 'What matters more' })).toBeVisible()
  await expect(page.getByRole('group', { name: 'Options to use' })).toBeVisible()
})

test('/drive names the joint-loan share group', async ({ page }) => {
  await page.goto('/drive')
  await page.getByRole('button', { name: /This is a joint car loan/ }).click()
  await expect(page.getByRole('group', { name: 'Your share' })).toBeVisible()
  await expectNamedGroups(page)
})

test('/retire names the top-up frequency group', async ({ page }) => {
  await page.goto('/retire')
  await page.getByRole('button', { name: /topping up my Special Account/ }).click()
  await expect(page.getByRole('group', { name: 'RSTU top-up frequency' })).toBeVisible()
  await expectNamedGroups(page)
})

test('/ledger names its toggle groups', async ({ page }) => {
  await page.goto('/ledger')
  await expect(page.getByText('Your current position')).toBeVisible()
  await page.getByRole('button', { name: /how much you can actually invest/ }).click()
  await page.getByRole('button', { name: 'I have a mortgage' }).click()
  await page.getByRole('button', { name: /This is a joint loan/ }).click()
  await expectNamedGroups(page, { min: 5 })
  await page.getByRole('button', { name: '+ Add a what-if path' }).click()
  await page.getByRole('button', { name: '+ Add a move' }).click()
  await page.getByRole('button', { name: 'Move cash' }).click()
  await expect(page.getByRole('group', { name: 'Direction of the transfer' })).toBeVisible()
  await expectNamedGroups(page)
})

test('/insure/check ties each question to its answer', async ({ page }) => {
  await page.goto('/insure/check')
  const age = page.getByLabel('How old are you?')
  await age.click()
  await expect(age).toBeFocused()
  await age.fill('34')
  await expect(page.getByLabel('What is your income?')).toBeVisible()
  await expect(page.getByText('Your income stays in this browser and is never sent anywhere.')).toBeVisible()
  await expect(page.getByText('Your income is never stored or shared.')).toHaveCount(0)
  await expectNamedGroups(page)
  await page.getByLabel('What is your income?').fill('60k')
  await page.getByRole('button', { name: /^(Next|Continue)/ }).click()
  await expect(page.getByRole('group', { name: 'Do you have hospitalisation insurance?' })).toBeVisible()
  await expectNamedGroups(page)
})

test('/drive after a calculation names the ownership curve; /drive/coe-explained names the COE chart', async ({ page }) => {
  await page.goto('/drive?salary=10000&down=60000&carA=corolla&go=1')
  await openDetails(page)
  await expect(page.getByRole('img', { name: /Cumulative cash out for owning the car by year/ })).toBeVisible()
  await page.goto('/drive/coe-explained')
  // The spec names /drive, but the COE bidding-history chart lives on /drive/coe-explained.
  await expect(page.getByRole('img', { name: /COE premiums over the last \d+ bidding exercises/ })).toBeVisible()
})
