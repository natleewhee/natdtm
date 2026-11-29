import ShellHeader from '@/components/shared/ShellHeader'
import HomeDashboard from '@/components/shared/dashboard/HomeDashboard'
import HomeTools from '@/components/shared/dashboard/HomeTools'

// The home page leads with the "Your money" snapshot, the site's main
// feature: a pitch and sample for new visitors, the real numbers and one
// next step for returning ones. The calculators sit underneath.
export default function HomePage() {
  return (
    <>
    <ShellHeader />
    <div className="shell-wrap" style={{ padding: '40px 24px 80px' }}>
      <HomeDashboard />
      <HomeTools />
    </div>
    </>
  )
}
