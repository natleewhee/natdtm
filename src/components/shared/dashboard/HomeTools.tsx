'use client'

// src/components/shared/dashboard/HomeTools.tsx
// The calculators under the home page's snapshot. A new visitor gets one
// card per decision ("Am I covered enough?"); someone who has set up
// their numbers already knows the tools, so they get a compact list and
// the snapshot above keeps the page's attention. The server renders the
// card version so every tool link is in the HTML.

import ToolIcon from '@/components/shared/ToolIcon'
import { CALCULATORS } from '@/lib/shared/tools'
import { useHomeView } from './HomeDashboard'

export default function HomeTools() {
  const view = useHomeView()
  const returning = !!view?.summary.hasData

  if (returning) {
    return (
      <section className="home-tools home-tools--compact" aria-labelledby="tools">
        <h2 className="home-tools-title home-tools-title--small" id="tools">All calculators</h2>
        <div className="home-tools-list">
          {CALCULATORS.map((t) => (
            <a key={t.route} href={t.route} className="home-tool-card home-tool-card--chip">
              <ToolIcon id={t.toolId} size={16} />
              {t.name}
            </a>
          ))}
        </div>
      </section>
    )
  }

  return (
    <section className="home-tools" aria-labelledby="tools">
      <h2 className="home-tools-title" id="tools">Or start with one decision</h2>
      <div className="home-tools-grid">
        {CALCULATORS.map((t) => (
          <a key={t.route} href={t.route} className="home-tool-card">
            <div className="home-tool-icon">
              <ToolIcon id={t.toolId} />
            </div>
            <p className="home-tool-question">{t.question}</p>
            <p className="home-tool-name">{t.name}</p>
            <p className="home-tool-desc">{t.desc}</p>
          </a>
        ))}
      </div>
    </section>
  )
}
