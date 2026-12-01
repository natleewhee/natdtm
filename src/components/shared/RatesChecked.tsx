import Link from 'next/link'
import { STATUTORY_AUDIT_DATE } from '@/lib/shared/audit'

// "30 Nov 2026". Formatted in UTC from a plain date so the server render and
// the browser always agree.
const formatted = new Date(`${STATUTORY_AUDIT_DATE}T00:00:00Z`).toLocaleDateString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })

/** Appended to a tool's compliance line: when the Singapore rates were last checked, and where the working is. */
export default function RatesChecked({ mathRoute }: { mathRoute: string }) {
  return (
    <span data-testid="rates-checked">
      Singapore rates checked {formatted} · <Link href={mathRoute} style={{ color: 'inherit', textDecoration: 'underline' }}>see the math</Link>
    </span>
  )
}
