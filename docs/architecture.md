# Architecture

How the six verticals share one app. Companion to the top-level
`README.md`.

## The shell

One root layout (`src/app/layout.tsx`) sets the permanent dark theme
(`data-theme` on `<html>`), loads the self-hosted fonts, and provides the
title template (`%s · nat does the math`). The home page (`src/app/page.tsx`)
renders one card per tool from the tool registry.

## The tool registry

`src/lib/shared/tools.ts` is the only list of tools. Each entry is plain
data (`id`, `name`, `label`, `eyebrow`, `route`, `mathRoute`, `desc`,
`disclaimer`, extra `sitemap` routes); icons are drawn by
`src/components/shared/ToolIcon.tsx`, keyed by `id`. The home page, the
header's tool switcher (`getToolByPath`), the footer's the-math links and
disclaimers, and `sitemap.js` (`sitemapRoutes()`) all read it, and
`tools.test.ts` fails if one of those files hard-codes a tool route
again. Adding a vertical starts with a registry entry.

`src/components/shared/ShellHeader.tsx` is the one header for every page:
the `ndtm` wordmark, a tool switcher (shown only on a tool route), the
`ProfileSwitcher`, and an optional context row a page passes props for
(back link, title, step count, "the math" link). `src/components/shared/Footer.tsx`
is the one footer: wordmark, blurb, "the math" links, and a per-vertical
regulatory disclaimer from the registry entry matching the pathname. The footer also shows the
build stamp (`NEXT_PUBLIC_APP_VERSION` / `_BUILD_SHA` / `_BUILD_TIME`,
injected by `next.config.mjs`).

Each vertical's route tree is wrapped in a `.v-<tool>` container div (in
its `layout`) — a leftover from when each tool had an independent
palette. All verticals now read the same tokens from `src/app/globals.css`.

## Per-vertical module layout (canonical)

Every vertical follows this shape. Divergences are drift to be aligned,
not intentional variation.

```
src/app/<tool>/
  page.tsx           'use client' — the tool's screen(s)
  layout.ts(x)       route metadata export (title, description, openGraph);
                     wraps children in <div className="v-<tool>">
  <tool>.css         animations / utility classes with no shared-token home
  the-math/page.tsx  the methodology page (see "the math convention")
  <sub-route>/       optional (drive/api, drive/renew-or-replace…)

src/components/<tool>/
  <Feature>.tsx      presentational components for this tool
  ui.tsx             optional: primitives only this tool uses (form fields
                     come from src/components/shared/inputs.tsx)

src/lib/<tool>/
  calc.ts            the pure calculation engine — no React, no fetch
  calc.test.ts       node --test coverage for calc.ts
  theme.js           only when the vertical has tokens of its own (drive:
                     RATE_TIERS, brandTier); otherwise import C from
                     src/lib/shared/theme.ts directly
```

All six verticals now match this shape (`insure/calc.ts`, `drive/calc.ts`;
MyLedger's Capacity engine, formerly FlowState, is
`src/lib/ledger/capacity/calc.ts`).

## Shared engine core

- `src/lib/shared/money.ts`: `SGD`, `SGDCompact`, `parseMoney` (0 for
  empty) and `parseMoneyOrNull` (rounded, null for empty; DriveReady's
  convention). `theme.js` files hold design tokens only.
- `src/lib/shared/loan.ts`: `monthlyPayment`, `balanceAfter`,
  `interestPaid` (reducing-balance) and `fvAnnuityFactor`. HouseMuch,
  MyLedger and RetireWell use it; `loan.test.js` pins it to the formulas
  it replaced. Car loans are flat-rate and stay in `drive/calc.ts`.
- `src/lib/shared/tieredTax.ts`, `jointShare.js`, `freshness.js` as before.

## The "My Numbers" store

`src/lib/shared/profile.ts` is a `localStorage`-only store (key
`ndtm_my_numbers_v1`) that lets tools hand figures to each other and to
MyLedger, so a number typed in one tool is not re-typed in another. Never
sent to a server.

- **Shape.** A wrapper `{ schemaVersion, activeProfileId, profiles: [...] }`.
  Each profile is `{ id, name, createdAt, updatedAt, data }` where `data`
  is the per-module slot set: `house`, `drive`, `retire`, `insure`, `tax`,
  `flow` (MyLedger's Capacity module), `ledger`, `insureHistory`.
  Up to `MAX_PROFILES` (3) named profiles.
- **Schema history.** The inner `data.version` has migrated v1 → v8 in
  place (`migrateV1`…`migrateV7`, table-driven): v1 carried one-shot snapshot fields for
  the RetireWell prefill; v2 added fuller per-module state for MyLedger's
  net-worth/TDSR math; v3 added `insure`/`tax`; v4 added `etf` (dropped again in v8); v5 added
  `flow`; v6 added `ledger`; v7 added `insureHistory`, adopting each
  profile's legacy `iga_score_history[:profileId]` key (removed only after
  the store write lands) so export/import carries score history; v8 dropped `etf` (WhatETF was
  retired; its saved figures are discarded, not folded into RetireWell). A browser that has never seen profiles has
  its old flat payload migrated into one profile named "My Numbers".
