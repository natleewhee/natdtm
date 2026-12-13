// src/app/etf/route.ts
// WhatETF was retired (Dec 2026). Every old /etf URL answers 410 Gone, the
// same as /flow, with a short page for people arriving from a bookmark or a
// shared link. See src/lib/shared/gone.ts and the [...path] sibling.
import { goneResponse } from '@/lib/shared/gone'

export async function GET() {
  return goneResponse('WhatETF')
}
