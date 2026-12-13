// src/app/etf/[...path]/route.ts
// Catches /etf/preferences, /etf/portfolio, /etf/the-math and the rest of the
// retired WhatETF tree. See ../route.ts.
import { goneResponse } from '@/lib/shared/gone'

export async function GET() {
  return goneResponse('WhatETF')
}
