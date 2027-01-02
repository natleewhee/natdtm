'use client'

import { C } from '@/lib/shared/theme'
import { SGD } from '@/lib/shared/money'
import { SRS_RETIREMENT_AGE } from '@/lib/retire/srs'
import ResultHero from '@/components/shared/ResultHero'
import NextStep from '@/components/shared/NextStep'
import ExploreSection from '@/components/shared/ExploreSection'
import FutureYou from '@/components/future/FutureYou'
import SaveResultImage from '@/components/shared/SaveResultImage'

function Row({ label, value, tone, bold, indent }: { label?: any; value?: any; tone?: any; bold?: any; indent?: any; }) {
  const color = tone === 'red' ? C.redText : tone === 'green' ? C.greenText : tone === 'blue' ? C.blueText : C.text
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '9px 0', borderBottom: `1px solid ${C.border}`, paddingLeft: indent ? 16 : 0 }}>
      <span style={{ fontSize: C.sm, color: bold ? C.primary : C.muted, fontWeight: bold ? 700 : 400 }}>{label}</span>
      <span style={{ fontSize: bold ? C.lg : C.sm, fontFamily: C.fontMono, fontWeight: bold ? 700 : 600, color }}>{value}</span>
    </div>
  )
}

export default function RetireResults({ result, srs }: { result?: any; srs?: any; }) {
  if (!result) return null
  const { retirementAge, lifeExpectancy, accumulation, target, depletion, access, cpfLife } = result
  const {
    oaFinal, saFinal, maFinal, cpfTotalFinal, investmentFinal,
    rstuCappedAtAge, maCappedAtAge, bhsApplicableAtEnd, oaHousingShortfallAge,
  } = accumulation
  const {
    desiredMonthlyWithdrawal, yearsToRetirement, inflatedMonthlyWithdrawal, netMonthlyWithdrawal, cpfLifeMonthly,
    requiredNestEgg, projectedPortfolio, gap, onTrack, extraMonthlyNeeded, swr,
  } = target
  const { depletedAtAge } = depletion
  const { shortfallAge, extraAtRetirement, spendableAtRetirement, lockedAtRetirement } = access
  // Enough on paper, but the CPF part can't be spent in time.
  const locked = shortfallAge != null && (gap ?? 0) <= 0
  const verdict = onTrack ? 'On track' : locked ? 'CPF locked' : 'Gap'
  const headline = `${onTrack ? '+' : '−'}${SGD(locked ? extraAtRetirement : Math.abs(gap ?? 0))}`

  return (
    <div style={{ marginTop: 32 }}>
      {oaHousingShortfallAge != null && (
        <div style={{ background: C.redBg, border: `1px solid ${C.red}55`, borderRadius: C.rL, padding: '14px 18px', marginBottom: 24, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 18 }}>⚠️</span>
          <div>
            <div style={{ fontSize: C.sm, fontWeight: 700, color: C.redText }}>Your CPF OA runs out for housing at age {oaHousingShortfallAge}</div>
            <div style={{ fontSize: C.xs, color: C.muted, marginTop: 3, lineHeight: 1.5 }}>
              From this age on, your Ordinary Account can&apos;t fully cover the monthly housing draw you entered. This projection just stops deducting once OA hits zero, which isn&apos;t what actually happens with a real mortgage. In reality you&apos;d need to switch to paying cash, or your figures need a second look.
            </div>
          </div>
        </div>
      )}

      <ResultHero
        verdictLabel={verdict}
        verdictBg={onTrack ? C.greenBg : C.redBg}
        verdictColor={onTrack ? C.greenText : C.redText}
        headline={
          onTrack
            ? depletedAtAge != null
              ? `You're on track, but it could run out at ${depletedAtAge}.`
              : `You can stop work at ${retirementAge} and spend ${SGD(desiredMonthlyWithdrawal)} a month.`
            : locked
            ? "You'll have enough, but too much of it is locked in CPF until 65."
            : extraMonthlyNeeded != null
            ? `You're not there yet. Saving about ${SGD(extraMonthlyNeeded)} more a month would close it.`
            : "You're not there yet."
        }
        sentence={
          <>
            {locked && `You'd need this much more in investments when you stop at ${retirementAge}, to reach 65. `}
            {!onTrack && extraMonthlyNeeded != null && (locked
              ? `Saving about ${SGD(extraMonthlyNeeded)} more a month from now would do it. `
              : `That's on top of what you already put in, from now until ${retirementAge}. `)}
            {locked ? '' : depletedAtAge != null
              ? `Spending ${SGD(desiredMonthlyWithdrawal)} a month in today's money, your savings and CPF together last until age ${depletedAtAge}.`
              : onTrack
              ? `Drawn down year by year, your savings and CPF together last past ${lifeExpectancy}.`
              : `Drawn down year by year it may still last past ${lifeExpectancy}; this is the more cautious check.`}
          </>
        }
        valueLabel={onTrack ? 'To spare at retirement' : locked ? 'More investments needed' : 'Short at retirement'} value={headline}
        amount={locked ? extraAtRetirement : gap}
      />
      <FutureYou result={result} />

      {shortfallAge != null && (
        <div data-testid="cpf-locked" style={{ background: C.redBg, border: `1px solid ${C.red}55`, borderRadius: C.rL, padding: '16px 18px', margin: '20px 0' }}>
          <div style={{ fontSize: C.sm, fontWeight: 700, color: C.redText, marginBottom: 4 }}>
            The money you can spend runs out at age {shortfallAge}
          </div>
          <div style={{ fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>
            When you stop work at {retirementAge}, you can spend {SGD(spendableAtRetirement)}. The other {SGD(lockedAtRetirement)} is in your CPF. Nothing can be withdrawn before 55. From 55 to 65 you can take out what is left after setting aside your Full Retirement Sum (or S$5,000, if that is more). The Retirement Account, with its interest and any top-ups, stays in and starts paying out from 65.
          </div>
        </div>
      )}

      {rstuCappedAtAge != null && (
        <div style={{ background: C.amberBg, border: `1px solid ${C.amber}44`, borderRadius: C.rL, padding: '16px 18px', margin: '20px 0' }}>
          <div style={{ fontSize: C.sm, fontWeight: 700, color: C.amberText, marginBottom: 4 }}>
            Your RSTU top-ups {rstuCappedAtAge < 55 && retirementAge > 55 ? 'pause' : 'stop being accepted'} at age {rstuCappedAtAge}
          </div>
          <div style={{ fontSize: C.xs, color: C.muted, lineHeight: 1.6 }}>
            That&apos;s when your {rstuCappedAtAge >= 55 ? 'Retirement Account is projected to hit the year’s Enhanced Retirement Sum' : 'Special Account is projected to hit the year’s Full Retirement Sum'}. CPF rejects (returns) top-ups beyond that ceiling, which rises a little each year{rstuCappedAtAge < 55 && retirementAge > 55 ? ' and doubles from 55, when your top-ups count again' : ''}. Only what fits is credited in this projection.
          </div>
        </div>
      )}

      <NextStep href="/ledger" title="Thinking about a big move?" copy="See what selling, upgrading or buying a car does to this." />

      <div className="folds">
      <ExploreSection title={`Your balances at ${retirementAge}`}>
        <Row label="Years to retirement" value={`${yearsToRetirement}`} />
        <Row label="Required nest egg" value={SGD(requiredNestEgg)} />
        <Row label="CPF Ordinary Account" value={SGD(oaFinal)} />
        <Row label={retirementAge >= 55 ? 'CPF Retirement Account' : 'CPF Special Account'} value={SGD(saFinal)} />
        <Row label="CPF MediSave Account" value={SGD(maFinal)} />
        <Row label="Total CPF" value={SGD(cpfTotalFinal)} bold />
        <Row label="Money market investments" value={SGD(investmentFinal)} bold />
        <Row label="Savings you draw down (investments + CPF outside CPF LIFE)" value={SGD(projectedPortfolio)} bold tone={onTrack ? 'green' : 'red'} />
        <p style={{ fontSize: C.xs, color: C.faint, lineHeight: 1.6, marginTop: 10 }}>
          {cpfLifeMonthly > 0 ? 'The Retirement Account that buys CPF LIFE is left out, because it pays you a monthly income instead. ' : ''}MediSave isn&apos;t counted either, as it&apos;s earmarked for healthcare premiums (MediShield/Integrated Shield Plan), not everyday withdrawals.
        </p>
      </ExploreSection>

      {cpfLife && cpfLife.monthlyAtStart > 0 && (
        <ExploreSection title={`CPF LIFE from ${cpfLife.startAge}`}>
          <Row label={retirementAge > 55 ? 'Your Retirement Account, as if set aside at 55' : `Retirement Account set aside at 55 (${cpfLife.year65 - 10})`} value={SGD(cpfLife.raAt55)} />
          <Row label={`Monthly payout from ${cpfLife.startAge} (${cpfLife.yearStart})`} value={SGD(cpfLife.monthlyAtStart)} bold tone="blue" />
          {cpfLife.startAge !== 65 && <Row label="If you start at 65" value={SGD(cpfLife.monthlyFrom65)} />}
          {cpfLife.startAge !== 70 && <Row label="If you start at 70" value={SGD(cpfLife.monthlyFrom70)} />}
          {cpfLife.withdrawalAtStart > 0 && (
            <Row label={`Share of your ${SGD(Math.round(cpfLife.withdrawalAtStart))} a month at ${cpfLife.startAge}`} value={`${Math.round(cpfLife.shareOfWithdrawal * 100)}%`} />
          )}
          <p data-testid="cpf-life-note" style={{ fontSize: C.xs, color: C.faint, lineHeight: 1.6, marginTop: 10 }}>
            An estimate read off CPF Board&apos;s own table for the Standard Plan, in {cpfLife.yearStart} dollars{cpfLife.startAge > 65 && cpfLife.startAge < 70 ? ', between its figures for 65 and 70' : ''}. It pays for life, but the Standard Plan doesn&apos;t rise with prices, so the verdict counts it at about {SGD(Math.round(cpfLife.valueInRetirementDollars))} a month in your first year of retirement. {retirementAge > 55
              ? 'It follows what your Retirement Account holds when you stop work, or at 65 if that is sooner, top-ups included.'
              : `It assumes your OA and SA at 55 fill your Retirement Account up to the Full Retirement Sum (${SGD(Math.round(cpfLife.frs))}) and nothing is added after 55.`} Topping up to the Enhanced sum raises it; a property pledge lowers it. CPF&apos;s payout estimator gives your own figure.
          </p>
        </ExploreSection>
      )}

      <ExploreSection title="What this assumes">
        <p style={{ fontSize: C.sm, color: C.muted, lineHeight: 1.6, margin: '0 0 14px' }}>
          This simulates actually drawing down your investments + CPF (OA/SA) year by year: withdrawing, growing the rest at your assumed money-market return, and escalating the withdrawal with inflation, rather than assuming the 3% rule holds forever. Applying your investment return to the CPF portion too is conservative: CPF&apos;s guaranteed rates typically run higher. The two checks can disagree, especially for a low-return asset like money market funds.
          {retirementAge < 65 && ' It also treats all of your OA and SA as spendable from the day you retire.'}
          {cpfLife && cpfLife.monthlyAtStart > 0
            ? ` CPF LIFE from ${cpfLife.startAge} is counted as income, at its average value after inflation, because the Standard Plan pays the same amount every year.`
            : ' CPF LIFE isn’t counted here.'}
        </p>
        <div style={{ fontSize: C.sm, fontWeight: 700, color: C.text, marginBottom: 4 }}>
          MediSave cap assumed: {SGD(bhsApplicableAtEnd)}
          {maCappedAtAge != null ? ` (hit at age ${maCappedAtAge})` : ''}
        </div>
        <p style={{ fontSize: C.sm, color: C.muted, lineHeight: 1.6, margin: 0 }}>
          {maCappedAtAge != null
            ? 'From this age on, new CPF contributions that would have gone to MediSave are redirected to your Special Account (from 55, your Retirement or Ordinary Account) instead. MediSave itself keeps earning interest, but stops growing from new contributions.'
            : 'Your projected MediSave balance stays below this cap for the whole projection, so no contributions get redirected.'}
          {' '}This is your Basic Healthcare Sum. It rises each year until you turn 65, then locks in for life at whatever it was that year.
        </p>
      </ExploreSection>

      {srs && srs.balanceAtRetirement > 0 && (
        <ExploreSection title="Taking out your SRS: spread it out">
          <p style={{ fontSize: C.xs, color: C.muted, lineHeight: 1.6, marginBottom: 10 }}>
            Projected SRS balance at age {SRS_RETIREMENT_AGE}: <strong style={{ color: C.text }}>{SGD(srs.balanceAtRetirement)}</strong>. It isn&apos;t counted in the verdict above. Only half of whatever you withdraw each year counts as taxable income. Spread over more years, each year&apos;s taxable slice is smaller, which matters because Singapore&apos;s tax bands are progressive.
          </p>
          {srs.plans.map((plan: any) => (
            <Row
              key={plan.years}
              label={`Over ${plan.years} year${plan.years === 1 ? '' : 's'} (${SGD(plan.annualWithdrawal)}/yr)`}
              value={plan.totalTax === 0 ? 'S$0 tax' : `${SGD(plan.totalTax)} total tax`}
              tone={plan.totalTax === 0 ? 'green' : undefined}
            />
          ))}
          <p style={{ fontSize: C.xs, color: C.faint, lineHeight: 1.6, marginTop: 10 }}>
            Assumes no other taxable income in retirement (CPF LIFE payouts aren&apos;t taxable, so they&apos;re not counted here) and that the balance doesn&apos;t keep growing while it&apos;s being drawn down, a conservative simplification. Withdrawing before age {SRS_RETIREMENT_AGE} is 100% taxable and carries a 5% penalty, neither of which this models.
          </p>
        </ExploreSection>
      )}

      <ExploreSection title="Show the math" defaultOpen={false}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Row label="Desired monthly withdrawal (today's $)" value={SGD(desiredMonthlyWithdrawal)} />
          <Row label="× inflation over years to retirement" value={`→ ${SGD(inflatedMonthlyWithdrawal)}/mo in year 1`} indent />
          {cpfLifeMonthly > 0 && <Row label="− CPF LIFE, at its value after inflation" value={`→ ${SGD(netMonthlyWithdrawal)}/mo from your savings`} indent />}
          <Row label={`× 12, ÷ ${swr}% safe withdrawal rate`} value={SGD(requiredNestEgg)} bold />
          <div style={{ height: 10 }} />
          <Row label="Money market investments" value={SGD(investmentFinal)} />
          <Row label="+ CPF Ordinary Account" value={`+${SGD(oaFinal)}`} indent />
          <Row label={retirementAge >= 55 ? '+ CPF Retirement Account' : '+ CPF Special Account'} value={`+${SGD(saFinal)}`} indent />
          {cpfLife && cpfLife.committedAtRetirement > 0 && <Row label="− Retirement Account that buys CPF LIFE" value={`−${SGD(cpfLife.committedAtRetirement)}`} indent />}
          <Row label="Savings you draw down" value={SGD(projectedPortfolio)} bold />
          <div style={{ height: 10 }} />
          <Row label={(gap ?? 0) <= 0 ? 'Surplus' : 'Gap'} value={SGD(Math.abs(gap ?? 0))} bold tone={(gap ?? 0) <= 0 ? 'green' : 'red'} />
          {shortfallAge != null && <Row label="More investments needed to reach 65" value={SGD(extraAtRetirement)} bold tone="red" />}
        </div>
        <p style={{ fontSize: C.xs, color: C.faint, lineHeight: 1.6, marginTop: 14 }}>
          See <a href="/retire/the-math" style={{ color: C.accent }}>the math</a> for the full formulas and CPF rate tables behind every number on this page.
        </p>
      </ExploreSection>
      </div>

      <SaveResultImage card={{
        tool: 'RetireWell',
        title: `Retiring at ${retirementAge}`,
        verdict,
        tone: onTrack ? 'good' : 'bad',
        headline: { label: onTrack ? 'Surplus at retirement' : locked ? 'More investments needed to reach 65' : 'Shortfall at retirement', value: headline },
        sentence: `Compared with the nest egg needed to draw ${SGD(desiredMonthlyWithdrawal)} a month (today's dollars) at a ${swr}% withdrawal rate.`,
        rows: [
          { label: 'Years to retirement', value: `${yearsToRetirement}` },
          { label: 'Required nest egg', value: SGD(requiredNestEgg) },
          { label: 'Projected portfolio', value: SGD(projectedPortfolio) },
          { label: 'CPF at retirement', value: SGD(cpfTotalFinal) },
          { label: 'Investments at retirement', value: SGD(investmentFinal) },
          ...(shortfallAge != null ? [{ label: 'Spendable money runs out', value: `Age ${shortfallAge}` }] : []),
          ...(!onTrack && extraMonthlyNeeded != null ? [{ label: 'Extra saving needed', value: `${SGD(extraMonthlyNeeded)}/mo` }] : []),
        ],
      }} />
    </div>
  )
}
