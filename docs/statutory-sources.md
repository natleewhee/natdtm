# Statutory constants — source register

Every hard-coded Singapore statutory figure in the calculation engines, with
its authoritative source and the date it was last verified. `src/lib/shared/statutory-currency.test.ts`
asserts this file stays current and lists every `*_AS_OF` marker in the code.

**Audit date: 2026-11-30**

`src/lib/shared/statutory-currency.test.ts` fails CI when this audit is more
than ~3 months old, when anything is left under *Open discrepancies*, or when
an entry under *Scheduled changes* has reached its effective date while still
`pending`. The 2026-11-30 audit re-read every IRAS, MOM, HDB, LTA/OneMotoring
and CPF Board page cited below. The one exception is CPF Board's allocation
PDFs, which could not be fetched; those rows keep their 2026-11-26 date and
say so.

When re-verifying: check each source URL, update the value **and** its
`*_AS_OF` marker in the code if it changed, update the "Verified" column and
the Audit date above, and move any resolved discrepancy out of the section
at the bottom.

---

## Everyday prices — `src/lib/shared/kopi.ts` (not statutory; for the Kopi converter only)

| Item | Value | Source | Checked |
|---|---|---|---|
| Kopi with condensed milk, chicken rice | S$1.45, S$4.25 (average retail prices, October 2026) | SingStat table [M213761](https://tablebuilder.singstat.gov.sg/table/TS/M213761), read through a [third-party copy](https://tripcabinet.com/blog/singapore-food-prices-in-rupees) because the table needs a browser; a [second copy](https://themoneybees.co/calculators/eating-out-vs-cooking) of the August 2026 figures gives S$1.44 and S$4.23 | 2027-01-02 |
| Short MRT ride | S$1.40 (adult card fare, up to 3.2 km, from 26 December 2026) | [Public Transport Council](https://www.ptc.gov.sg/fares/public-transport-fares-and-passes/) | 2027-01-02 |

## Income tax — `src/lib/tax/calc.ts` (`TAX_RATES_AS_OF = '2026-01-01'`)

| Constant | Value | Source | Verified |
|---|---|---|---|
| `TAX_BANDS` | Resident progressive schedule, YA2024 onwards (0% to 24%, top rates 23% on $500k–1M and 24% above $1M) | [IRAS — Individual income tax rates](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-rates/individual-income-tax-rates) | 2026-11-30 ✓ |
| `PERSONAL_RELIEF_CAP` | $80,000 per YA (unchanged since YA2018) | [IRAS — Personal income tax relief cap](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/personal-income-tax-relief-cap) | 2026-11-30 ✓ |
| `SRS_CAP_CITIZEN_PR` / `SRS_CAP_FOREIGNER` | $15,300 / $35,700 (unchanged since 2016) | [IRAS — SRS contributions](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/special-tax-schemes/srs-contributions) | 2026-11-30 ✓ |
| `RSTU_RELIEF_CAP_SELF` / `_FAMILY` | $8,000 / $8,000 | [IRAS — CPF cash top-up relief](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/central-provident-fund-(cpf)-cash-top-up-relief) | 2026-11-30 ✓ |
| `FAMILY_INCOME_LIMIT` (`src/lib/tax/optimise.ts`) | $8,000: the most a spouse or sibling may have earned the year before for a cash top-up to them to earn relief (was $4,000 up to YA 2024). Also encoded: MediSave cash top-ups share the $8,000 self cap from 1 Jan 2022, and top-ups attracting a Matched MediSave grant get no relief for top-ups made from 1 Jan 2026 | [IRAS — CPF cash top-up relief](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/central-provident-fund-(cpf)-cash-top-up-relief), [IRAS — CPF relief for employees](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/central-provident-fund(cpf)-relief-for-employees) | 2026-11-30 ✓ |
| `EARNED_INCOME_RELIEF`, `CHILD_RELIEF`, `NSMAN_RELIEF` | $1k/$6k/$8k by age; $4k; $1.5k–$5k | [IRAS — Tax reliefs](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs) | 2026-11-30 ✓ |
| `PARENT_RELIEF_*`, `HANDICAPPED_PARENT_RELIEF_*`, `PARENT_RELIEF_MAX_DEPENDANTS`, `PARENT_RELIEF_INCOME_LIMIT` | Parent Relief $9,000 (living with) / $5,500 (not); Parent Relief (Disability, formerly Handicapped Parent Relief) $14,000 / $10,000; up to 2 dependants across both; dependant 55+ with annual income up to $8,000 (not modelled, hint text only). Shared claimants split by agreed apportionment; IRAS's example caps the combined claim for one parent at the full amount. Per IRAS for YA 2026 (conditions met in 2025) | [IRAS — Parent Relief / Parent Relief (Disability)](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/tax-reliefs-rebates-and-deductions/tax-reliefs/parent-relief-parent-relief-(disability)) (the URL the spec gave, `.../parent-relief-handicapped-parent-relief`, returns only the page shell; IRAS now names the page by the canonical URL shown) | 2026-12-01 ✓ |

Personal Income Tax Rebate: IRAS's tax-rates page (checked 2026-11-30) lists a rebate for YA 2024 (50%, capped at S$200) and YA 2025 (60%, capped at S$200) and none for YA 2026, which matches the engine applying no rebate.

## CPF — `src/lib/retire/cpf.ts` (`CPF_RATES_AS_OF = '2026-01-01'`)

| Constant | Value | Source | Verified |
|---|---|---|---|
| `CPF_OW_CEILING` | $8,000/month (from 1 Jan 2026; phase-in from $6,000). Stays $8,000 in 2027: CPFB calls 2026 "the last round of increase" and lists no 2027 change | [CPFB — OW ceiling](https://www.cpf.gov.sg/service/article/what-is-the-ordinary-wage-ow-ceiling), [CPFB — CPF changes in 2026](https://www.cpf.gov.sg/member/infohub/news/news-releases/cpf-related-changes-taking-place-in-2026-what-you-need-to-know) | 2026-11-30 ✓ |
| `CPF_ANNUAL_CEILING` | $102,000/year (unchanged since 2016) | [CPFB — CPF changes in 2026](https://www.cpf.gov.sg/member/infohub/news/news-releases/cpf-related-changes-taking-place-in-2026-what-you-need-to-know) | 2026-11-30 ✓ |
| `CPF_RATE_SCHEDULE` (2026) — 55 and below | total 37% (17% employer + 20% employee), split by age: ≤35 OA 23 / SA 6 / MA 8; 35–45 OA 21 / SA 7 / MA 9; 45–50 OA 19 / SA 8 / MA 10; 50–55 OA 15 / SA 11.5 / MA 10.5 (CPF ratios .6217/.1621/.2162, .5677/.1891/.2432, .5136/.2162/.2702, .4055/.3108/.2837) | [CPFB — Contribution rates from 1 Jan 2026](https://www.cpf.gov.sg/service/article/what-are-the-changes-to-the-cpf-contribution-rates-for-senior-workers-from-1-january-2026), [CPFB — Allocation rates from 1 Jan 2026 (PDF)](https://www.cpf.gov.sg/service/sfc/servlet.shepherd/document/download/069IW000005qFrJYAU) | 2026-11-26 ✓ (2026 total/employer/employee rates re-verified 2026-11-30 against the CPFB contribution table; allocation splits not re-verified on 2026-11-30: allocation PDF could not be fetched) |
| `CPF_RATE_SCHEDULE` (2026) — above 55 to 60 | total 34% (16% + 18%); OA 12 / RA 11.5 / MA 10.5 (.353 / .3382 / .3088) | same | 2026-11-26 ✓ (rates re-verified 2026-11-30 where listed in the CPFB contribution table; allocation not re-verified on 2026-11-30: allocation PDF could not be fetched) |
| `CPF_RATE_SCHEDULE` (2026) — above 60 to 65 | total 25% (12.5% + 12.5%); OA 3.5 / RA 11 / MA 10.5 (.14 / .44 / .42) | same | 2026-11-26 ✓ (rates re-verified 2026-11-30 where listed in the CPFB contribution table; allocation not re-verified on 2026-11-30: allocation PDF could not be fetched) |
| `CPF_RATE_SCHEDULE` — above 65 to 70 / above 70 (both years) | 16.5% (9 + 7.5); OA 1 / RA 5 / MA 10.5 (.0607 / .303 / .6363) · 12.5% (7.5 + 5); OA 1 / RA 1 / MA 10.5 (.08 / .08 / .84) | same | 2026-11-26 ✓ (rates re-verified 2026-11-30 where listed in the CPFB contribution table; allocation not re-verified on 2026-11-30: allocation PDF could not be fetched) |
| `CPF_RATE_SCHEDULE` (2027) — above 55 to 60 / above 60 to 65 | 35.5% (16.5% + 19%); OA 12 / RA 13 / MA 10.5 (.3382 / .3661 / .2957) · 26% (13% + 13%); OA 3.5 / RA 12 / MA 10.5 (.1347 / .4615 / .4038). Other bands unchanged from 2026 | [CPFB — Changes from 1 Jan 2027](https://www.cpf.gov.sg/service/article/what-are-the-changes-to-the-cpf-contribution-rates-for-senior-workers-that-will-take-effect-from-1-january-2027), [CPFB — Allocation rates from 1 Jan 2027 (PDF)](https://www.cpf.gov.sg/content/dam/web/employer/employer-obligations/documents/jan2027cpfallocationrates.pdf) | 2026-11-26 ✓ (total/employer/employee rates re-verified 2026-11-30; allocation PDF not re-verified on 2026-11-30: PDF could not be fetched) |
| `CPF_OA_RATE` | 2.5% p.a. (Oct–Dec 2026 rate; also Q1 2026) | [CPFB — CPF interest rates](https://www.cpf.gov.sg/service/article/what-are-the-cpf-interest-rates) | 2026-11-30 ✓ |
| `CPF_SA_RATE` / `CPF_MA_RATE` | 4% p.a. (4% floor extended to 31 Dec 2027, CPFB release of 22 Sep 2026; SA/MA/RA all 4% for Oct–Dec 2026) | [CPFB — 4% floor extended to 31 Dec 2027](https://www.cpf.gov.sg/member/infohub/news/news-releases/government-extends-4-per-cent-interest-rate-floor-on-special-medisave-and-retirement-account-monies-until-31-december-2027), [CPFB — CPF interest rates](https://www.cpf.gov.sg/service/article/what-are-the-cpf-interest-rates) | 2026-11-30 ✓ |
| `CPF_EXTRA_*` (extra interest tiers/caps: +1% below 55 on $60k, +2%/+1% from 55 on $30k/$30k, OA sub-cap $20k) | as coded | [CPFB — CPF interest rates](https://www.cpf.gov.sg/service/article/what-are-the-cpf-interest-rates), [CPFB — Q1 2026 release](https://www.cpf.gov.sg/member/infohub/news/news-releases/cpf-interest-rates-from-1-january-to-31-march-2026-and-basic-healthcare-sum-for-2026) | 2026-11-30 ✓ |
| `CPF_FRS_BASE` / `CPF_FRS_BASE_YEAR` | $220,400 / 2026 (2025 was $213,000). CPFB has published the 2027 FRS (members turning 55 in 2027) as $228,200; the app's projection is 220,400 × 1.035 ≈ $228,114, S$86 (0.04%) lower, so the base is not re-pinned | [CPFB — How much is my Full Retirement Sum?](https://www.cpf.gov.sg/service/article/how-much-is-my-full-retirement-sum) | 2026-11-30 ✓ |
| `CPF_ERS_MULTIPLE` / `topUpCeiling` | Top-ups are accepted up to the current year's FRS below 55 and the current year's ERS (twice the FRS) from 55. CPF leaves RA interest out of the room calculation; the app counts it, which understates the room slightly | [CPFB — What are the retirement sums?](https://www.cpf.gov.sg/service/article/what-are-the-retirement-sums-basic-retirement-sum-brs-full-retirement-sum-frs-and-enhanced-retirement-sum-ers) | 2027-01-02 ✓ |
| `CPF_BHS_PUBLISHED` (last entry is `CPF_BHS_BASE` / `CPF_BHS_BASE_YEAR`) | $79,000 for 2026, $83,000 for 2027 (2025 was $75,500) | [CPFB — Basic Healthcare Sum 2026](https://www.cpf.gov.sg/member/infohub/news/news-releases/cpf-interest-rates-from-1-january-to-31-march-2026-and-basic-healthcare-sum-for-2026), [CPFB — Basic Healthcare Sum 2027](https://www.cpf.gov.sg/member/infohub/news/news-releases/cpf-interest-rates-from-1-january-to-31-march-2027-and-basic-healthcare-sum-for-2027), [HDB — same joint release](https://www.hdb.gov.sg/hdb-pulse/news/2026/cpf-interest-rates-from-1-january-to-31-march-2027-and-basic-healthcare-sum-for-2027) | 2026-12-26 ✓ |
| `CPF_WITHDRAWAL_AGE` / `CPF_MIN_WITHDRAWAL` (`src/lib/retire/access.ts`, `CPF_ACCESS_AS_OF = '2026-01-01'`) | From 55: savings above the Full Retirement Sum, or $5,000 if the FRS isn't met. The property pledge (setting aside the Basic Retirement Sum with a property) is not modelled | [CPFB — Withdrawals from 55 to 64](https://www.cpf.gov.sg/service/article/how-much-cpf-savings-can-i-withdraw-from-age-55-to-64) | 2026-12-26 ✓ |
| `CPF_PAYOUT_AGE` | 65 (born 1954 or later) | [CPFB — Guide to retirement planning](https://www.cpf.gov.sg/member/infohub/educational-resources/your-complete-guide-to-retirement-planning-in-singapore), [MOM — What is CPF](https://www.mom.gov.sg/employment-practices/central-provident-fund/what-is-cpf) | 2026-12-26 ✓ |

| Constant | Value | Source | Verified |
|---|---|---|---|
| `formRetirementAccount` / `creditAfter55` / `CPF_RA_SHORTFALL_OA_KEEP` | At 55 (SA closed from 2025): the RA is created from SA savings first, then OA, up to the FRS; SA above the FRS moves to the OA; OA above it stays there; short of the FRS, up to $5,000 stays in the OA. After 55, contributions meant for the RA go to the OA once the RA holds the FRS | [CPFB — Reaching age 55](https://www.cpf.gov.sg/member/retirement-income/milestones/reaching-age-55), [CPFB — Closure of the SA for members 55 and above](https://www.cpf.gov.sg/service/article/what-is-the-closure-of-special-account-for-members-aged-55-and-above-about) | 2027-01-01 ✓ |

`CPF_FRS_GROWTH_RATE` (3.5% p.a.) and `CPF_BHS_GROWTH_RATE` (4.75% p.a.) are the app's own forward-projection assumptions off the labeled base year, not statutory figures.

## CPF LIFE — `src/lib/retire/cpfLife.ts` (`CPF_LIFE_AS_OF = '2026-06-16'`)

RetireWell counts the CPF LIFE estimate in its verdict: the money that buys CPF LIFE leaves the pot you draw down, and the payout from 65 covers part of the monthly need (valued in retirement-year dollars). MyLedger's scenario planner does the same. CPF publishes no payout formula, so the estimate is read off CPF's illustration (linear between the sums, through zero) and scaled to the user's cohort by the ratio of that cohort's projected FRS to 2026's.

| Constant | Value | Source | Verified |
|---|---|---|---|
| `CPF_LIFE_TABLE_2026` | Standard Plan, male, members turning 55 in 2026. RA at 55 → monthly payout from 65 / from 70: BRS S$110,200 → S$950 / S$1,280; FRS S$220,400 → S$1,780 / S$2,380; ERS S$440,800 → S$3,440 / S$4,580 | [CPFB — How much CPF payouts can I get every month?](https://www.cpf.gov.sg/service/article/how-much-cpf-payouts-can-i-get-every-month) (last updated 16 Jun 2026) | 2027-01-01 ✓ |
| `CPF_LIFE_RA_GROWTH_55_TO_65` | 330,100 ÷ 220,400: CPF's own projection of the FRS from 55 to 65 in the same table, used to read the RA held when work stops (or at 65) back to 55 | same | 2027-01-01 ✓ |
| `payoutAtStartAge` / `CPF_LIFE_START_AGE_MIN` / `_MAX` | Payouts can start at any age from 65 to 70. Between the table's from-65 and from-70 figures the app steps by the same ratio each year (about 6% a year for the Full Retirement Sum: (2,380 ÷ 1,780)^(1/5)); this in-between step is the app's own reading, not a CPF figure | same | 2027-01-01 ✓ |

## SRS withdrawal — `src/lib/retire/srs.ts` (`SRS_AS_OF = '2026-01-01'`)

| Constant | Value | Source | Verified |
|---|---|---|---|
| `SRS_RETIREMENT_AGE` | 64 — the statutory retirement age from 1 Jul 2026, which is the penalty-free age locked in by a first SRS contribution made from then (63 for first contributions 1 Jul 2022–30 Jun 2026; 62 before) | [MOM — Retirement age](https://www.mom.gov.sg/employment-practices/retirement), [IRAS — Withdrawing from SRS](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/special-tax-schemes/withdrawing-from-srs) | 2026-11-30 ✓ |
| `SRS_WITHDRAWAL_TAXABLE_FRACTION` | 50% (from statutory retirement age, spread over up to 10 years) | [IRAS — Withdrawing from SRS](https://www.iras.gov.sg/taxes/individual-income-tax/basics-of-individual-income-tax/special-tax-schemes/withdrawing-from-srs) | 2026-11-30 ✓ |
| `SRS_EARLY_WITHDRAWAL_PENALTY_PCT` / `SRS_MAX_WITHDRAWAL_YEARS` | 5% / 10 years | same | 2026-11-30 ✓ |

## Stamp duty — `src/lib/house/stampDuty.ts`

| Constant | Value | Source | Verified |
|---|---|---|---|
| `BSD_TIERS` (`BSD_AS_OF = '2023-02-15'`) | 1%/2%/3%/4%/5%/6% on $180k/$360k/$1M/$1.5M/$3M/rest (residential; last revised 15 Feb 2023, still current) | [IRAS — Buyer's Stamp Duty](https://www.iras.gov.sg/taxes/stamp-duty/for-property/buying-or-acquiring-property/buyer's-stamp-duty-(bsd)) | 2026-11-30 ✓ |
| `ABSD_REFERENCE` (`ABSD_AS_OF = '2023-04-27'`) | SC 0/20/30%, PR 5/30/35%, Foreigner 60%, Entity 65% (last revised 27 Apr 2023, still current) | [IRAS — Additional Buyer's Stamp Duty](https://www.iras.gov.sg/taxes/stamp-duty/for-property/buying-or-acquiring-property/additional-buyer's-stamp-duty-(absd)) | 2026-11-30 ✓ |
| `calcSSD` schedules (`SSD_AS_OF = '2025-07-03'`, `SSD_REGIME_CUTOVER_DATE = '2025-07-04'`) | old: 12/8/4% over 3 yrs; new: 16/12/8/4% over 4 yrs (purchases on/after 4 Jul 2025) | [IRAS — Seller's Stamp Duty](https://www.iras.gov.sg/taxes/stamp-duty/for-property/selling-or-disposing-property/seller's-stamp-duty-(ssd)-for-residential-property) | 2026-11-30 ✓ |
| `HDB_MOP_YEARS` | 5 years | [HDB — Minimum Occupation Period](https://www.hdb.gov.sg/residential/selling-a-flat/eligibility) | 2026-11-30 ✓ |

## Upfront taxes on a new car — `src/lib/drive/calc.ts` (`ARF_AS_OF = '2023-02-15'`)

| Constant | Value | Source | Verified |
|---|---|---|---|
| `calcARF` | ARF on OMV: 100% of the first S$20,000, 140% of S$20,001–40,000, 190% of S$40,001–60,000, 250% of S$60,001–80,000, 320% above S$80,000 (COEs from 15 Feb 2023) | [OneMotoring — Tax structure](https://onemotoring.lta.gov.sg/content/onemotoring/home/buying/upfront-vehicle-costs/tax-structure.html) | 2027-01-01 ✓ |
| `EXCISE_DUTY_RATE` / `REGISTRATION_FEE` | 20% of OMV / S$350 | same | 2027-01-01 ✓ |
| `GST_RATE` (`exciseAndGst`) | 9% from 1 Jan 2024, levied on imports on the customs value plus all duties, so 20% + 9% × 120% = 30.8% of OMV | [IRAS — Prevailing GST rate](https://www.iras.gov.sg/taxes/goods-services-tax-(gst)/charging-gst-(output-tax)/when-to-charge-goods-and-services-tax-(gst)/prevailing-rate-of-9), [Singapore Customs — GST](https://www.customs.gov.sg/doing-business/valuation-duties-and-fees/goods-and-services-tax-gst/) | 2027-01-01 ✓ |

## PARF rebate — `src/lib/drive/calc.ts` (`PARF_AS_OF = '2026-02-16'`)

Two schedules, chosen by when the car's COE was issued (`parfRegimeFor` / `parfRegimeForAge`). `PARF_AS_OF` is the first day of the 2nd Feb 2026 COE bidding exercise, the first COE the revised schedule applies to.

| Constant | Value | Source | Verified |
|---|---|---|---|
| `PARF_SCHEDULES.revised2026` | 30% of ARF at ≤5yr, 25% / 20% / 15% / 10% / 5% at 6 / 7 / 8 / 9 / 10yr, nil after; cap **S$30,000**. Applies to COEs from the 2nd Feb 2026 bidding exercise onwards (and COE-exempt vehicles registered on/after 13 Feb 2026) | [LTA — Revision of PARF rebate schedule and cap (12 Feb 2026)](https://www.lta.gov.sg/content/ltagov/en/newsroom/2026/2/news-releases/revision-parf-rebate-schedule-cap.html) | 2026-11-30 ✓ |
| `PARF_SCHEDULES.legacy` | 75% of ARF at ≤5yr, 70% / 65% / 60% / 55% / 50% at 6 / 7 / 8 / 9 / 10yr, nil after; cap **S$60,000**, for cars registered 15 Feb 2023 to before the cutover (they keep it for life) | same | 2026-11-30 ✓ |
| `PARF_SCHEDULES.pre2023` (`PARF_CAP_FROM = '2023-02-15'`) | same percentages, **no cap**, for cars registered before 15 Feb 2023 | [OneMotoring — Tax structure](https://onemotoring.lta.gov.sg/content/onemotoring/home/buying/upfront-vehicle-costs/tax-structure.html) | 2026-11-30 ✓ |

## Vehicle Emissions Scheme — `src/lib/drive/calc.ts` (`VES_AS_OF = '2026-01-01'`)

| Constant | Value | Source | Verified |
|---|---|---|---|
| `VES_SCHEDULE` (2026) | Rebate (+) / surcharge (−) by band: A +S$22,500 · B 0 · C1 −S$7,500 · C2 −S$22,500 · C3 −S$35,000. Only EVs get rebates (hybrids moved to neutral or surcharge bands) | [OneMotoring — Tax structure](https://onemotoring.lta.gov.sg/content/onemotoring/home/buying/upfront-vehicle-costs/tax-structure.html), [LTA/NEA — Extension of VES and EEAI (Sep 2025)](https://www.lta.gov.sg/content/ltagov/en/newsroom/2025/9/news-releases/extension_of_ves_and_eeai_to_support_vehicle_electrification.html) | 2026-11-30 ✓ |
| `coe` in `public/data/cars.json` | COE category. Cat A: up to 1,600cc and up to 97kW, or up to 110kW if fully electric (COEs from the first May 2022 exercise); Cat B: above either. Read per car from LTA's Car Cost Update (Nov 2026 registrations); cars it doesn't list use the maker's engine size and power, and where that isn't known, Cat B | [LTA OneMotoring: COE](https://onemotoring.lta.gov.sg/content/onemotoring/home/buying/upfront-vehicle-costs/certificate-of-entitlement--coe-.html), [LTA Car Cost Update (PDF)](https://www.lta.gov.sg/content/dam/ltagov/who_we_are/statistics_and_publications/statistics/pdf/M032-Car_Cost_Update.pdf) | 2027-01-02 ✓ |
| `VES_SCHEDULE` (2027) | A +S$20,000 · B 0 · C1 −S$15,000 · C2 −S$30,000 · C3 −S$45,000; applied by date from 1 Jan 2027 | same | 2026-11-30 ✓ |
| `cars.json` `ves` | 2026 amount for each car's `vesBand` (fallback only; the engine derives VES from the band and date) | same | 2026-11-30 ✓ |

## EV Early Adoption Incentive — `src/lib/drive/calc.ts` (`EEAI_AS_OF = '2026-01-01'`, `EEAI_END = '2027-01-01'`)

| Constant | Value | Source | Verified |
|---|---|---|---|
| `calcEEAI` / `EEAI_CAPS` | 45% of ARF, capped by registration date: S$20,000 (2021–23), S$15,000 (2024–25), S$7,500 (2026); **ceases for registrations from 1 Jan 2027** | [OneMotoring — Tax structure](https://onemotoring.lta.gov.sg/content/onemotoring/home/buying/upfront-vehicle-costs/tax-structure.html), [LTA/NEA — Extension of VES and EEAI (Sep 2025)](https://www.lta.gov.sg/content/ltagov/en/newsroom/2025/9/news-releases/extension_of_ves_and_eeai_to_support_vehicle_electrification.html) | 2026-11-30 ✓ |
| `incentiveRepricing` / `repriceForToday` / `CATALOGUE_DEFAULT_PRICED_FOR` | A catalogue price is quoted for a registration month (`pricedFor` 'YYYY-MM', else `2026-12`; the LTA refresh stamps it from the Car Cost Update's month). It is moved by the net-ARF change between that month's VES and EEAI and today's (applied in `/drive/api/car-catalog` and the COE explainer). E.g. Tesla Model 3, OMV S$32,000: net ARF S$7,865 (2026) → S$16,800 (2027), +S$8,935 | OneMotoring tax structure and LTA/NEA release above | 2027-01-01 ✓ |

## COE fallback — `src/lib/drive/calc.ts` (`COE_FALLBACK_AS_OF = '2026-11-18'`)

`COE_FALLBACK` is a stale-data fallback only; the live figure comes from data.gov.sg's mirror of LTA's COE Bidding Results. Freshness is surfaced on `/drive/data-status`. Not re-verified here — it self-heals from the live feed.

## Home affordability — `src/lib/house/afford.ts` (`LENDING_RULES_AS_OF = '2026-08-24'`)

`LENDING_RULES_AS_OF` is the date of the last change to these rules (HDB's higher income ceilings for its loans, from 24 Aug 2026; before that, the loan LTV cut to 75% on 20 Aug 2024). The 55% TDSR (`AFFORD_TDSR_LIMIT`, same as `TDSR_LIMIT` in `drive/calc.ts`) and the BSD schedule (`calcBSD`, see Stamp duty above) are audited elsewhere in this register. The page lets the user type a stricter stress rate, LTV or cash share; the defaults below are the rules.

| Constant | Value | Source | Verified |
|---|---|---|---|
| `AFFORD_DEFAULTS.msrPct` | 30% of gross monthly income; applies only to HDB flats and ECs | [MAS — MSR and TDSR rules](https://www.mas.gov.sg/regulation/explainers/new-housing-loans/msr-and-tdsr-rules), [MAS — New housing loans](https://www.mas.gov.sg/regulation/explainers/new-housing-loans) | 2027-01-01 ✓ |
| `tdsrApplies` | TDSR applies to bank loans and not to HDB loans | [HDB — Credit to finance a flat purchase](https://www.hdb.gov.sg/residential/buying-a-flat/working-out-your-flat-budget/credit-to-finance-a-flat-purchase) | 2027-01-01 ✓ |
| `AFFORD_DEFAULTS.bankStressPct` / `hdbStressPct` | Banks: the higher of 4% p.a. and the loan's rate (OTP from 30 Sep 2022). HDB loans: the higher of 3% p.a. and HDB's rate (HLE applications from 30 Sep 2022) | [MAS — Measures of 30 Sep 2022](https://www.mas.gov.sg/news/media-releases/2022/measures-to-promote-sustainable-conditions-in-the-property-market-by-ensuring-prudent-borrowing-and-moderating-demand), HDB page above | 2027-01-01 ✓ |
| `BANK_LTV_LIMITS` | No other housing loan: 75% LTV with 5% minimum cash, or 55% with 10% cash; one outstanding: 45% / 25%, 25% cash; two or more: 35% / 15%, 25% cash. The lower figure applies when the tenure is over 30 years (25 for HDB flats) or the loan runs past age 65 (OTP from 6 Jul 2018) | [MAS — Loan tenure and LTV limits](https://www.mas.gov.sg/regulation/explainers/new-housing-loans/loan-tenure-and-loan-to-value-limits) | 2027-01-01 ✓ |
| `HDB_LOAN_LTV_PCT` | 75% (cut from 80% for complete resale applications and BTO exercises from 20 Aug 2024); no cash minimum | HDB page above; [Mothership — HDB loan LTV lowered to 75% (Aug 2024)](https://mothership.sg/2024/08/lower-hdb-loan-limit-grants) | 2027-01-01 ✓ |
| `HDB_LOAN_INCOME_CEILING` | An HDB loan needs household income of S$16,000 a month or less (families and joint singles), or S$8,000 for a single buying alone; raised from S$14,000 and S$7,000 for HDB Flat Eligibility letters applied for from 24 Aug 2026. The page warns past the ceiling and still shows the HDB-loan figures | [HDB — Increase in income ceilings (22 Aug 2026)](https://www.hdb.gov.sg/hdb-pulse/news/2026/increase-in-income-ceilings-and-greater-support-for-families-with-children), [its Annex A (PDF)](https://www.hdb.gov.sg/-/media/hdb-pulse/news/2026/increase-in-income-ceilings-and-greater-support-for-families-with-children/Annex-A.pdf?sc_lang=en), [Mothership — effective date](https://mothership.sg/2026/08/bto-income-ceiling/) | 2027-01-01 ✓ |
| `TENURE_LIMITS` | Bank loans: HDB flats up to 30 years, other homes (ECs included) up to 35. HDB loan: the shortest of 25 years, 65 minus the buyers' average age (joint buyers: income-weighted average age, per MAS), and the remaining lease minus 20 years (`hdbLeaseBuffer`, applied when the user enters the lease) | MAS and HDB pages above | 2027-01-01 ✓ |
| `cashNeeded` | CPF OA can pay the downpayment, BSD, ABSD and legal fees; only a bank loan's minimum cash share must be cash. For a completed home the stamp duty is paid in cash first and claimed back from CPF, which the page says | [CPF Board — property-related fees](https://www.cpf.gov.sg/service/article/which-property-related-fees-can-i-use-my-cpf-savings-for) | 2027-01-02 ✓ |

Not modelled: variable-income haircuts, the LTV cut banks make for a short lease, and the pro-rating of CPF use when the lease won't cover the youngest buyer to 95.

## HDB grants — `src/lib/house/grants.ts` (`HDB_GRANTS_AS_OF = '2026-08-24'`)

Counted on `/house/afford` only when the user picks who is buying. Modelled for first-timer couples and families, first-timer singles aged 35 or older, and the Proximity grant for anyone; the half grants for a first-timer and second-timer couple are not.

| Constant | Value | Source | Verified |
|---|---|---|---|
| `EHG_FAMILY_TABLE` | Enhanced CPF Housing Grant, first-timer couples and families, new or resale: S$120,000 at up to S$1,500 average monthly household income, falling by band to S$5,000 at S$8,501–9,000; none above S$9,000. Raised from S$80,000 for resale applications from 20 Aug 2024. Needs a buyer in continuous work for the 12 months before applying | [HDB — EHG amounts, couples and families (Aug 2024, PDF)](https://www.hdb.gov.sg/-/media/buying-a-flat/flat-grant-and-loan-eligibility/couples-and-families/enhanced-cpf-housing-grant/EHG-amount-Couples-and-Families-Aug-2024.pdf), [HDB — Letter to KEOs on the Aug 2024 measures](https://www.hdb.gov.sg/business/estate-agents-and-salespersons/letters-to-keos/Measures-to-Cool-the-HDB-Resale-Market-and-Provide-Greater-Support-for-First-time-Home-Buyers), [CPFB — Guide to the EHG and PHG](https://www.cpf.gov.sg/member/infohub/educational-resources/a-guide-to-enhanced-cpf-housing-and-proximity-grant) | 2027-01-01 ✓ |
| `FAMILY_GRANT` | CPF Housing Grant for resale flats, first-timer families: S$80,000 (2- to 4-room), S$50,000 (5-room or bigger), for resale applications from 14 Feb 2023; household income ceiling S$16,000 a month (S$14,000 before 24 Aug 2026) | [MOF — Budget 2023 Annex E-1 (PDF)](https://www.mof.gov.sg/docs/librariesprovider3/budget2023/download/pdf/annexe1.pdf), [HDB MyNiceHome — HDB grants guide](https://www.mynicehome.gov.sg/get-started/hdb-grants-guide/) | 2027-01-01 ✓ |
| `PROXIMITY_GRANT` | Proximity Housing Grant, resale flats, couples and families: S$30,000 living with parents or child, S$20,000 within 4 km | CPFB guide and MyNiceHome above | 2027-01-01 ✓ |
| `EHG_SINGLES_TABLE` | EHG (Singles), first-timer single aged 35+ (or single child 35+ buying with parents): S$60,000 at up to S$750 average monthly income, falling by band to S$2,500 at S$4,251–4,500; none above S$4,500 | [HDB — EHG amounts, singles (Aug 2024, PDF)](https://www.hdb.gov.sg/-/media/buying-a-flat/flat-grant-and-loan-eligibility/singles/enhanced-cpf-housing-grant/EHG-amount-Singles-Aug-2024.pdf) | 2027-01-01 ✓ |
| `SINGLES_GRANT` / `PROXIMITY_GRANT_SINGLES` | Resale flats, first-timer singles: S$40,000 (2- to 4-room), S$25,000 (5-room), income up to S$8,000; Proximity grant S$15,000 living with parents, S$10,000 within 4 km | MOF Budget 2023 Annex E-1 and MyNiceHome above | 2027-01-01 ✓ |

## Open discrepancies

Wrong shipping constants that are known but not yet fixed. **This section must be
empty for CI to pass**: fixing a value changes calculator output, so each entry is
a follow-up to do now, not a note to leave. Format: one numbered item each.

None.

## Resolved discrepancies

- **2026-11-30** — `ABSD_REFERENCE` listed PRs as "2nd+ 30%"; IRAS's rate for a PR's 3rd and subsequent residential property is 35% (from 27 Apr 2023). The reference table now has separate 2nd (30%) and 3rd+ (35%) rows. It is display-only, so no calculation changed.
- **2026-11-30** — PARF: every pre-2026 car got the S$60,000 cap. OneMotoring: the cap applies to cars registered from 15 Feb 2023, and earlier cars have no cap. A `pre2023` regime (same percentages, uncapped) now applies to cars registered before 15 Feb 2023. This changes the PARF figure in Renew or Replace only where 50–75% of ARF exceeds S$60,000.
- **2026-11-30** — TaxWise offered Course Fees Relief (`COURSE_FEES_CAP`, S$5,500). IRAS: "Course Fees Relief has been discontinued with effect from Year of Assessment (YA) 2026" (last claimable in YA 2025); MOF reply of 8 Apr 2026 confirms no plans to reintroduce it. The constant, input and relief line are removed; saved profiles and share links carrying `courseFees` / `cf=` still load and the value is ignored.
- **2026-11-26** — VES: seven C2/C3 cars in `cars.json` carried pre-2026 surcharges (S$15,000 / S$25,000 instead of S$22,500 / S$35,000). VES is now derived from each car's band and the date (`VES_SCHEDULE`), with 2027's amounts applying from 1 Jan 2027.
- **2026-11-26** — EEAI: older EVs were all capped at 2026's S$7,500; caps now follow the registration date (S$20k 2021–23, S$15k 2024–25).
- **2026-11-26** — The single "0–55" CPF band (under-35 split for everyone below 55) is split into ≤35 / 35–45 / 45–50 / 50–55 per CPF Board's allocation table; SA and MA were understated for ages 35–55.
- **2026-11-26** — 65–70 allocation corrected from OA 3.5 / SA 2.5 to OA 1 / RA 5 / MA 10.5.
- **2026-11-26** — TaxWise's employee CPF share for 55–60 / 60–65 corrected from the 2025 rates (17% / 11.5%) to 2026's 18% / 12.5%; take-home pay was overstated for those ages. The employee share now lives in the same schedule as the totals.
- **2026-11-26** — CPF rates are now a date-aware `CPF_RATE_SCHEDULE`; the 1 Jan 2027 senior-worker step-up is encoded and applies automatically (RetireWell's projection uses each simulated year's table).
- **2026-10-18** — `CPF_CONTRIBUTION_TABLE` 55–60 (was 32.5%) and 60–65 (was 23.5%) updated to the 1 Jan 2026 rates of 34% and 25%, with the sub-account allocation re-derived from CPF Board's allocation table (the 2026 increase goes to the Retirement Account).
- **2026-10-18** — `SRS_RETIREMENT_AGE` raised from 63 to 64 (statutory retirement age from 1 Jul 2026).
- **2026-10-18** — PARF: Budget 2026 schedule and S$30,000 cap added; the old schedule is kept for cars registered before the cutover. Previously every car was given the old 75% / S$60,000 schedule.

## Scheduled changes

Known future changes to a rule the app encodes. When an effective date arrives
and the row is still `pending`, CI fails until the code, this register and the
row are updated together (set the last column to `applied`). Format of each row:
`| <effective date> | <what changes> | <where it lives> | pending or applied |`.

| Effective | Change | Where | Status |
|---|---|---|---|
| 2027-01-01 | EEAI ceases for new registrations; `calcEEAI` is date-gated, so no code change is needed | `src/lib/drive/calc.ts` | applied |
| 2027-01-01 | VES 2027 amounts (EV rebate S$20,000; C1/C2/C3 surcharges S$15k/S$30k/S$45k); `VES_SCHEDULE` is date-gated | `src/lib/drive/calc.ts` | applied |
| 2028-01-01 | The VES schedule announced in Sep 2025 runs to 31 Dec 2027; check LTA for the 2028 bands and add them to `VES_SCHEDULE` | `src/lib/drive/calc.ts` | pending |
| 2027-01-01 | CPF senior-worker contribution rates rise a further 1.5 points for 55–60 (to 35.5%) and 1 point for 60–65 (to 26%), extra allocated to the RA; encoded in the date-aware `CPF_RATE_SCHEDULE`, so no change is needed on the day | `src/lib/retire/cpf.ts` | applied |
| 2027-01-01 | BHS 2027 is $83,000 (`CPF_BHS_PUBLISHED`); Q1 2027 CPF interest rates are unchanged (OA 2.5%, SA/MA/RA 4%), per the joint release of 15 Dec 2026 | src/lib/retire/cpf.ts | applied |
