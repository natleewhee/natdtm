'use client'

import { useRouter } from 'next/navigation'
import { C } from '@/lib/shared/theme'
import ShellHeader from '@/components/shared/ShellHeader'
import MathTOC from '@/components/shared/MathTOC'
import { BSD_AS_OF, ABSD_AS_OF, SSD_AS_OF, SSD_REGIME_CUTOVER_DATE, HDB_MOP_YEARS } from '@/lib/house/stampDuty'
import { CPF_OA_RATE } from '@/lib/house/calc'

function slug(title: string) {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}
function Section({ title, children, noBorder }: { title?: any; children?: any; noBorder?: any; }) {
  return (
    <div id={title ? slug(title) : undefined} style={{ paddingTop: 36, borderTop: noBorder ? 'none' : `1px solid ${C.border}`, marginTop: noBorder ? 0 : 8, scrollMarginTop: 80 }}>
      {title && <h2 style={{ fontFamily: C.fontDisplay, fontSize: 22, color: C.primary, margin: '0 0 16px', lineHeight: 1.3 }}>{title}</h2>}
      {children}
    </div>
  )
}
function P({ children }: { children?: any; }) {
  return <p style={{ fontSize: C.base, color: C.text, lineHeight: 1.8, margin: '0 0 14px' }}>{children}</p>
}
function Formula({ children }: { children?: any; }) {
  return (
    <div style={{ fontFamily: C.fontMono, fontSize: 12, color: C.text, lineHeight: 1.8, margin: '10px 0', padding: '12px 14px', background: C.bg, borderRadius: 8, border: `1px solid ${C.border}`, whiteSpace: 'pre-wrap' }}>
      {children}
    </div>
  )
}
function Caveat({ children }: { children?: any; }) {
  return (
    <div style={{ fontSize: 13, color: C.muted, lineHeight: 1.6, padding: '12px 16px', background: C.surface, borderRadius: 8, borderLeft: `3px solid ${C.accent}`, marginTop: 10 }}>
      {children}
    </div>
  )
}

