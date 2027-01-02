// src/lib/shared/look.ts
// How the 3D you looks in Future You and the penalty kick. A choice about a
// picture, not about money, so it lives in its own browser key and stays out
// of profiles, backups and transfer links.

export type Look = { skin: number; hair: number; style: 'short' | 'long' | 'bun' | 'tudung' | 'turban'; cloth?: number }

export const LOOKS: Look[] = [
  { skin: 0xe6b98f, hair: 0x2b2019, style: 'short' },
  { skin: 0xf0c9a4, hair: 0x2b2019, style: 'long' },
  { skin: 0xb57f56, hair: 0x1f1713, style: 'short' },
  { skin: 0xc9946a, hair: 0x2b2019, style: 'tudung', cloth: 0x3f7f8c },
  { skin: 0x8d5b3c, hair: 0x1a1310, style: 'bun' },
  { skin: 0xa8714a, hair: 0x1f1713, style: 'turban', cloth: 0xc9642f },
  { skin: 0xf0c9a4, hair: 0x7a4e2c, style: 'short' },
  { skin: 0x6b4430, hair: 0x1a1310, style: 'long' },
]

const KEY = 'ndtm_look_v1'

export function cleanLook(raw: unknown): number {
  const n = Number(raw)
  return Number.isInteger(n) && n >= 0 && n < LOOKS.length ? n : 0
}
export function loadLook(): number {
  try { return cleanLook(window.localStorage.getItem(KEY)) } catch { return 0 }
}
export function saveLook(i: number) {
  try { window.localStorage.setItem(KEY, String(cleanLook(i))) } catch { /* private browsing: it lasts until the page closes */ }
}
