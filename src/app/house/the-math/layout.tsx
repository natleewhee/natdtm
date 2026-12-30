import JsonLd from '@/components/shared/JsonLd'
import { mathArticleLd } from '@/lib/shared/structuredData'

export const metadata = {
  title: 'The Math',
  description: 'How HouseMuch calculates true house profit/loss: mortgage amortization, CPF accrued interest, BSD, SSD, and the buying-next funds gap.',
}

export default function TheMathLayout({ children }: { children?: any; }) {
  return (
    <>
      <JsonLd data={mathArticleLd('house')} />
      {children}
    </>
  )
}
