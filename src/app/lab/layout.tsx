import type { ReactNode } from 'react'

// Internal demos: kept out of search results.
export const metadata = { robots: { index: false, follow: false } }

export default function LabLayout({ children }: { children: ReactNode }) {
  return children
}
