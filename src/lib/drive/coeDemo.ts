// src/lib/drive/coeDemo.ts
// The five cars on /drive/coe-explained, taken from the car catalog so their
// OMV, price, emissions band and COE category stay in step with the weekly
// refresh instead of being typed into the page. Pure.

import { COE_FALLBACK, omvToLtv } from './calc.ts'

export const COE_DEMO_IDS = ['corolla', 'freed', 'sealion7', 'harrier', 'bmw320'] as const

export type DemoCar = {
  id: string, name: string, omv: number, rateTier: string, type: string,
  vesBand: string | null, ves: number, coe: string, tenure: number,
  /** Sticker price without the COE it already includes, so the slider can add COE back. */
  basePrice: number, loanCap: number,
}

/** Picks the demo cars from a catalog, in COE_DEMO_IDS order; ids not in it are skipped. */
export function pickDemoCars(catalog: any): DemoCar[] {
  const list: any[] = Array.isArray(catalog) ? catalog : (catalog?.cars ?? [])
  const valid = (c: any) => c && Number(c.omv) > 0 && Number(c.price) > 0
  let picked = COE_DEMO_IDS.map((id) => list.find((x) => x?.id === id)).filter(valid)
  // If a refresh ever drops all five, show the catalog's first cars rather than nothing.
  if (picked.length === 0) picked = list.filter(valid).slice(0, COE_DEMO_IDS.length)
  const out: DemoCar[] = []
  for (const c of picked) {
    const coe = c.coe === 'Cat A' ? 'Cat A' : 'Cat B'
    out.push({
      id: c.id, name: c.name, omv: Number(c.omv), rateTier: c.rateTier ?? 'ice', type: c.type ?? '',
      vesBand: c.vesBand ?? null, ves: Number(c.ves) || 0, coe, tenure: 7,
      basePrice: Number(c.price) - (coe === 'Cat A' ? COE_FALLBACK.catA : COE_FALLBACK.catB),
      loanCap: omvToLtv(Number(c.omv)).loanCap,
    })
  }
  return out
}
