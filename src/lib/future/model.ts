// src/lib/future/model.ts
// Future You (under RetireWell's answer): which scene the 3D you is in at a
// given age, and what to say about it. Pure, and read straight off
// calcRetirement's result, so the picture can't disagree with the verdict.

import { SGD } from '../shared/money.ts'

/**
 * working: not retired yet. beach: retired and funded. cloudy: retired, the
 * money lasts year by year, but the more cautious check in the verdict says
 * there is a gap. back: the money has run out, so it's back to work.
 */
export type FutureScene = 'working' | 'beach' | 'cloudy' | 'back'
export type FutureMoment = { age: number; scene: FutureScene; title: string; text: string }
export type FutureRange = { min: number; max: number; start: number }

const PAYOUT_AGE = 65
/** The age the scene opens on: late enough to be a different you. */
const OPENING_AGE = 70

/** The ages the slider covers: from today to the age the plan runs to. Null when there is nothing to show. */
export function futureRange(result: Record<string, any> | null | undefined): FutureRange | null {
  const retirementAge = Number(result?.retirementAge), max = Math.round(Number(result?.lifeExpectancy))
  const now = retirementAge - Number(result?.target?.yearsToRetirement)
  const min = Math.ceil(now)
  if (!Number.isFinite(min) || !Number.isFinite(max) || max <= min || min < 0) return null
  return { min, max, start: Math.min(max, Math.max(min, OPENING_AGE, Math.ceil(retirementAge))) }
}

export function futureAt(result: Record<string, any>, age: number): FutureMoment {
  const { retirementAge, target, depletion, access, cpfLife } = result
  const shortfallAge: number | null = access?.shortfallAge ?? null
  const depletedAtAge: number | null = depletion?.depletedAtAge ?? null
  const spend = `${SGD(target.desiredMonthlyWithdrawal)} a month in today’s money`

  if (age < retirementAge) {
    const left = Math.ceil(retirementAge - age)
    return { age, scene: 'working', title: `At ${age}, still at work`, text: `${left} more year${left === 1 ? '' : 's'} until the ${retirementAge} you picked.` }
  }
  if (depletedAtAge != null && age >= depletedAtAge) {
    const paying = cpfLife && cpfLife.monthlyAtStart > 0 && age >= cpfLife.startAge
    return {
      age, scene: 'back', title: `At ${age}, back at work`,
      text: `On this plan your savings run out at ${depletedAtAge}. ${paying ? 'CPF LIFE still pays you every month, but less than you planned to spend.' : 'There is nothing left to draw on.'}${target.extraMonthlyNeeded != null ? ` Saving about ${SGD(target.extraMonthlyNeeded)} more a month from now would close the gap.` : ''}`,
    }
  }
  if (shortfallAge != null && age >= shortfallAge && age < PAYOUT_AGE) {
    return { age, scene: 'back', title: `At ${age}, back at work`, text: `You have the money, but the rest is in CPF until ${PAYOUT_AGE}. What you can spend runs out at ${shortfallAge}.` }
  }
  const until = depletedAtAge != null ? ` The money lasts until ${depletedAtAge}.` : ''
  if (shortfallAge == null && (target.gap ?? 0) > 0) {
    return { age, scene: 'cloudy', title: `At ${age}, at the beach, with a cloud`, text: `You’re spending ${spend}.${until || ' Year by year the money holds.'} The cloud is the gap in the answer above: there isn’t much room for a bad year.` }
  }
  return { age, scene: 'beach', title: `At ${age}, at the beach`, text: `You’re spending ${spend}, and the money is holding up.${until}` }
}
