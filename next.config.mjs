import { execSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const pkgVersion = JSON.parse(readFileSync(new URL('./package.json', import.meta.url))).version

// Resolve a short commit hash and build timestamp at build time, so the
// shared footer can show "last updated" without any runtime/server
// dependency. On Vercel, VERCEL_GIT_COMMIT_SHA is already set; locally we
// fall back to reading git directly. (Ported from sgwhatetf/next.config.mjs
// — the most complete of the three source configs — and now applied
// site-wide instead of per-app.)
function resolveCommitSha() {
  if (process.env.VERCEL_GIT_COMMIT_SHA) return process.env.VERCEL_GIT_COMMIT_SHA.slice(0, 7)
  try {
    return execSync('git rev-parse --short HEAD').toString().trim()
  } catch {
    return 'dev'
  }
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Vercel stores every route's traced files per deployment. Without this,
  // each of the ~50 page and image routes carried ~40 MB (1.7 GB in total):
  // ~34 MB of `sharp`'s native libvips (glibc and musl builds), which the
  // app never uses (it has no next/image, and next/og renders with satori and
  // resvg), plus 3 MB of the social-card renderer that only the *image*
  // routes need. Page entries end in `/page`, route handlers (including the
  // opengraph-image routes) in `/route`, so the og renderer is dropped from
  // pages only. Guarded by scripts/check-deploy-size.mjs (CI build job).
  // See docs/architecture.md, "Deployment size".
  outputFileTracingExcludes: {
    '/**': ['./node_modules/sharp/**', './node_modules/@img/**'],
    '/**/page': ['./node_modules/next/dist/compiled/@vercel/og/**'],
  },
  // React Compiler: memoizes components and hooks automatically, so no
  // hand-written useMemo/useCallback is needed for render performance.
  // Safe with the mutable theme object `C` (src/lib/shared/theme.js)
  // because ThemeBoot remounts the app subtree on a mode switch, which
  // drops every memo cache. eslint-plugin-react-hooks v7 (via
  // eslint-config-next) already lints the rules the compiler relies on.
  reactCompiler: true,
  env: {
    NEXT_PUBLIC_APP_VERSION: pkgVersion,
    NEXT_PUBLIC_BUILD_SHA: resolveCommitSha(),
    NEXT_PUBLIC_BUILD_TIME: new Date().toISOString(),
  },
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
          {
            // Self-only: every font/style asset is now self-hosted (see
            // src/app/globals.css), so — unlike the three source apps —
            // ndtm needs no fonts.googleapis.com / api.fontshare.com
            // allowances at all.
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              "font-src 'self'",
              "img-src 'self' data:",
              "connect-src 'self'",
            ].join('; '),
          },
        ],
      },
    ];
  },
};

export default nextConfig;
