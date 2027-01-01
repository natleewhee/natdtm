import { test, expect } from '@playwright/test'

// Screenshot baselines for the brand rename (U2) and the CSS/theme
// consolidation (U18). The footer build-version stamp is masked because
// it is regenerated on every build.
//
// Two things made these screenshots change without any change to the
// pages, so both are pinned here:
// - The date. TaxWise offers two income years from 1 January, and other
//   copy reads the current year, so the clock is fixed.
// - Hydration. The home page renders a placeholder until the browser has
//   read the saved numbers, so the shot waits for the real view.
//
// Run with `npm run test:e2e:visual`. Excluded from the default
// `npm run test:e2e` run (see playwright.config.js): baselines are
// font-rendering sensitive, so they are generated on the CI runner image
// (workflow_dispatch with update_visual_baselines). First local run:
// `npm run test:e2e:visual -- --update-snapshots`.

const PAGES = ['/', '/drive', '/drive/the-math', '/tax', '/insure', '/ledger']

// A weekday in mid-year Singapore time, well away from the 1 January
// income-year switch and from any dated statutory change.
const CLOCK = '2026-07-15T10:00:00+08:00'

for (const path of PAGES) {
  test(`visual: ${path}`, async ({ page }) => {
    await page.clock.setFixedTime(CLOCK)
    await page.goto(path)
    await page.waitForLoadState('networkidle')
    await expect(page.locator('.dash--pending')).toHaveCount(0)
    await page.evaluate(() => document.fonts.ready)
    await expect(page).toHaveScreenshot(`${path.replace(/\//g, '_') || '_home'}.png`, {
      fullPage: true,
      mask: [page.locator('.shell-footer-version')],
      animations: 'disabled',
    })
  })
}