- **API.** `MODULE_SCHEMA` declares each synced slot's fields and their
  coercion; `saveModule(tool, values)` / `clearModule(slot)` /
  `loadSlot` / `writeSlot` operate on the active profile (the old
  `save<Module>Numbers` / `clear<Module>Numbers` names remain as
  deprecated wrappers); `listProfiles` / `createProfile` /
  `renameProfile` / `deleteProfile` / `clearActiveProfile` / `setActiveProfile` manage the set;
  `saveToolInputs` / `loadToolInputs` persist a tool's raw form state.
- **Switching.** `src/components/shared/ProfileSwitcher.tsx` (in the shell
  header) changes the active profile and reloads the page so every tool
  re-reads on mount. It is keyboard-operable — Escape closes the menu and
  returns focus to the trigger.

## The super app layer

- **Dashboard** (`components/shared/dashboard/HomeDashboard.tsx`) reads the
  raw store string through `useSyncExternalStore` (`readStoreSnapshot` +
  `subscribeToNumbers`), so it re-renders only on a real change and never
  flashes the empty state for a returning user. Tiles come from
  `lib/ledger/summary.ts`, which calls MyLedger's own engine, so `/` and
  `/ledger` cannot disagree.
- **Insights** (`lib/shared/insights.ts`): rules of
  `{ applies, build, priority }`; at most three shown. Copy is
  arithmetic, never advice (enforced by `insights.test.js`).
- **Onboarding** (`lib/shared/onboarding.ts`): `planOnboarding(answers,
  existing)` is pure and returns `MODULE_SCHEMA` writes, slots to clear and
  tool form inputs; `/start` applies it. A form field is updated only when
  it is empty or still shows the previous answer, so a different value typed
  in a tool survives. "No" to a home or car, or an emptied field, removes it.
- **Owned cars** (`lib/drive/owned.ts`): a DriveReady result reaches the
  `drive` slot only when the user presses "Add to my numbers" (`source:
  'mine'`). `source: 'auto'` marks cars saved by the old automatic hand-off;
  the dashboard asks about those once.
- **Cash and CPF**: `flow.liquidSavings` counts towards net worth. The part of
  a mortgage paid from OA (`house.cpfServicing`, else `flow.housingCpf`) is
  left out of "Free to invest" and drawn from OA in MyLedger's projection;
  TDSR and MSR use the full instalment.
- **Transfer** (`lib/shared/transfer.ts`): store → compact JSON →
  `deflate-raw` (`CompressionStream`) → base64url in `/import#v1.…`.
  Falls back to the active profile alone past `QR_MAX_URL_CHARS`. Import
  uses `importProfiles`, the same validation path as a backup file.
- **Share links** (`lib/shared/share.ts`): per-tool whitelists of short
  query params; values must be plain decimals or known enum values.
- **SEO**: `lib/shared/structuredData.ts` (WebApplication, TechArticle,
  BreadcrumbList from the registry) rendered by `components/shared/JsonLd.tsx`
  in layouts; `components/shared/OgCard.tsx` draws each tool's
  `opengraph-image`.

## Money town and the Kopi converter

Two optional extras. Neither sits between a visitor and an answer.

