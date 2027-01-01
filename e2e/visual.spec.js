import { test, expect } from '@playwright/test'

// Screenshot baselines for the brand rename (U2) and the CSS/theme
// consolidation (U18). The footer build-version stamp is masked because
// it is regenerated on every build.
//
// The home page renders a placeholder until the browser has read the
// saved numbers, so the shot waits for the real view; otherwise its
// height depends on when the screenshot lands. The clock is NOT pinned:
// pages such as /tax work out the year on the server too, and a client
// clock that disagrees with the server's causes a hydration mismatch
// (React then re-renders the whole page and the theme shows half-switched).
// TaxWise has offered two income years since 1 January 2027, so the real
// date no longer changes its layout; the default year's label changes on
// 1 May, a few words well under the diff threshold.
//
// Run with `npm run test:e2e:visual`. Excluded from the default
// `npm run test:e2e` run (see playwright.config.js): baselines are
// font-rendering sensitive, so they are generated on the CI runner image
// (workflow_dispatch with update_visual_baselines). First local run:
// `npm run test:e2e:visual -- --update-snapshots`.

const PAGES = ['/', '/drive', '/drive/the-math', '/tax', '/insure', '/ledger']

for (const path of PAGES) {
  test(`visual: ${path}`, async ({ page }) => {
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
