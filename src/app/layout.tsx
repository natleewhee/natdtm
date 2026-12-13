import './globals.css'
import Footer from '@/components/shared/Footer'
import ThemeBoot from '@/components/shared/ThemeBoot'
import SWRegister from '@/components/shared/SWRegister'
import TabBar from '@/components/shared/TabBar'

export const metadata = {
  metadataBase: new URL('https://natdtm.vercel.app'),
  title: { default: 'nat does the math · Singapore financial decision calculators', template: '%s · nat does the math' },
  description: 'Free calculators for the big Singapore financial decisions: insurance adequacy, car affordability, house profit/loss, retirement and tax. Every number is shown, not just the verdict.',
  openGraph: {
    siteName: 'nat does the math',
    locale: 'en_SG',
    type: 'website',
  },
  appleWebApp: { capable: true, title: 'ndtm', statusBarStyle: 'black-translucent' },
  icons: {
    icon: '/icon.svg',
    apple: '/icons/apple-touch-icon.png',
  },
}

export const viewport = {
  themeColor: '#17120f',
  viewportFit: 'cover',
}

export default function RootLayout({ children }: { children?: any; }) {
  return (
    <html lang="en" data-theme="dark">
      <body>
        <ThemeBoot>
          <main>{children}</main>
          <Footer />
          <TabBar />
        </ThemeBoot>
        <SWRegister />
      </body>
    </html>
  )
}