- **Money town** (`/town`): `lib/town/model.ts` (pure, tested) turns the
  active profile into building heights and captions through MyLedger's
  engine; `components/town/stage.ts` draws them with three.js from shapes in
  code. Only `TownView` loads the stage, with `import()`. `three` is only
  ever imported by a `stage.ts` and by `components/stage3d/`, never by a page
  (e2e tests check the home page and a RetireWell answer don't download it). The canvas is decoration: the list beside it carries every
  fact, and is all that shows without WebGL. Drawing stops while the scene is
  off screen or the tab is hidden; with reduced motion it draws only when
  something changes.
- **Kopi converter** (`components/shared/KopiConverter.tsx`): pass
  `ResultHero` an `amount` to offer it. Prices are in `lib/shared/kopi.ts`,
  for scale only; no engine reads them.

## Future You and the penalty kick

Two more optional extras, sharing one 3D figure. They follow Money town's
rules: closed or on their own page, read-only, said in words as well as
drawn, and loaded with `import()` only when opened.

- `components/stage3d/`: `kit.ts` (renderer, lights, draw loop, clean-up)
  and `person.ts` (the figure: poses, clothes, looks, ageing). The chosen
  look is `lib/shared/look.ts`, in its own browser key; it is not part of a
  profile, a backup or a transfer link.
- **Future You** (`components/future/`): `lib/future/model.ts` reads
  `calcRetirement`'s result and picks the scene for an age. It computes no
  money of its own, so it can't disagree with the verdict above it.
- **Penalty kick** (`/penalty`): `lib/penalty/model.ts` places the ball by
  progress to the net worth goal and decides each shot; the stage reads the
  swipe and plays it back. Three buttons do the same as a swipe. While
  numbers are hidden the ball goes to a practice spot, because its place
  would give the progress away.

## The "math" convention

Every vertical has a `/<tool>/the-math` page that walks through its
formulas and names its sources. In the tools themselves, `ExploreSection`
(a terminal-style `[ + ]` / `[ − ]` collapsible) shows the working for a
result inline. Statutory numbers cited on these pages trace back to
`docs/statutory-sources.md`.

## DriveReady data pipeline

DriveReady has one genuinely live feed (COE premiums) and one weekly-refreshed
one (car prices) — not two live feeds, which is a deliberate change from an
earlier version of this pipeline (see below).

- `src/app/drive/api/coe/route.ts` fetches COE premiums live, per request,
  from [data.gov.sg](https://data.gov.sg/)'s mirror of LTA's COE Bidding
  Results dataset (keyless).
- `src/app/drive/api/car-catalog/route.ts` serves car prices/OMV from the
  `cars` Supabase table when configured, else the bundled
  `public/data/cars.json` snapshot — never a live per-request fetch. An
  earlier version of this route (`src/app/drive/api/cars/route.js`, since
  deleted) fetched LTA's Car Cost Update PDF fresh on every visitor
  request; `onemotoring.lta.gov.sg` reliably blocked that traffic (no
  browser-like headers, a shared serverless IP range) and it never
  actually worked in production. `/drive/data-status` reports the
  catalog's source and freshness (`updatedAt`) rather than a live/dead
  verdict for this feed.
- `src/lib/drive/lta-parse.ts` holds the pure parsing (`extractPdfText`,
  `parseLTARows`, `matchToId`, `buildPriceMaps`, `isLowCoverage`,
  `getPdfNumbers`), covered by `lta-parse.test.js` against a committed
  synthetic `/FlateDecode` fixture in `src/lib/drive/__fixtures__/`. It
  needs `node:zlib` for `/FlateDecode` inflation, which is why it can
  only run from `scripts/refresh-cars.mjs` (plain Node, via GitHub
  Actions) rather than an edge runtime route.
- `scripts/refresh-cars.mjs` and `scripts/refresh-coe-history.mjs`, run
  weekly by `.github/workflows/refresh-data.yml`, open a PR against
  `public/data/*.json` when the parse passes its coverage sanity check
  and there's an actual diff, and that PR **auto-merges** once CI passes
  (`gh pr merge --auto --squash`) — so `cars.json` stays at most about a
  week stale without needing a human to review and merge it. Both
  scripts optionally dual-write to a Supabase mirror when
  `SUPABASE_URL` + `SUPABASE_SERVICE_ROLE_KEY` are set (CI secrets only;
  `src/lib/shared/supabase.ts` reads `SUPABASE_ANON_KEY` for the
  browser-side read path).

## Design tokens

`src/app/globals.css` is the source of truth for the `--color-*` /
`--font-*` custom properties and the box-sizing reset, the
`prefers-reduced-motion` guard, and the shared `fadeUp` / `spin`
keyframes. `src/lib/shared/theme.ts` mirrors the palette as a literal-hex
`C` object plus `SGD` and `parseMoney` helpers, because components build
alpha-transparent variants by concatenating a hex suffix (`${C.accent}44`),
which `var()` cannot do.

**Brand history:** the app was formerly "Coah". All brand identifiers and
strings have since been renamed to "ndtm" / "nat does the math". The last
leftover, the `--l-*` CSS custom-property prefix, was retired on
2026-11-27: each theme block now defines the `--color-*` / `--font-*`
tokens directly, and `kit-guard.test.ts` fails if `--l-` comes back.

## CI

`.github/workflows/ci.yml` runs on every push and PR:

- `unit` — `npm ci`, `npm run lint`, `npm test`
- `build` — `npm run build`, then `npm run check:size` (needs `unit`);
  see "Deployment size" below
- `e2e` — Playwright browser install (cached) then `npm run test:e2e`
  (page smoke, keyboard path, the accessibility sweep below; needs `unit`)

`workflow_dispatch` additionally regenerates the `visual` project's
screenshot baselines on the runner image. Branch protection should
require `unit` and `build`.

## Accessibility guards

Three layers, because each catches what the others cannot:

- `src/lib/shared/theme-contrast.test.ts` (unit, instant) parses the real
  `globals.css`. It asserts `theme.ts` mirrors the CSS tokens, every text
  token reaches 4.5:1 on **every** background token including the tinted
  card backgrounds, a primary button's label reads on the accent fill, and
  form-control outlines reach 3:1. Change a colour token and this tells you
  which pairing you broke.
- `e2e/a11y.spec.js` (browser) visits every sitemap page plus `/start`,
  `/me`, `/me/history`, `/import`, `/drive/data-status` and a finished InsureCheck result,
  in light and dark at desktop and phone width, **with a populated profile**
  (the dashboard and cross-tool banners only exist once numbers are saved).
  Each visit must have no uncaught browser error (a hydration mismatch is
  one), no sideways scroll on a phone, an `<h1>`, and zero axe-core WCAG
  2.x A/AA violations. It also asserts the portfolio call-to-action is not
  covered by the mobile tab bar.
- Colours that bypass the tokens (a hard-coded `#fff` on the accent button,
  dark-theme hex copied onto a light card) are what the browser sweep is for.
  Use `var(--color-*)` tokens in new work: they follow the theme.

Anything pinned to the bottom edge on a phone must sit above the tab bar:
position it with `bottom: var(--tabbar-offset)` (0 wherever the tab bar is
not shown). Nothing uses it today beyond the page's own bottom padding;
it is there for the next sticky call-to-action.

JSX quirk worth knowing: the server and client bundles disagreed about the
space in `<strong>Label:</strong> text &gt; more…` (multi-line text containing
an HTML entity after an inline tag), which surfaced as a hydration error on
`/drive/coe-explained`. Write `{' '}` after the closing tag when a line
combines those; the browser sweep will flag it if it recurs.

## Deployment size

Vercel stores the files each route's function needs, per deployment, and
counts them against the plan's "Functions Storage" allowance. `next build`
lists those files in one `*.nft.json` per route entry under `.next/server`.

In Nov 2026 every entry carried ~40 MB: `sharp`'s native libvips (glibc and
musl builds, ~34 MB) plus the social-card renderer (`@vercel/og`, ~3 MB).
With the social-image routes spread across every tool, all ~42 page entries
inherited them: **1.7 GB per deployment** against a 10 GB allowance, so a
handful of pushes exhausted it. Nothing in the app uses either one on the
server: there is no `next/image`, and `next/og` renders with satori and
resvg, not sharp.

`outputFileTracingExcludes` in `next.config.mjs` drops `sharp` and `@img`
from every entry and `@vercel/og` from *page* entries (`/**/page`); the
social-image routes (`/**/route`) keep the renderer. Result: 1.7 GB to
~120 MB, and the largest entry went from 40 MB to 4.9 MB. The social images
are still generated from `OgCard` and the tool registry, so they follow copy
changes with no extra step.

`npm run check:size` (`scripts/check-deploy-size.mjs`, tested in
`src/lib/shared/deploy-size.test.ts`) fails the CI build job if any entry
traces more than 12 MB, the total passes 300 MB, or `sharp` / `@img` appear
in any trace. If it trips: find which new import pulled the weight in
(a server-side `three`, `sharp`, a large data file read with `fs`), rather
than raising the budget.

Deleting old deployments in the Vercel dashboard is what frees storage
already used; this only stops each new one from costing 14x as much.

`vercel.json` also sets an `ignoreCommand` so pushes to `claude/*` branches
do not trigger a Vercel build at all (no preview deployment, no storage).
CI (build, unit, e2e, visual) still runs on them. Remove the command if you
want previews of those branches.

## TypeScript

The whole of `src` is TypeScript under `strict` (2026-11-27/28).
`src/lib` is typed from its JSDoc; `src/app` and `src/components` were
converted with every component's props listed (`{ name?: any; … }`), so
TypeScript catches a misspelt or unknown prop even where the value type
is still `any`. Tightening those `any`s is incremental work, file by file.
`npm run typecheck` runs in CI, and the unit tests run as `.ts` through
Node's built-in type stripping.


## React Compiler and zero-argument store reads

The React Compiler is on. It treats a call with no arguments, such as
`loadMyNumbers()`, as constant and may cache its first result even inside a
`useMemo` keyed on the store snapshot, so a save made in the same tab never
reaches the render (the net worth history point was the first thing to need
that). Components and hooks that re-read the store this way carry a
`'use no memo'` directive (`useHomeView`, the `/me/history` panel). Prefer
passing the snapshot into the reader when adding new ones.
