// src/app/drive/api/car-catalog/route.ts
// Serves the car catalog (id, name, price, omv, ...) — the only source of
// car prices DriveReady uses. There is no live per-request LTA fetch
// layered on top of this (see the comment in src/lib/drive/endpoints.ts
// for why that was removed); prices are refreshed weekly by
// .github/workflows/refresh-data.yml + scripts/refresh-cars.mjs, which
// runs the LTA PDF parser server-side (from a GitHub Actions runner, not
// a request-time serverless function) and opens a PR that auto-merges
// once CI passes, so `updatedAt` below is at most about a week stale.
//
// Reads from the `cars` Postgres table (see
// supabase/migrations/0001_reference_data.sql) when Supabase is
// configured, and falls back to the bundled public/data/cars.json
// snapshot otherwise — the same "never let a data source outage break the
// calculator" pattern as /drive/api/coe (COE_FALLBACK constants).
// The bundled JSON is imported statically so it's available on both edge
// and Node runtimes without a filesystem read.

import { getSupabaseReadClient } from '@/lib/shared/supabase'
import { dbRowToCar } from '@/lib/drive/carCatalog'
import { repriceForToday } from '@/lib/drive/calc'
import bundledCars from '../../../../../public/data/cars.json'

export const runtime = 'edge'
export const revalidate = 3600

/** Latest of a list of ISO-ish timestamps, or `null` if none are usable. */
function latestOf(dates: any[]) {
  const valid = dates.filter(Boolean).map((d) => new Date(d)).filter((d) => !Number.isNaN(d.getTime()))
  if (valid.length === 0) return null
  return new Date(Math.max(...valid.map((d) => d.getTime()))).toISOString()
}

const bundledById = new Map<string, Record<string, any>>(bundledCars.cars.map((c: Record<string, any>) => [c.id, c]))

export async function GET() {
  const supabase = getSupabaseReadClient()

  if (!supabase) {
    return Response.json({
      source: 'bundled-json',
      detail: 'Supabase is not configured (SUPABASE_URL/SUPABASE_ANON_KEY missing). Serving the bundled snapshot.',
      cars: bundledCars.cars.map((c) => repriceForToday(c)),
      updatedAt: bundledCars._meta?.updated ?? null,
      checkedAt: new Date().toISOString(),
    })
  }

  const { data, error } = await supabase.from('cars').select('*')

  if (error) {
    console.error('car-catalog Supabase query failed:', error.message)
    return Response.json({
      source: 'bundled-json',
      detail: `Supabase query failed (${error.message}). Serving the bundled snapshot.`,
      cars: bundledCars.cars.map((c) => repriceForToday(c)),
      updatedAt: bundledCars._meta?.updated ?? null,
      checkedAt: new Date().toISOString(),
    })
  }

  if (!data || data.length === 0) {
    return Response.json({
      source: 'bundled-json',
      detail: 'Supabase returned zero cars. Table likely not seeded yet. Serving the bundled snapshot.',
      cars: bundledCars.cars.map((c) => repriceForToday(c)),
      updatedAt: bundledCars._meta?.updated ?? null,
      checkedAt: new Date().toISOString(),
    })
  }

  return Response.json({
    source: 'supabase',
    // The bundled snapshot says which car each id is: the table has no column
    // for the COE category or the month a price was quoted for, and its names
    // only follow cars.json after the next refresh. Prices come from the table.
    cars: data.map((row) => {
      const bundled = bundledById.get(row.id)
      const car = dbRowToCar(row)
      if (!bundled) return repriceForToday(car)
      const { name, short, type, vesBand, coe, pricedFor } = bundled
      return repriceForToday({ ...car, name, short, type, vesBand, coe, pricedFor })
    }),
    updatedAt: latestOf(data.map(row => row.updated_at)),
    checkedAt: new Date().toISOString(),
  })
}
