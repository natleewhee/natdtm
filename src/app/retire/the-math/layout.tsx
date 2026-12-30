import JsonLd from '@/components/shared/JsonLd'
import { mathArticleLd } from '@/lib/shared/structuredData'

export const metadata = {
  title: 'The Math',
  description: 'How RetireWell calculates retirement readiness: CPF contribution/interest tables, the safe-withdrawal-rate target, and the year-by-year depletion simulation.',
}

export default function TheMathLayout({ children }: { children?: any; }) {
  return (
    <>
      <JsonLd data={mathArticleLd('retire')} />
      {children}
    </>
  )
}
