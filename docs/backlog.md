# Backlog

Informal running list of known issues and improvement ideas that came up
outside a formal plan (see `docs/plans/` for those). Not prioritized,
not scheduled — just things worth not forgetting. Move an item into a
proper plan doc when it's ready to be worked.

## UI/UX

Surfaced by a full audit of the rendered app (10 pages × light/dark ×
375/1440px) on 2026-09-08. The contrast, control-border, and
mode-reactive-token defects from that audit shipped in PR #11; these are
what's left.

- ~~**MyLedger is a single ~9,200px page of ~20 inputs.**~~ Resolved as a
  side effect of the FlowState-into-MyLedger plan (PRs #21-#22): the
  absorbed Capacity module is a collapsed-by-default section (F1/F2 in
  `docs/plans/2026-09-11-0225-feat-flowstate-into-ledger-plan.md`), which
  is exactly the "collapse-by-default with synced-value previews" option
  this item was waiting on a design decision for.
- ~~**Assumption-bundle table doesn't reflow on mobile.**~~ Fixed earlier: below 480px each bundle row stacks into its own card (`.ledger-bundle-row` in `globals.css`).
- ~~**Car names truncate in DriveReady's best-sellers list.**~~ Fixed in
  PR #17 (`-webkit-line-clamp: 2` instead of ellipsis truncation).
- ~~**~35 uses of 10-11px type in Drive and Flow.**~~ Fixed in the 2026-11-26 rates + mobile PR: 62 sub-12px HTML sizes in DriveReady and the Capacity module raised to the 12px floor (SVG chart text scales with its chart and is left as is).
- ~~**DriveReady's header wraps to two rows at 375px.**~~ Fixed in the 2026-11-26 rates + mobile PR: below 640px a page's links and status move to a scrollable sub-row (`.shell-header-subnav`), so the main header row stays one line.

## Design taste (taste-skill audit, 2026-09-09)

Ran the anti-slop checklist from
[Leonxlnx/taste-skill](https://github.com/Leonxlnx/taste-skill) against
all 8 verticals' landing pages (rendered at 1440px, light + dark). Not
bugs — these are "reads as templated/generic" findings, all evidenced
against the actual source, not just the rubric's hard-ban list.

- ~~**The exact same hero shell is copy-pasted across 6 of 8 verticals.**~~ Fixed in PR #34: `ToolHero` (`center` / `left` layouts) replaces the pasted bands; InsureCheck and WhatETF keep their own heroes.
- ~~**A single shared `TrustBadges` component renders an identical 4-pill trust row under every hero**~~ Fixed in PR #34: each tool lists only its own claims; the shared 'Zero data collected / Free, forever' pair is `TRUST_COMMON`, defined once.
- ~~**Duplicate CTA copy template.**~~ Fixed in the 2026-11-26 design-polish PR: WhatETF's hero CTA is "Start the 3 questions", InsureCheck's is "Score my cover in 3 minutes".
- ~~**~380 visible em-dashes in rendered copy.**~~ Fixed in the 2026-11-26 design-polish PR: every em-dash in rendered copy (pages, components, `lib` message strings, metadata titles) was rewritten sentence by sentence. Brand titles use `·` as the separator. What's left is comments, the `OgCard` trim regex, lone `—` empty-value placeholders, and test names.
- ~~**`etf`'s "what you'll get" section is a literal 3-equal-column feature-card row.**~~ Fixed in the 2026-11-26 design-polish PR: replaced with a ruled "Why these funds" list (heading column plus three rows, each led by a figure: 15% / Monthly / $0).

Not flagged: no AI-purple gradients, no marquees, no Fraunces/Instrument
Serif — the Clay & Cream palette and Space Grotesk/Inter/JetBrains Mono
stack are genuinely distinctive, not defaults. The issue is structural
templating (hero/CTA/badge-row) and copy voice (em-dashes), not the
visual design system itself.

Fixing the hero/badge-row pattern means designing distinct anatomy per
vertical (or at least 2-3 hero shapes to rotate through) and is a real
design pass, not a quick edit — same caliber of change as MyLedger's
form restructure above. Fixing the em-dashes is mechanical but touches
copy voice across the whole site and shouldn't happen without a look at
the rewritten sentences.

## Impeccable critique (2026-09-10)

Ran the detector-rule categories from
[pbakaus/impeccable](https://github.com/pbakaus/impeccable) against the
same 8 verticals — the cleanest of the three reviews. Everything it
checks for (AI-slop markers, side-tab borders, nested cards, gray text
on colored backgrounds, skipped heading hierarchy, line length, cramped
padding, small touch targets) came back clean: either never present, or
already fixed by PR #11's touch-target work. One item, logged rather
than acted on:

- **Decided 2026-11-26: keep Inter.** Inter is named in Impeccable's own "overused font" list (with
  Arial and system defaults), and it's `nat does the math`'s body font
  in the Space Grotesk (display) / Inter (body) / JetBrains Mono
  (numerics) stack. Not treating this as a defect — it's a deliberate,
  well-executed choice (real variable font-face, not a fallback), and
  Impeccable's own bias runs toward its own house aesthetic rather than
  a universal rule. Swapping the body font would be a brand decision,
  not a bug fix — noted here only so it's not re-discovered as "new."

## From earlier code review (2026-09-06)

- `.github/workflows/refresh-data.yml` no longer opens PRs or uses
  `gh pr merge --admin` (Actions is not permitted to create PRs in this
  repo, which stopped the job before the COE refresh). It now commits
  `public/data/cars.json` and `public/data/coe-history.json` straight to
  `main`, after in-job lint/test/build. **Requirement:** if `main`
  requires PRs or status checks, a repo admin must add GitHub Actions to
  the bypass list (Settings > Rules/Branches > main), or the weekly run
  fails red with a titled error, a step summary and the refreshed file as
  an artifact (the COE refresh still runs). Pushes made with
  `GITHUB_TOKEN` do not trigger `ci.yml`, so the job's own checks are the
  gate. Classic branch protection is not visible to the default token,
  so the push result is the authoritative check.

## Performance, maintainability & Capacity-module UX audit (2026-09-30)

Ran a fresh whole-app pass across three lenses at the user's request:
performance, code-quality/maintainability, and design/UX gaps the
earlier three audits (2026-09-08/09/10, above) couldn't have caught
because MyLedger's Capacity module (the FlowState-into-MyLedger merge,
PRs #21-#23) postdates all of them.

**Performance** — the calc-heavy paths already have the memoization an
audit would normally flag as missing: `/ledger`'s `recompute` is
debounced 150ms and keyed-cached (`src/app/ledger/page.tsx`), and
`Sankey.js`'s `buildLayout` is `useMemo`'d on `flow`. `loadMyNumbers()`
is called often across the codebase but only ever once per mount
effect, never per-render or per-keystroke. No confident, material
performance finding survived verification — noted here so this doesn't
get re-audited from scratch next time.

**Maintainability**

- ~~**Seven near-identical `save<Module>Numbers` functions in `src/lib/shared/profile.ts` (lines 395-536) duplicate the same read-merge-write skeleton.**~~ Fixed in PR #33: `MODULE_SCHEMA` + `saveModule` / `clearModule`; the old names remain as deprecated one-line wrappers.
- ~~**`src/app/drive/renew-or-replace/page.tsx` (511 lines) defines 9 local presentational components inline**~~ Mostly fixed in PR #34: its form fields (money inputs, sliders, brand selects) now come from `components/shared/inputs.tsx`. The page's own layout pieces (Card, Label, Hint, SectionTitle) remain local.

**Design/UX — Capacity module** (new since the last UI/UX audit, so
never checked for the same contrast/touch-target/mobile-reflow class of
defect that audit found and fixed elsewhere):

- ~~**The lumpy-items row uses a fixed 5-column grid with no mobile breakpoint**~~ Fixed earlier: below 480px each lumpy item stacks into its own card (`.ledger-lumpy-row` in `globals.css`).
- ~~**The lumpy-item remove button is under the touch-target floor.**~~ Fixed earlier: the remove button is now 44×44px (`minWidth`/`minHeight: 44`).

No other Capacity-module regression found: contrast pairings all route
through the shared `C.*` tokens the light/dark audit already covers,
every other grid in the module uses the safe `auto-fit` pattern, and the
collapsed-section toggle on `/ledger` doesn't introduce a new
interactive pattern outside what PR #11 already audited.

## Rates accuracy follow-ups (2026-10-18)

All items below were verified against CPF Board and LTA sources and fixed
on 2026-11-26; see `docs/statutory-sources.md` "Resolved discrepancies".

Found while fixing PARF, EEAI, the 55–65 CPF rates and the SRS age (see
`docs/statutory-sources.md` "Resolved discrepancies"). These rest on
third-party calculators whose figures reconcile arithmetically with CPF's
published totals, not on the CPF Board allocation PDF itself (`cpf.gov.sg`
wasn't reachable from the session), so verify against the official table
before changing a value. Once verified, a wrong value belongs under *Open
discrepancies* in the register, which fails CI until it is fixed.

- ~~**`CPF_CONTRIBUTION_TABLE` has one "0–55" band using the under-35 split (OA 23 / SA 6 / MA 8).**~~ Fixed in the 2026-11-26 rates + mobile PR: verified against CPF Board's allocation table and split into ≤35 / 35–45 / 45–50 / 50–55 in `CPF_RATE_SCHEDULE`.
- ~~**The 65–70 band allocates OA 3.5 / SA 2.5 / MA 10.5.**~~ Fixed in the 2026-11-26 rates + mobile PR: now OA 1 / RA 5 / MA 10.5.
- ~~**CPF senior-worker rates step up again on 1 Jan 2027**~~ Fixed in the 2026-11-26 rates + mobile PR: `CPF_RATE_SCHEDULE` is date-aware and holds the 2027 rates, which apply automatically. The same PR also corrected TaxWise's 55–65 employee shares (were the 2025 rates).
- ~~**EEAI cap for older EVs.**~~ Fixed in the 2026-11-26 rates + mobile PR: `EEAI_CAPS` by registration date (S$20k 2021–23, S$15k 2024–25, S$7.5k 2026).
- ~~**VES bands were revised for 2026–27 (hybrids lose rebates, only EVs get them).**~~ Fixed in the 2026-11-26 rates + mobile PR: verified against OneMotoring; `VES_SCHEDULE` holds 2026 and 2027 amounts by date, VES is derived from each car's band, and seven C2/C3 cars with stale surcharges were corrected.

## Whole-site audit (2026-12-12)

Crawled every page in light and dark at 390px and 1280px, with an empty and
a populated profile, running axe-core (WCAG 2.x A/AA), layout-overflow,
console-error and tap-target checks, then fixed what it found. The checks
now run in CI (`e2e/a11y.spec.js`, `theme-contrast.test.ts`,
`check-deploy-size.mjs`; see `docs/architecture.md`).

Fixed in that PR:

- Vercel Functions Storage: ~1.7 GB of function files per deployment, from
  `sharp` and the social-card renderer traced into every page. Now ~120 MB.
- WhatETF's "Generate My Portfolio" button was hidden behind the mobile tab
  bar (the sticky bar and the tab bar were both `bottom: 0`).
- `/retire` scrolled sideways on a phone once a HouseMuch sale was saved
  (the banner's button row could not wrap).
- Hydration error on `/drive/coe-explained` (a space lost in one bundle).
- ~115 colour-contrast failures across ~50 pages: muted/faint text on tinted
  cards, the footer build stamp (2.2:1), hero eyebrows, light-mode cards
  using dark-theme hex (ETF withholding-tax cards were 1.4:1), white label on
  the dark-theme accent button.
- Unlabelled sliders, no page heading on `/insure/check`, scrollable tables
  and charts with no keyboard access.

Fixed in the follow-up PR:

- **Tap targets.** Phone controls are now at least 44px tall and 36px wide
  (`--tap-min` in `globals.css`; inline links in running text are exempt).
  `e2e/a11y.spec.js` fails on any shortfall.
- **Results screens.** HouseMuch, RetireWell, DriveReady, Renew or Replace,
  MyLedger and TaxWise results are driven by scripted flows
  (`e2e/results-screens.js`) and swept like every other page.
- WhatETF and the `/lab` avatar experiment were retired (see below).

Still open:

- **Vercel dashboard.** The code fix stops new deployments from being heavy;
  the storage already used drops only when old deployments are deleted
  there (or a retention policy expires them).

## WhatETF and avatar retired (2026-12-13)

WhatETF (`/etf/*`) and the `/lab` avatar and world pages were removed, along
with the `three` dependency. Old `/etf/*` URLs answer `410 Gone` with a short
message page. Profile schema is now v8: saved WhatETF figures are dropped on
upgrade (not folded into RetireWell, which rewrites its own balance), so
MyLedger net worth no longer includes them. The service-worker cache is
`ndtm-v3` so stale cached `/etf` pages are cleared.

## Since the retirement of WhatETF (2026-12-14 to 2026-12-18)

Shipped: `/me/summary` printable one-page summary; `thin-runway`,
`car-flat-vs-effective` and `home-equity` dashboard insights;
`/house/afford` ("how much can I buy", with tenure and rate what-if tables
and a link from the sale calculator that carries the proceeds over); Vercel
builds skipped for `claude/*` branches (`ignoreCommand` in `vercel.json`).

Still open:

- ~~**Lending assumptions in `/house/afford` are unverified.**~~ Checked against MAS and HDB on 2027-01-01 and recorded under `LENDING_RULES_AS_OF`: MSR 30%, stress floors 4% (bank) and 3% (HDB), LTV 75% for HDB loans too (cut from 80% in Aug 2024), 5% minimum cash. TDSR no longer applies to HDB loans.
- ~~**Age/tenure-based LTV**~~ Added with the check above: the 55% / 10% limits past 30 years (25 for HDB flats) or age 65, the 45% / 35% limits for a second or third loan, and HDB's 25-year and age-65 tenure caps.
- ~~**HDB grants**~~ `/house/afford` counts the Enhanced, Family and Proximity grants for first-timer couples and families when the buyer adds them (`src/lib/house/grants.ts`). Singles aged 35 or older are covered too; the half grants for mixed first-timer and second-timer couples are not modelled.
- ~~**Dashboard tile for affordability**~~ MyLedger now saves its cash savings (`flow.liquidSavings`), `/house/afford` prefills cash from it, and the `home-ceiling` insight shows a rough ceiling on the home. It still rests on the unverified lending defaults above, and says so; a full tile can follow once they are confirmed.
- ~~**Results coverage** for DriveReady's compare view and MyLedger's Sankey.~~ Added to `e2e/results-screens.js` (2026-12-19); the compare view's slot A total was invisible in dark mode and is fixed.
- ~~**Shareable image for individual calculators.**~~ `/me/summary` and every calculator's result (TaxWise, RetireWell, HouseMuch sale and affordability, DriveReady, MyLedger's capacity result, and InsureCheck from its share sheet) have "Save as image" (`SaveResultImage`, `src/lib/shared/resultImage.ts`). DriveReady's compare view, Renew or Replace and MyLedger's scenario comparison are covered too, so every results screen has it.
- **Vercel dashboard:** delete old deployments; the code fix only stops new
  ones being heavy.

## Ease-of-use pass (2026-12-30)

Shipped: Renew or Replace and Home budget are listed as calculators in their
own right (`also` in `src/lib/shared/tools.ts`, read through `CALCULATORS`);
MyLedger's net worth and TDSR match the home page; 12px text floor; 16px
form fields.

Still open:

- ~~**DriveReady guesses the COE category from OMV.**~~ Fixed: `coe` in
  `public/data/cars.json` is the real category, refreshed from LTA's price list.
- **Some catalogue cars take the price of a different model.** `MATCH_TERMS` in
  `src/lib/drive/lta-parse.ts` maps, for example, the Jimny to "Suzuki Vitara
  Hybrid" and the 116 to "BMW 118i". Their names need to follow the row that
  sets the price.

## New-year pass (2027-01-01)

Shipped (#80 to #88 and this PR): MAS and HDB lending limits, HDB grants
(families and singles) and HDB's loan income ceiling on `/house/afford`;
CPF LIFE estimated, counted in RetireWell's verdict and MyLedger's planner,
with a start age from 65 to 70; the Retirement Account formed at 55;
retirement age, plan-until age and spending shared between RetireWell and
MyLedger; upfront car taxes registered and the COE explainer fed from the
catalogue; 2026 list prices moved to 2027's VES and EEAI; the visual check
repaired and its baselines regenerated.

Still open:

- **Half grants for a first-timer and second-timer couple** are not
  modelled. CPF Board says only that the Enhanced grant's income ceiling is
  halved (S$4,500); HDB's own grant pages render in the browser only, so
  the amounts weren't confirmed from a primary source.
- **Catalogue prices carry the COE of the month they were quoted.** The
  VES and EEAI part is now moved to today; the COE part is not, because
  the catalogue doesn't record which bidding each price used. A dealer
  quote typed in the car picker replaces both.
- **CPF LIFE's Basic and Escalating plans** aren't modelled; RetireWell
  uses the Standard Plan only.
