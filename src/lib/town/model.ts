// src/lib/town/model.ts
// Money town (/town): turns the active profile's "My Numbers" into what
// stands on each plot. Pure, and free of three.js, so the rules are tested
// without a browser. Figures come from MyLedger's own engine, so the town
// can't disagree with the home page.
//
// One scale for every money building: a floor is worth the same everywhere,
// so a building twice as tall is twice the money.

import { buildBaselineState, calcNetWorth } from '../ledger/calc.ts'
import { SGD } from '../shared/money.ts'

export const MAX_FLOORS = 12
/** Lower than this a building would vanish into the grass. */
export const MIN_FLOORS = 0.35

export type PlotId = 'home' | 'cpf' | 'cash' | 'invest' | 'cover' | 'car'
export type Plot = {
  id: PlotId
  label: string
  /** The name on the sign above it, short enough for a phone. */
  short: string
  /** false: an empty plot, waiting for a number. */
  built: boolean
  /** What to say about it, in one sentence. */
  text: string
  href: string
  linkLabel: string
}
export type Town = {
  hasData: boolean
  floorValue: number
  plots: Plot[]
  home: { built: boolean; hdb: boolean; owned: number; loan: number }
  cpf: { oa: number; sa: number; ma: number }
  cash: number
  invest: number
  /** Covered walkway: 0 to 10 sections, from the Insurance Score. Null: not checked. */
  cover: number | null
  car: boolean
  netWorth: number | null
}

/** Dollars per floor: the smallest round number that keeps the tallest building within MAX_FLOORS. */
export function floorValueFor(tallest: number): number {
  for (let pow = 1000; ; pow *= 10) {
    for (const m of [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8]) if (tallest / (pow * m) <= MAX_FLOORS) return pow * m
  }
}

export function buildTown(numbers: Record<string, any>): Town {
  const s = buildBaselineState(numbers)
  const pos = (v: unknown) => (Number.isFinite(Number(v)) ? Math.max(0, Number(v)) : 0)
  const homeValue = pos(s.house?.propertyValue)
  const homeLoan = pos(s.house?.outstandingBalance)
  const oa = pos(s.cpf.oa), sa = pos(s.cpf.sa), ma = pos(s.cpf.ma)
  const cash = pos(s.cashSavings), invest = pos(s.investmentBalance)
  const carValue = pos(s.car?.carValue), carLoan = pos(s.car?.loanOutstanding)
  const hasCar = !!s.car && (carValue > 0 || carLoan > 0 || pos(s.car.monthlyInstalment) > 0)
  const rawScore = numbers?.insure?.score
  const score = rawScore != null && Number.isFinite(Number(rawScore)) ? Math.min(100, Math.max(0, Number(rawScore))) : null

  const floorValue = floorValueFor(Math.max(homeValue, oa, sa, ma, cash, invest, 1))
  const floors = (v: number) => (v > 0 ? Math.max(MIN_FLOORS, v / floorValue) : 0)
  // The loan's floors are scaffolding on top of the ones you own. A loan
  // bigger than the home's value leaves the whole building as scaffolding.
  const total = floors(homeValue)
  const loanShare = homeValue > 0 ? Math.min(1, homeLoan / homeValue) : 0

  const plots: Plot[] = []
  const add = (id: PlotId, label: string, short: string, built: boolean, text: string, href: string, linkLabel: string) => plots.push({ id, label, short, built, text, href, linkLabel })

  add('home', 'Home', 'Home', homeValue > 0,
    homeValue > 0
      ? homeLoan > homeValue ? `Worth ${SGD(homeValue)}, with ${SGD(homeLoan)} still on the loan. The scaffolding is the part the loan covers.`
        : homeLoan > 0 ? `Worth ${SGD(homeValue)}. You own ${SGD(homeValue - homeLoan)} of it; the scaffolding is the ${SGD(homeLoan)} still on the loan.`
          : `Worth ${SGD(homeValue)}, and all of it is yours.`
      : 'An empty plot. If you own a home, add its value and it goes up here.',
    homeValue > 0 ? '/house' : '/start', homeValue > 0 ? 'See what a sale would leave you' : 'Add a home')
  const cpf = oa + sa + ma
  add('cpf', 'CPF', 'CPF', cpf > 0,
    cpf > 0
      ? `${SGD(cpf)} across three towers: Ordinary ${SGD(oa)}, Special ${SGD(sa)}, MediSave ${SGD(ma)}.`
      : 'Add your CPF balances and three towers go up: Ordinary, Special and MediSave.',
    cpf > 0 ? '/retire' : '/start', cpf > 0 ? 'See where CPF takes you' : 'Add CPF balances')
  add('cash', 'Savings kopitiam', 'Savings', cash > 0,
    cash > 0 ? `${SGD(cash)} in cash. The more you keep, the taller the shophouse.` : 'Add your cash savings and the kopitiam opens.',
    cash > 0 ? '/ledger' : '/start', cash > 0 ? 'See your monthly picture' : 'Add savings')
  add('invest', 'Investment tree', 'Invested', invest > 0,
    invest > 0 ? `${SGD(invest)} invested. The tree grows with it.` : 'Just a seedling. Add what you have invested and it grows.',
    '/retire', invest > 0 ? 'See what it could become' : 'Add investments')
  const cover = score == null ? null : Math.round(score / 10)
  add('cover', 'Insurance shelter', 'Cover', score != null,
    score != null ? `Insurance Score ${Math.round(score)}/100. That is how much of the walkway has a roof.` : 'No roof yet. Get your Insurance Score and the covered walkway goes up.',
    '/insure', score != null ? 'Check your cover again' : 'Get my score')
  add('car', hasCar ? 'Car' : 'Bus', hasCar ? 'Car' : 'Bus', true,
    hasCar
      ? carValue > 0
        ? `Worth ${SGD(carValue)}${carLoan > 0 ? `, with ${SGD(carLoan)} still on the loan` : ''}. It doesn’t count towards any building’s height.`
        : carLoan > 0 ? `${SGD(carLoan)} still on the loan. Its value isn’t added yet.` : 'Your car is on the road. Its value isn’t added yet.'
      : 'No car here, so the bus does the rounds.',
    '/drive', hasCar ? 'See what it really costs' : 'Could I afford a car?')

  const hasData = homeValue > 0 || cpf > 0 || cash > 0 || invest > 0 || score != null || hasCar
  const anyBalance = homeValue > 0 || homeLoan > 0 || cpf > 0 || cash > 0 || invest > 0 || carValue > 0 || carLoan > 0
  return {
    hasData, floorValue, plots,
    home: { built: homeValue > 0, hdb: s.house?.propertyType === 'hdb', owned: total * (1 - loanShare), loan: total * loanShare },
    cpf: { oa: floors(oa), sa: floors(sa), ma: floors(ma) },
    cash: floors(cash), invest: floors(invest), cover, car: hasCar,
    netWorth: anyBalance ? calcNetWorth(s).netWorth : null,
  }
}
