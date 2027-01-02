// src/lib/drive/carCatalog.ts
//
// Maps between the `cars` Postgres table (snake_case columns, see
// supabase/migrations/0001_reference_data.sql) and the app's existing car
// object shape (camelCase, historically read straight from
// public/data/cars.json). Kept in one place so the API route
// (src/app/drive/api/car-catalog/route.ts) and the refresh script
// (scripts/refresh-cars.mjs) can't drift into two different ideas of what
// a "car" looks like.
//
// Deliberately does NOT map coe/loanCap. loanCap is derived from omv by
// withCategoryAndLoan() in calc.ts, and the COE category has no column: the
// API route adds it from cars.json by id.

export function dbRowToCar(row: Record<string, any>) {
  const car: Record<string, any> = {
    id: row.id,
    name: row.name,
    short: row.short,
    type: row.type,
    price: row.price,
    omv: row.omv,
    rateTier: row.rate_tier,
    top5: row.top5,
    rank: row.rank ?? undefined,
    desc: row.description ?? undefined,
    ves: row.ves ?? 0,
    vesBand: row.ves_band ?? undefined,
  }
  if (row.subtotal_ex_coe != null) car.subtotalExCOE = row.subtotal_ex_coe
  return car
}

/**
 * The catalogue from the table's rows and the bundled cars.json. The bundled
 * file says which car each id is (the table has no column for the COE category
 * or the month a price was quoted for, and its names only follow cars.json
 * after the next refresh) and adds cars the table doesn't have yet. A row's
 * price is used only when it was written after the file, so a price corrected
 * in the file isn't hidden behind the old one until then.
 */
export function mergeCatalog(rows: Array<Record<string, any>>, bundled: Array<Record<string, any>>, bundledOn: string): Array<Record<string, any>> {
  const byId = new Map(bundled.map((c) => [c.id, c]))
  const seen = new Set(rows.map((r) => r.id))
  const cars = rows.map((row) => {
    const car = dbRowToCar(row)
    const own = byId.get(row.id)
    if (!own) return car
    if (!(String(row.updated_at ?? '').slice(0, 10) > bundledOn)) return own
    const { name, short, type, vesBand, coe, pricedFor } = own
    return { ...car, name, short, type, vesBand, coe, pricedFor }
  })
  return [...cars, ...bundled.filter((c) => !seen.has(c.id))]
}

export function carToDbRow(car: Record<string, any>) {
  return {
    id: car.id,
    name: car.name,
    short: car.short,
    type: car.type,
    price: car.price,
    omv: car.omv,
    rate_tier: car.rateTier,
    top5: !!car.top5,
    rank: car.rank ?? null,
    description: car.desc ?? null,
    ves: car.ves ?? 0,
    ves_band: car.vesBand ?? null,
    subtotal_ex_coe: car.subtotalExCOE ?? null,
  }
}
