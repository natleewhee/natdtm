'use client'

import { C } from '@/lib/shared/theme'
import { SGD } from '@/lib/shared/money'
import { SSD_AS_OF } from '@/lib/house/stampDuty'
import ResultHero from '@/components/shared/ResultHero'
import NextStep from '@/components/shared/NextStep'
import InsightPill from '@/components/shared/InsightPill'
import ExploreSection from '@/components/shared/ExploreSection'
import SaveResultImage from '@/components/shared/SaveResultImage'
import { OverrideField } from '@/components/shared/inputs'

function Row({ label, value, tone, bold, indent }: { label?: any; value?: any; tone?: any; bold?: any; indent?: any; }) {
  const color = tone === 'red' ? C.redText : tone === 'green' ? C.greenText : tone === 'blue' ? C.blueText : C.text
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', padding: '9px 0', borderBottom: `1px solid ${C.border}`, paddingLeft: indent ? 16 : 0 }}>
      <span style={{ fontSize: C.sm, color: bold ? C.primary : C.muted, fontWeight: bold ? 700 : 400 }}>{label}</span>
      <span style={{ fontSize: bold ? C.lg : C.sm, fontFamily: C.fontMono, fontWeight: bold ? 700 : 600, color }}>{value}</span>
    </div>
  )
}

