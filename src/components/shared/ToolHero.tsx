// src/components/shared/ToolHero.tsx
// The dark hero band at the top of a tool's landing page (super-app plan
// U6). Replaces five pasted copies (DriveReady, HouseMuch, RetireWell,
// TaxWise, MyLedger) that differed only in their copy.
//
// Two layouts, so the tools stop reading as one template:
// - 'center' (default): eyebrow, headline, italic lede and badges centred.
// - 'left': left-aligned in the content column, a larger headline and an
//   optional `aside` (a short "what you'll get" list or preview) beside it
//   on wide screens; it stacks under the copy on phones.
//
// On phones it shrinks to a headline and one line (globals.css), so the
// tool's first question is on the first screen.
//
// `badges` are the tool's own claims; the privacy/price pair every tool
// makes (TRUST_COMMON) is appended once here instead of repeated per page.

import TrustBadges from './TrustBadges'

export const TRUST_COMMON = ['Zero data collected', 'Free, forever']

export default function ToolHero({ eyebrow, title, lede, badges = [], layout = 'center', aside = null }: { eyebrow?: any; title?: any; lede?: any; badges?: any; layout?: any; aside?: any; }) {
  const items = [...badges, ...TRUST_COMMON]
  if (layout === 'left') {
    return (
      <div className="tool-hero tool-hero--left">
        <div className="tool-hero-inner">
          <div className="tool-hero-copy">
            <div className="tool-hero-eyebrow">{eyebrow}</div>
            <h1 className="tool-hero-title">{title}</h1>
            <p className="tool-hero-lede">{lede}</p>
            <div className="tool-hero-badges"><TrustBadges tone="dark" align="start" items={items} /></div>
          </div>
          {aside && <div className="tool-hero-aside">{aside}</div>}
        </div>
      </div>
    )
  }
  return (
    <div className="tool-hero">
      <div className="tool-hero-eyebrow">{eyebrow}</div>
      <h1 className="tool-hero-title">{title}</h1>
      <p className="tool-hero-lede">{lede}</p>
      <div className="tool-hero-badges"><TrustBadges tone="dark" items={items} /></div>
    </div>
  )
}
