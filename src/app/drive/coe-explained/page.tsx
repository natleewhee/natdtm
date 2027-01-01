// /drive/coe-explained: the explainer is a client component; this server
// page hands it the demo cars from the bundled catalog (so the JSON is not
// shipped to the browser) and the date its tax figures are for, so the
// prerendered page and the browser agree on which year's VES applies.
import bundledCars from '../../../../public/data/cars.json'
import { pickDemoCars } from '@/lib/drive/coeDemo'
import { repriceForToday } from '@/lib/drive/calc'
import CoeExplainer from './CoeExplainer'

// Re-render daily so a new year's VES amounts show without a redeploy.
export const revalidate = 86400

export default function COEExplainerPage() {
  const today = new Date()
  const catalog = { ...bundledCars, cars: bundledCars.cars.map((c) => repriceForToday(c, today)) }
  return <CoeExplainer cars={pickDemoCars(catalog)} asOf={today.toISOString().slice(0, 10)} />
}