export default function SaleResults({
  result,
  outstandingOverride, onOutstandingOverride,
  totalInterestOverride, onTotalInterestOverride,
  cpfPrincipalOverride, onCpfPrincipalOverride,
  cpfInterestOverride, onCpfInterestOverride,
  ssdOverride, onSsdOverride,
  personBCpfPrincipalOverride, onPersonBCpfPrincipalOverride,
  personBCpfInterestOverride, onPersonBCpfInterestOverride,
}: { result?: any; outstandingOverride?: any; onOutstandingOverride?: any; totalInterestOverride?: any; onTotalInterestOverride?: any; cpfPrincipalOverride?: any; onCpfPrincipalOverride?: any; cpfInterestOverride?: any; onCpfInterestOverride?: any; ssdOverride?: any; onSsdOverride?: any; personBCpfPrincipalOverride?: any; onPersonBCpfPrincipalOverride?: any; personBCpfInterestOverride?: any; onPersonBCpfInterestOverride?: any; }) {
  if (!result) return null
  const {
    propertyType, yearsHeld, mopOk,
    purchasePrice, bsdAtPurchase, legalFeesAtPurchase, agentFeesAtPurchase, purchaseFees, sunkCost,
    loanTaken, cashOutlay, cashOutlayUnclear,
    outstandingBalance, outstandingBalanceComputed,
    totalInterestPaidComputed, totalInterestPaid,
    cpfPrincipalAtPurchase, cpfPrincipalComputed, cpfPrincipalTotal,
    cpfAccruedInterest, cpfAccruedInterestComputed, totalCPFRefund,
    ssd, ssdComputed, sellingCosts, cashProceeds,
    trueCostBasis, netSale, trueProfitLoss, isProfit,
    cashOnCashReturn, totalOutlay, roiOnPrice, roiOnOutlay, annualizedRoiOnPrice, annualizedRoiOnOutlay,
    saleIsInFuture,
    yourSharePct, yourCashProceeds, yourTrueProfitLoss,
    personBSharePct, personBCashProceeds, personBTrueProfitLoss,
    personBCpfPrincipalComputed, personBCpfAccruedInterestComputed,
    cashProceedsSplitMode, cpfServicingMonthly, cpfServicingCapped, monthlyInstalment,
  } = result
  // The commonest way to misread this page: CPF pays the loan, but nobody said so.
  const askServicing = loanTaken > 0 && !(cpfServicingMonthly > 0) && !cpfPrincipalOverride && !personBCpfPrincipalOverride
  const isJoint = yourSharePct != null && yourSharePct !== 100

  return (
    <div style={{ marginTop: 32 }}>
      {propertyType === 'hdb' && !mopOk && (
        <div style={{ background: C.redBg, border: `1px solid ${C.red}55`, borderRadius: C.rL, padding: '14px 18px', marginBottom: 24, display: 'flex', gap: 10, alignItems: 'flex-start' }}>
          <span style={{ fontSize: 18 }}>⚠️</span>
          <div>
            <div style={{ fontSize: C.sm, fontWeight: 700, color: C.redText }}>This sale is before your Minimum Occupation Period</div>
            <div style={{ fontSize: C.xs, color: C.muted, marginTop: 3, lineHeight: 1.5 }}>
              You&apos;ve held this flat for {yearsHeld.toFixed(1)} years. HDB flats can&apos;t legally be sold before 5 years from purchase. The numbers below are shown for planning purposes only.
            </div>
          </div>
        </div>
      )}

      <ResultHero
        verdictLabel={isProfit ? 'Profit' : 'Loss'}
        verdictBg={isProfit ? C.greenBg : C.redBg}
        verdictColor={isProfit ? C.greenText : C.redText}
        headline={
          cashProceeds > 0
            ? `${isJoint ? 'Together you' : 'You'}${saleIsInFuture ? "'d walk" : ' walk'} away with about ${SGD(cashProceeds)} in cash.`
            : `This sale ${saleIsInFuture ? 'would leave' : 'leaves'} you no cash in hand.`
        }
        sentence={`${cashProceeds >= 0 && totalCPFRefund > 0 ? `Another ${SGD(totalCPFRefund)} goes back into CPF. It's still yours, just not to spend today. ` : ''}Counting every cost and the interest you paid, this home ${isProfit ? 'made' : 'lost'} you the amount below.`}
        valueLabel={isProfit ? 'Overall profit' : 'Overall loss'}
        value={`${isProfit ? '+' : '−'}${SGD(Math.abs(trueProfitLoss))}`} amount={trueProfitLoss}
      />

      {askServicing && (
        <p data-testid="ask-cpf-servicing" style={{ fontSize: C.xs, color: C.amberText, background: C.amberBg, border: `1px solid ${C.amber}44`, borderRadius: C.r, lineHeight: 1.6, padding: '10px 12px', margin: '10px 0' }}>
          <strong>Did CPF pay any of your instalments?</strong> This assumes you paid them all in cash. If not, fill in &quot;Instalments paid from CPF, per month&quot; above: that money goes back to your CPF with interest, so your cash would be lower than this.
        </p>
      )}
      {cpfServicingCapped && (
        <p style={{ fontSize: C.xs, color: C.amberText, lineHeight: 1.6, margin: '8px 0' }}>
          The CPF you entered is more than the {SGD(monthlyInstalment)} monthly instalment, so only that much is counted.
        </p>
      )}
      {cashProceeds < 0 && (
        <p data-testid="negative-cash" style={{ fontSize: C.xs, color: C.muted, lineHeight: 1.6, margin: '8px 0' }}>
          The sale doesn&apos;t cover the loan, the costs and the full CPF refund. If you sell at market value, CPF Board takes back only what is left after the loan, and you don&apos;t top up the CPF shortfall in cash. If you sell below market value, you do.
        </p>
      )}
      {isJoint && (
        <div style={{ background: C.surface, border: `1.5px solid ${C.accent}66`, borderRadius: C.rL, padding: '16px 18px', margin: '20px 0', textAlign: 'center' }}>
          <div style={{ fontSize: C.xs, fontWeight: 700, color: C.accent, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
            Your share ({yourSharePct}%)
          </div>
          <div style={{ fontFamily: C.fontMono, fontSize: 26, fontWeight: 600, color: yourTrueProfitLoss >= 0 ? C.greenText : C.redText }}>
            {yourTrueProfitLoss >= 0 ? '+' : '−'}{SGD(Math.abs(yourTrueProfitLoss))}
          </div>
          <p style={{ fontSize: C.xs, color: C.muted, margin: '6px 0 0', lineHeight: 1.5 }}>
            Everything else on this page is the full household figure: the property, loan, and stamp duty are real, whole-property numbers either way. This is what the {isProfit ? 'profit' : 'loss'} means for you specifically.
          </p>
        </div>
      )}

      {isJoint && (
        <div style={{ background: C.surface, border: `1.5px solid ${C.border}`, borderRadius: C.rL, padding: '16px 18px', margin: '20px 0', textAlign: 'center' }}>
          <div style={{ fontSize: C.xs, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
            Person B&apos;s share ({personBSharePct}%)
          </div>
          <div style={{ fontFamily: C.fontMono, fontSize: 26, fontWeight: 600, color: personBTrueProfitLoss >= 0 ? C.greenText : C.redText }}>
            {personBTrueProfitLoss >= 0 ? '+' : '−'}{SGD(Math.abs(personBTrueProfitLoss))}
          </div>
          <p style={{ fontSize: C.xs, color: C.muted, margin: '6px 0 0', lineHeight: 1.5 }}>
            Based on their own CPF entered below. Leave it blank and this assumes they put in no CPF at all.
          </p>
        </div>
      )}

      <div style={{ marginTop: 28 }}>
        <div style={{ fontSize: C.xs, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 10 }}>
          Where the sale price goes
        </div>
        <Row label="Sale price" value={SGD(netSale + sellingCosts)} />
        <Row label="− Selling costs (agent, legal, SSD)" value={`−${SGD(sellingCosts)}`} tone="red" indent />
        <Row label="− Outstanding loan payoff" value={`−${SGD(outstandingBalance)}`} tone="red" indent />
        <Row label="− CPF refund (principal + accrued interest)" value={`−${SGD(totalCPFRefund)}`} tone="blue" indent />
        <Row label="Cash proceeds" value={SGD(cashProceeds)} bold tone={cashProceeds >= 0 ? 'green' : 'red'} />
        {isJoint && (
          <Row label={`Your share (${yourSharePct}%)`} value={SGD(yourCashProceeds)} indent tone={yourCashProceeds >= 0 ? 'green' : 'red'} />
        )}
        {isJoint && (
          <Row label={`Person B's share (${personBSharePct}%)`} value={SGD(personBCashProceeds)} indent tone={personBCashProceeds >= 0 ? 'green' : 'red'} />
        )}
        {isJoint && (
          <p style={{ fontSize: C.xs, color: C.faint, lineHeight: 1.5, margin: '6px 0 0' }}>
            CPF refunded to each of you first, then the rest split by {cashProceedsSplitMode === 'outlay' ? 'cash outlay at purchase' : 'ownership share'}.
          </p>
        )}
      </div>

      <NextStep href={`/house/afford?cash=${Math.max(0, Math.round(cashProceeds))}&cpf=${Math.max(0, Math.round(totalCPFRefund + Math.min(0, cashProceeds)))}`} title="What could you buy next?" copy="Take these proceeds and see the most home the lending rules allow." />

      <div className="folds">
      <ExploreSection title="These are estimates. Use your real figures" defaultOpen={!!(outstandingOverride || totalInterestOverride || cpfPrincipalOverride || ssdOverride || personBCpfPrincipalOverride)}>
        {saleIsInFuture && (
          <p style={{ fontSize: C.xs, color: C.muted, lineHeight: 1.6, margin: '0 0 14px' }}>
            Your sale date is in the future, so the four figures below ask for what&apos;s true <strong style={{ color: C.text }}>today</strong>. Check your banking app and CPF portal now, not what you expect at sale. I&apos;ll project them forward to your sale date automatically.
          </p>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <OverrideField
            id="ov-balance" label="Outstanding loan balance today"
            computedValue={outstandingBalanceComputed}
            computedHint="Estimated from your loan amount, rate, and tenure, and assumes the rate never changed and no lump-sum repayments. Your banking app has the real figure as of right now, no matter how long ago you bought."
            overrideValue={outstandingOverride} onOverrideChange={onOutstandingOverride}
            formatValue={SGD}
          />
          <OverrideField
            id="ov-interest" label="Total mortgage interest paid to date"
            computedValue={totalInterestPaidComputed}
            computedHint="Estimated by assuming every dollar of principal came from your regular monthly instalment. If you've ever made a lump-sum repayment, this will read too low. Check your bank's mortgage interest statement, or estimate roughly as your monthly interest portion × months held so far."
            overrideValue={totalInterestOverride} onOverrideChange={onTotalInterestOverride}
            formatValue={SGD}
          />
          <OverrideField
            id="ov-cpf-principal" label="CPF principal today"
            computedValue={cpfPrincipalComputed}
            computedHint="CPF used at purchase (+ any grant), plus the monthly CPF you entered for every month since. Your CPF portal's Property panel shows today's real refundable principal; enter it here."
            overrideValue={cpfPrincipalOverride} onOverrideChange={onCpfPrincipalOverride}
            formatValue={SGD}
          />
          <OverrideField
            id="ov-cpf" label="CPF accrued interest today"
            computedValue={cpfAccruedInterestComputed}
            computedHint="Estimated at a flat 2.5% p.a.: from purchase for the CPF used then, and from each month for instalments. CPF Board computes this per-withdrawal from each withdrawal's own date. Your CPF portal's Property panel has today's exact figure."
            overrideValue={cpfInterestOverride} onOverrideChange={onCpfInterestOverride}
            formatValue={SGD}
          />
          {propertyType === 'private' && (
            <OverrideField
              id="ov-ssd" label="Seller's Stamp Duty"
              computedValue={ssdComputed}
              computedHint={`Estimated from your sale price and how long you've held the property, using whichever holding-period schedule applied when you BOUGHT (properties bought before 4 Jul 2025 use the old 3-year schedule; on or after, the new 4-year one). Verify against IRAS. Last rechecked ${SSD_AS_OF}.`}
              overrideValue={ssdOverride} onOverrideChange={onSsdOverride}
              formatValue={SGD}
            />
          )}
          {isJoint && (
            <>
              <OverrideField
                id="ov-b-cpf-principal" label="Person B's CPF principal today"
                computedValue={personBCpfPrincipalComputed}
                computedHint="Person B's CPF used at purchase, plus the monthly CPF entered for them. Their CPF portal's Property panel shows today's real refundable principal."
                overrideValue={personBCpfPrincipalOverride} onOverrideChange={onPersonBCpfPrincipalOverride}
                formatValue={SGD}
              />
              <OverrideField
                id="ov-b-cpf-interest" label="Person B's CPF accrued interest today"
                computedValue={personBCpfAccruedInterestComputed}
                computedHint="Estimated at a flat 2.5% p.a. compounded since purchase. Their CPF portal's Property panel has today's exact figure."
                overrideValue={personBCpfInterestOverride} onOverrideChange={onPersonBCpfInterestOverride}
                formatValue={SGD}
              />
            </>
          )}
        </div>
      </ExploreSection>

      <ExploreSection title="How good a return was it?">
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <InsightPill label="Held for" value={`${yearsHeld.toFixed(1)} yr`} />
          {cashOnCashReturn != null && (
            <InsightPill label="Return on your cash" value={`${cashOnCashReturn >= 0 ? '+' : ''}${(cashOnCashReturn * 100).toFixed(0)}%`} tone={cashOnCashReturn >= 0 ? 'accent' : 'red'} />
          )}
        </div>
      {(roiOnPrice != null || roiOnOutlay != null) && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, margin: '16px 0' }}>
          {roiOnPrice != null && (
            <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: C.rL, padding: '14px 16px', textAlign: 'center' }}>
              <div style={{ fontSize: C.xs, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>ROI on purchase price</div>
              <div style={{ fontFamily: C.fontMono, fontSize: 22, fontWeight: 600, color: roiOnPrice >= 0 ? C.greenText : C.redText }}>
                {roiOnPrice >= 0 ? '+' : ''}{(roiOnPrice * 100).toFixed(1)}%
              </div>
              {annualizedRoiOnPrice != null && (
                <div style={{ fontSize: C.xs, color: C.faint, marginTop: 4 }}>
                  ≈ {annualizedRoiOnPrice >= 0 ? '+' : ''}{(annualizedRoiOnPrice * 100).toFixed(1)}%/yr
                </div>
              )}
            </div>
          )}
          {roiOnOutlay != null && (
            <div style={{ background: C.surface, border: `1px solid ${C.border}`, borderRadius: C.rL, padding: '14px 16px', textAlign: 'center' }}>
              <div style={{ fontSize: C.xs, fontWeight: 700, color: C.muted, textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>ROI on cash + CPF put in</div>
              <div style={{ fontFamily: C.fontMono, fontSize: 22, fontWeight: 600, color: roiOnOutlay >= 0 ? C.greenText : C.redText }}>
                {roiOnOutlay >= 0 ? '+' : ''}{(roiOnOutlay * 100).toFixed(1)}%
              </div>
              {annualizedRoiOnOutlay != null && (
                <div style={{ fontSize: C.xs, color: C.faint, marginTop: 4 }}>
                  ≈ {annualizedRoiOnOutlay >= 0 ? '+' : ''}{(annualizedRoiOnOutlay * 100).toFixed(1)}%/yr
                </div>
              )}
            </div>
          )}
        </div>
      )}
      {roiOnOutlay != null && roiOnPrice != null && (
        <p style={{ fontSize: C.xs, color: C.faint, lineHeight: 1.6, textAlign: 'center', margin: '0 0 8px' }}>
          The second number is usually bigger: your loan meant the profit above was earned on a smaller amount of your own money ({SGD(totalOutlay)}), not the full purchase price.
        </p>
      )}
      </ExploreSection>

      <ExploreSection title="Why some of it goes back to CPF">
        <p style={{ fontSize: C.sm, color: C.muted, lineHeight: 1.6, margin: 0 }}>
          CPF used on a property (principal + the interest it would&apos;ve earned had it stayed in your Ordinary Account) must be refunded to your CPF, not paid to you as cash. It&apos;s still your money, just locked in CPF instead of spendable today.
        </p>
      </ExploreSection>

      <ExploreSection title="Show the math" defaultOpen={false}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <Row label="Purchase price" value={SGD(purchasePrice)} />
          <Row label="+ BSD (auto-computed)" value={`+${SGD(bsdAtPurchase)}`} indent />
          {legalFeesAtPurchase > 0 && <Row label="+ Legal fees at purchase" value={`+${SGD(legalFeesAtPurchase)}`} indent />}
          {agentFeesAtPurchase > 0 && <Row label="+ Agent fees at purchase" value={`+${SGD(agentFeesAtPurchase)}`} indent />}
          {sunkCost > 0 && <Row label="+ Renovation / sunk costs" value={`+${SGD(sunkCost)}`} indent />}
          <Row label="+ Total mortgage interest paid" value={`+${SGD(totalInterestPaid)}`} indent />
          <Row label="True cost basis" value={SGD(trueCostBasis)} bold />
          {saleIsInFuture && (
            <p style={{ fontSize: C.xs, color: C.faint, lineHeight: 1.6, margin: '2px 0 0' }}>
              Since your sale date is in the future, interest paid = your today&apos;s-figure above + a clean forward projection to your sale date, not one long estimate spanning your whole ownership.
            </p>
          )}
          <div style={{ height: 10 }} />
          <Row label="Purchase price + fees" value={SGD(purchasePrice + purchaseFees)} />
          {loanTaken > 0 && <Row label="− Loan taken" value={`−${SGD(loanTaken)}`} indent />}
          {cpfPrincipalAtPurchase > 0 && <Row label="− CPF used (both of you, incl. any grant)" value={`−${SGD(cpfPrincipalAtPurchase)}`} indent />}
          <Row label="= Cash outlay (derived)" value={SGD(cashOutlay)} bold tone={cashOutlayUnclear ? 'red' : undefined} />
          {cashOutlayUnclear && (
            <p style={{ fontSize: C.xs, color: C.redText, lineHeight: 1.6, margin: '4px 0 0' }}>
              This came out negative. Your loan + CPF add up to more than the price and fees combined. Double-check those figures above.
            </p>
          )}
          <div style={{ height: 10 }} />
          <Row label="CPF used at purchase (incl. any grant)" value={SGD(cpfPrincipalAtPurchase)} />
          {cpfPrincipalTotal !== cpfPrincipalAtPurchase && (
            <Row label="+ CPF used for instalments" value={`${cpfPrincipalTotal >= cpfPrincipalAtPurchase ? '+' : '−'}${SGD(Math.abs(cpfPrincipalTotal - cpfPrincipalAtPurchase))}`} indent />
          )}
          <Row label="+ Accrued interest" value={`+${SGD(cpfAccruedInterest)}`} indent />
          <Row label="Total CPF refund due" value={SGD(totalCPFRefund)} bold />
        </div>
        <p style={{ fontSize: C.xs, color: C.faint, lineHeight: 1.6, marginTop: 14 }}>
          See <a href="/house/the-math" style={{ color: C.accent }}>the math</a> for the full formulas behind every number on this page.
        </p>
      </ExploreSection>
      </div>

      <SaveResultImage card={{
        tool: 'HouseMuch',
        title: 'Sale of your property: what you really made',
        verdict: isProfit ? 'Profit' : 'Loss',
        tone: isProfit ? 'good' : 'bad',
        headline: { label: 'True profit or loss', value: `${isProfit ? '+' : '−'}${SGD(Math.abs(trueProfitLoss))}` },
        sentence: `Sale proceeds minus everything the property cost, including mortgage interest, after ${yearsHeld.toFixed(1)} years.`,
        rows: [
          { label: 'Purchase price', value: SGD(purchasePrice) },
          { label: 'Selling costs', value: SGD(sellingCosts) },
          { label: 'Cash proceeds', value: SGD(cashProceeds) },
          { label: 'CPF refund', value: SGD(totalCPFRefund) },
          ...(cashOnCashReturn != null ? [{ label: 'Return on your cash', value: `${cashOnCashReturn >= 0 ? '+' : ''}${(cashOnCashReturn * 100).toFixed(0)}%` }] : []),
        ],
      }} />
    </div>
  )
}