export default function HouseTheMathPage() {
  const router = useRouter()
  return (
    <div style={{ minHeight: '100vh', background: C.bg, fontFamily: C.fontBody }}>
      <ShellHeader title="The Math" breadcrumb="HouseMuch" onBack={() => router.back()} />

      <div style={{ maxWidth: 720, margin: '0 auto', padding: '40px 24px 80px' }}>
        <h1 style={{ fontFamily: C.fontDisplay, fontSize: 32, color: C.primary, margin: '0 0 8px' }}>How I calculate your true profit/loss</h1>
        <p style={{ fontSize: C.base, color: C.muted, margin: '0 0 8px' }}>
          Sale price minus purchase price isn&apos;t your real return. Here&apos;s every formula behind the number.
        </p>

        <MathTOC items={[
          { id: 'why-not-just-sale-minus-purchase', label: 'Why not just sale − purchase' },
          { id: 'cash-outlay-derived-not-asked-for', label: 'Cash outlay' },
          { id: 'mortgage-amortization', label: 'Mortgage amortization' },
          { id: 'cpf-accrued-interest', label: 'CPF accrued interest' },
          { id: 'projecting-a-future-sale', label: 'Projecting a future sale' },
          { id: 'true-profitloss', label: 'True profit/loss' },
          { id: 'buyers-stamp-duty-bsd', label: 'BSD' },
          { id: 'sellers-stamp-duty-ssd', label: 'SSD' },
          { id: 'additional-buyers-stamp-duty-absd', label: 'ABSD' },
          { id: 'hdb-minimum-occupation-period', label: 'HDB MOP' },
          { id: 'joint-loans', label: 'Joint loans' },
          { id: 'buying-your-next-place', label: 'Buying next' },
          { id: 'how-much-can-i-buy', label: 'How much can I buy' },
          { id: 'limitations', label: 'Limitations' },
        ]} />

        <Section noBorder>
          <h2 style={{ fontFamily: C.fontDisplay, fontSize: 22, color: C.primary, margin: '0 0 16px' }} id="why-not-just-sale-minus-purchase">Why not just sale − purchase</h2>
          <P>Most people compute their house &quot;profit&quot; as sale price minus purchase price and stop there. Two things that math misses, both of which change the real number a lot:</P>
          <P><strong>Money you paid along the way that never comes back</strong>: mortgage interest, stamp duties, renovation, selling costs. These are real cash out the door that a naive sale-minus-purchase number ignores entirely.</P>
          <P><strong>CPF isn&apos;t cash.</strong> Any CPF used on the property (for the downpayment or the monthly instalments) has to be refunded to your CPF account when you sell, plus the interest it would have earned had it stayed there. That refund is still your money, but it lands back in CPF, not your bank account. A lot of people mentally count it as spendable profit and are surprised when it isn&apos;t.</P>
        </Section>

        <Section title="Cash outlay (derived, not asked for)">
          <P>Cash outlay at purchase isn&apos;t a field you fill in. It&apos;s worked out from numbers you can look up exactly: your purchase price, your loan amount, and your CPF principal used (from your CPF statement). Whatever wasn&apos;t covered by the loan or CPF must have been cash:</P>
          <Formula>{`Cash outlay = (Purchase price + Purchase fees) − Loan taken − CPF used

Purchase fees = BSD (auto-computed) + Legal fees + Agent fees`}</Formula>
          <P>BSD at purchase is computed the same way as BSD on a new purchase in the &quot;buying next&quot; section below. See the BSD formula further down this page. Legal and agent fees are self-reported since they aren&apos;t government-set.</P>
          <Caveat>If your loan + CPF add up to more than the price + fees, cash outlay comes out negative. That&apos;s not a valid real-world result, it&apos;s a signal one of those figures was mistyped. The results page flags this rather than silently showing a wrong number.</Caveat>
        </Section>

        <Section title="Mortgage amortization">
          <P>Standard reducing-balance formula, the same one banks use for your monthly instalment:</P>
          <Formula>{`Monthly instalment = P × r(1+r)ⁿ / ((1+r)ⁿ − 1)

  P = loan principal
  r = monthly interest rate (annual rate ÷ 12)
  n = total number of monthly instalments (tenure × 12)`}</Formula>
          <P>Outstanding balance at any point in time uses the same variables, plus <em>t</em> for months elapsed since the loan started:</P>
          <Formula>{`Outstanding balance = P × [(1+r)ⁿ − (1+r)ᵗ] / [(1+r)ⁿ − 1]`}</Formula>
          <P>Total interest paid to date = (monthly instalment × months elapsed) − (loan taken − outstanding balance).</P>
          <Caveat>This assumes one constant rate for the whole holding period. If you refinanced or made lump-sum prepayments, your real outstanding balance will differ. Use the &quot;I know the real number&quot; override on the results page instead of the computed estimate.</Caveat>
        </Section>

        <Section title="CPF accrued interest">
          <P>By law, CPF used for a property (principal used for the downpayment and/or monthly instalments) must be refunded to your CPF Ordinary Account when you sell, plus the interest that money would have earned had it never left CPF. I approximate that as:</P>
          <Formula>{`CPF used at purchase:  amount × [(1 + ${CPF_OA_RATE * 100}%)^(years held) − 1]
CPF used each month:   the same, from that month's own date, added up over every instalment`}</Formula>
          <P>The monthly figure you enter is treated as the average since you bought, up to the instalment itself, and it stops when the loan ends. If you enter today&apos;s CPF principal from the portal instead, whatever it holds beyond the CPF used at purchase is spread evenly over the months since.</P>
          <P>If you received a CPF Housing Grant (HDB only), fold it into &quot;CPF used at purchase&quot;. Grants are refunded to CPF with accrued interest the same way as any other CPF principal, so there&apos;s no separate field for it.</P>
          <Caveat>This is a flat-rate approximation. A steady monthly average stands in for your real withdrawals, and the Ordinary Account rate has occasionally differed from {CPF_OA_RATE * 100}% historically. Log into your CPF account for the exact figure and use the override field once you have it.</Caveat>
        </Section>

        <Section title="Projecting a future sale">
          <P>If your sale date is in the future, the override fields above (outstanding loan balance, interest paid, CPF principal, CPF accrued interest) don&apos;t ask for their value <em>at sale</em>. That&apos;s a fact that doesn&apos;t exist yet. They ask for their value <strong>today</strong>, which you can always check (banking app, CPF portal), no matter how long ago you bought or how far off your sale is.</P>
          <P>The calculation then runs in two stages instead of one long purchase-to-sale estimate:</P>
          <Formula>{`Stage 1 (purchase → today): the formulas above, evaluated up to today.
  Use your override here if you have it; otherwise the computed
  estimate is used, same as always.

Stage 2 (today → sale): the same formulas continue forward from
  today's real (or estimated) balance/principal, for the remaining
  months until your sale date.

  Loan balance at sale = Outstanding balance formula, restarted with
    P = today's balance, n = remaining tenure, t = months from today to sale

  CPF accrued interest at sale = today's accrued interest
    + (today's principal + interest) × [(1 + ${CPF_OA_RATE * 100}%)^(years from today to sale) − 1]
    + interest on the instalments CPF pays between today and the sale

  Interest paid at sale = today's interest paid + interest paid
    during stage 2, using the same instalment-minus-principal-repaid
    logic as the amortization section above, scoped to stage 2 only`}</Formula>
          <P>If your sale date is today or already in the past, stage 2 simply doesn&apos;t run. Today&apos;s figures already <em>are</em> your at-sale figures, and nothing is projected.</P>
          <Caveat>Stage 2 assumes you keep paying the same instalment on the same schedule, and that CPF keeps paying the same amount each month until the sale. If your circumstances change (a repricing, a prepayment, more CPF servicing) the further out your sale date is, the more this projection will drift. Check back closer to your actual sale for a tighter number.</Caveat>
        </Section>

        <Section title="True profit/loss">
          <P>This is the property&apos;s own economic return, deliberately independent of how you financed it:</P>
          <Formula>{`True profit/loss = (Sale price − selling costs) − (Purchase price + purchase fees + sunk costs + total mortgage interest paid)`}</Formula>
          <P>Notice CPF principal doesn&apos;t appear anywhere in that formula. It isn&apos;t a cost. It comes back to you, just into CPF instead of cash. Whether you paid cash, CPF, or a bank loan doesn&apos;t change whether the <em>property</em> made or lost money; it only changes how much of that gain is spendable today versus locked back in CPF. That&apos;s why the results page always shows both true profit/loss <em>and</em> cash proceeds side by side, never collapsed into one number.</P>
          <P>The results page also shows two ROI figures on top of the dollar amount, the same profit, divided two different ways:</P>
          <Formula>{`ROI on purchase price = True profit/loss ÷ Purchase price

ROI on cash + CPF put in = True profit/loss ÷ (Cash outlay + CPF used)`}</Formula>
          <P>The second is usually the bigger number. If you took a loan, your own money (cash + CPF) was smaller than the full purchase price, so the same dollar profit spread over that smaller base is a leveraging effect, not a calculation error. Neither figure accounts for the time value of money (a 20% return over 2 years isn&apos;t the same as 20% over 10). See <em>Limitations</em> below.</P>
        </Section>

        <Section title="Buyer's Stamp Duty (BSD)">
          <P>Tiered on purchase price or market value, whichever is higher, on the same schedule for HDB and private property. Used twice on this page: auto-computed into your original purchase fees above, and auto-computed again on the new price if you use the &quot;buying next&quot; section:</P>
          <Formula>{`First S$180,000    → 1%
Next S$180,000     → 2%
Next S$640,000     → 3%
Next S$500,000     → 4%
Next S$1,500,000   → 5%
Remaining amount   → 6%`}</Formula>
          <Caveat>Rates as of {BSD_AS_OF}. Government stamp duty schedules change at Budget announcements or ad-hoc cooling measures. Verify against IRAS before relying on this for a real transaction.</Caveat>
        </Section>

        <Section title="Seller's Stamp Duty (SSD)">
          <P>Private residential property only. HDB flats are governed by the Minimum Occupation Period instead, not SSD. Applied to sale price based on how long you held the property, and which schedule applies depends on your <em>purchase</em> date, not your sale date:</P>
          <Formula>{`Bought on/after ${SSD_REGIME_CUTOVER_DATE} (current):
  Held ≤ 1 year   → 16%
  Held 1–2 years  → 12%
  Held 2–3 years  → 8%
  Held 3–4 years  → 4%
  Held > 4 years  → 0%

Bought before ${SSD_REGIME_CUTOVER_DATE} (old schedule):
  Held ≤ 1 year   → 12%
  Held 1–2 years  → 8%
  Held 2–3 years  → 4%
  Held > 3 years  → 0%`}</Formula>
          <Caveat>Rates as of {SSD_AS_OF}. The government extended the SSD holding period from 3 to 4 years and raised every tier effective {SSD_REGIME_CUTOVER_DATE}. This is exactly the kind of rate that gets revised in cooling measures, so verify against IRAS, especially for a recent purchase.</Caveat>
        </Section>

        <Section title="Additional Buyer's Stamp Duty (ABSD)">
          <P>ABSD only applies when <em>buying</em> your next place, not when selling. I don&apos;t try to compute this one: eligibility depends on citizenship, entity structure, existing property count, and remission schemes (e.g. married couples buying jointly) that would take a lot more input to model correctly. Instead, the &quot;buying next&quot; section shows a reference table of current rates next to a field where you enter your own figure:</P>
          <Formula>{`Singapore Citizen, 1st property   → 0%
Singapore Citizen, 2nd property   → 20%
Singapore Citizen, 3rd+ property  → 30%
Permanent Resident, 1st property  → 5%
Permanent Resident, 2nd property  → 30%
Permanent Resident, 3rd+ property  → 35%
Foreigner, any property           → 60%
Entity (company / trustee)         → 65%`}</Formula>
          <Caveat>Reference rates as of {ABSD_AS_OF}, before any remission. Verify your exact bracket on IRAS.</Caveat>
        </Section>

        <Section title="HDB Minimum Occupation Period">
          <P>HDB flats legally can&apos;t be sold before {HDB_MOP_YEARS} years from purchase. This is a hard legal restriction, not a cost, so it&apos;s shown as a warning rather than folded into any of the money figures above. If your sale date is less than {HDB_MOP_YEARS} years after your purchase date, the results page flags it clearly; the numbers still calculate for planning purposes.</P>
        </Section>

        <Section title="Joint loans">
          <P>For a loan taken out with someone else, everything above (purchase price, BSD, the loan amount, mortgage amortization, SSD) stays the real, whole-property figure, because that math needs the actual numbers to be correct. A single &quot;your share&quot; percentage scales the figures that are pure property/loan economics (they never touch CPF, so they scale cleanly):</P>
          <Formula>{`Your true profit/loss    = true profit/loss    × your share
Your outstanding balance = outstanding balance × your share
Your monthly instalment  = monthly instalment  × your share`}</Formula>
          <P>Cash outlay (at purchase) is different: it&apos;s each owner&apos;s own real contribution, so it&apos;s computed per-owner rather than just scaled:</P>
          <Formula>{`Your cash outlay = (purchase price + fees − loan taken) × your share − your own CPF used`}</Formula>
          <P>Cash proceeds (at sale) split two ways, toggled at the top of the results:</P>
          <Formula>{`By ownership share (default):
  Your cash proceeds = cash proceeds × your share

By cash outlay at purchase:
  Your cash proceeds = cash proceeds × (your cash outlay ÷ total cash outlay of both owners)`}</Formula>
          <Caveat>CPF principal is NOT scaled by your share. CPF withdrawals are tracked per person by CPF Board, so each owner enters their own CPF used at purchase separately. Cash proceeds are the household total AFTER both owners&apos; CPF has already been refunded off the top, so CPF is never counted twice and never pooled with cash. The &quot;by cash outlay&quot; split mode falls back to the ownership-share split if either owner&apos;s cash outlay comes out negative or zero (e.g. CPF + loan already covered their full share).</Caveat>
        </Section>

        <Section title="Buying your next place">
          <P>Funds required = new downpayment (new price − new loan amount) + BSD on the new price + any ABSD you enter + other fees. Funds available = cash proceeds and CPF refund carried forward from the sale above, plus any extra cash or CPF you choose to add.</P>
          <Formula>{`Gap = Funds required − Funds available

Gap > 0  → shortfall (you need to find more)
Gap ≤ 0  → surplus (money left over)`}</Formula>
          <Caveat>Cash and CPF are treated as interchangeable here for simplicity. In practice, some costs may need to be paid in cash specifically depending on your CPF withdrawal limits. Confirm the split with your banker or lawyer before relying on this for a real purchase.</Caveat>
        </Section>

        <Section title="How much can I buy">
          <P>The <a href="/house/afford" style={{ color: 'inherit' }}>affordability page</a> works backwards from your income, debts, cash and CPF to the largest price every test allows. Two ratios cap the monthly repayment, both on gross income and both measured at a stress-test rate rather than the rate you expect to pay:</P>
          <Formula>{`TDSR budget = 55% × gross income − existing loan repayments   (bank loans; TDSR does not apply to an HDB loan)
MSR budget  = 30% × gross income                               (HDB flats and ECs only)
Stress rate = the higher of your rate and 4% (bank) or 3% (HDB loan)
Allowed repayment = the smaller of the two

Largest loan = PV(allowed repayment, stress rate, tenure)
             = payment × (1 − (1 + r)^−n) ÷ r      r = rate ÷ 12, n = months`}</Formula>
          <P>Then the price is found by testing prices until the upfront money runs out. At a price P the loan is the smaller of the income-based loan and the loan-to-value cap × P. The rest is paid from cash and CPF:</P>
          <Formula>{`Upfront = (P − loan) + BSD(P) + ABSD × P + legal fees
Cash needed = Upfront − CPF OA
              (CPF can pay the downpayment, both stamp duties and legal fees;
               a bank loan needs a minimum cash share of P on top of that)`}</Formula>
          <P>The loan-to-value cap and the cash share follow MAS for bank loans and HDB for HDB loans:</P>
          <Formula>{`Bank loan, no other home loan      75% of the price, at least 5% in cash
  … tenure over 30 years (25 for an HDB flat) or running past age 65
                                    55%, at least 10% in cash
Bank loan, one other home loan      45% (25% if long or past 65), at least 25% in cash
Bank loan, two or more              35% (15%), at least 25% in cash
HDB loan                            75%, no cash minimum (CPF can pay the rest)

Longest tenure: bank 35 years (30 for an HDB flat); HDB loan 25 years, no
later than age 65, and ending 20 years before the lease does. Joint buyers
use the income-weighted average age.

An HDB loan also needs household income of S$16,000 a month or less
(S$8,000 for a single buying alone). Above that, the page warns you that
you would need a bank loan.`}</Formula>
          <P>For an HDB flat you can add HDB grants. They are paid into CPF for the flat&apos;s price, so they go towards the downpayment before your own CPF and cash:</P>
          <Formula>{`Enhanced CPF Housing Grant   S$120,000 at up to S$1,500 a month household income,
                             falling to S$5,000 at S$9,000; none above (new or resale)
Family grant (resale)        S$80,000 for 2- to 4-room, S$50,000 for 5-room or bigger,
                             household income up to S$16,000 a month
Proximity grant (resale)     S$30,000 living with parents or child, S$20,000 within 4 km

A first-timer single aged 35 or older gets half of each: the Enhanced grant on
half the income bands (S$4,500 at most), S$40,000 or S$25,000 for a resale flat
(income up to S$8,000), and S$15,000 or S$10,000 to live with or near parents.`}</Formula>
          <Caveat>Checked against MAS&apos;s housing-loan explainers and HDB&apos;s &quot;Credit to finance a flat purchase&quot; page on 1 Jan 2027, and recorded in this project&apos;s statutory register with the TDSR and stamp-duty schedules. You can still type a stricter LTV or cash share if your lender quotes one. Not modelled: the half grants for a first-timer and second-timer couple, the haircut banks apply to bonuses and variable income, and the cut HDB makes when the lease left is short. The result is a ceiling from the rules, not a suggestion to borrow it.</Caveat>
        </Section>

        <Section title="Limitations">
          <P>This calculator doesn&apos;t account for: resale levies (if applicable to your HDB situation), rental income if the property was ever tenanted, changes in property tax during your holding period, or agent commission on the purchase side if you used one to buy. The mortgage-rate assumption is a single constant rate for the whole holding period; refinancing isn&apos;t modelled, which is exactly what the outstanding-balance override field on the results page is for. Both ROI figures are shown as simple total returns AND as an annualized (CAGR-style) rate alongside them, so a 20% return over 2 years and a 20% return over 10 years read very differently once you look at the per-year figure.</P>
        </Section>

        <div style={{ marginTop: 40, padding: 20, background: C.surface, borderRadius: C.rL, border: `1px solid ${C.border}`, fontSize: C.xs, color: C.faint, lineHeight: 1.7 }}>
          This tool is for educational purposes only. It does not constitute financial or legal advice. All figures are estimates. Consult a MAS-licensed financial adviser, a conveyancing lawyer, and IRAS/CPF Board directly before making any property decision.
        </div>
      </div>
    </div>
  )
}
