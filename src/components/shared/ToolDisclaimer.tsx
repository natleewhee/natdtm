import type { ReactNode } from 'react'

/** The "educational only, not affiliated" strip under a tool's opening. */
export default function ToolDisclaimer({ children }: { children: ReactNode }) {
  return <p className="tool-disclaimer">{children}</p>
}
