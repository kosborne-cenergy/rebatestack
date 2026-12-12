# Cool roof + roof/attic insulation program index (residential) — build report

Built 2026-12-12 (pages extracted at the `built_at` time in `data/program-index.roof.json`). **5 programs kept** across 3 registry sources (`ladwp`, `riverside-pu`, `bayren`). Each record has goal `smb_efficiency` (the app's "home upgrades" goal), applicant `property_owner`, and a name that starts "Roof & attic — ". No new sources proposed: `data/sources.roof.json` is `[]`.

**Credits / calls.** Tavily: 6 `/search` calls (basic, `include_domains` = registry domains: ladwp.com · smud.org/anaheim.net/riversideca.gov · sce.com/socalgas.com/pge.com/sdge.com · socalren.org/bayren.org/3c-ren.org · energyupgradeca.org · anaheim.net/socalren.org/sce.com/pge.com) = **6 credits**. 2 `/extract` calls (basic, markdown): 20 URLs (16 ok / 4 failed) = 3 credits, then 3 URLs (2 ok / 1 failed) = 1 credit → **4 credits**. **Total 10 Tavily credits.** No Claude API calls; the records were written by hand from the pages and checked by `lib/quoteCheck.ts`.

**Quote check.** 22/22 quotes on the kept records were found verbatim on their pages. Every kept record has a verified amount quote that contains its figure. The cited page text is saved in `fixtures/roof/pages.json` (4 pages), and `tests/roof-index.test.ts` re-checks every quote against it. Mutation check: changing one amount (RPU electric attic fan $50 → $75) turned 2 tests red; restoring it turned them green again.

**Keep rule.** Same as the efficiency lane (PR #48): owner applicant; single_family / multifamily only; verified amount quote containing the figure; status taken from a verified quote that speaks to availability, else `unknown`; income-qualified tier on its own record; per-sq-ft rates as `per_unit` with unit `sq ft` (shown as a rate, never turned into a project total here); drop anything already indexed (same agency + same measure + same amount).

## Programs

| id | measure | amount | tier | status | property | source | URL |
|---|---|---|---|---|---|---|---|
| ladwp-airp-launch-special | attic insulation (launch-special extra) | per_unit $0.25 / sq ft | standard | open | single_family+multifamily | ladwp | https://www.ladwp.com/residential-services/programs-and-rebates-residential/attic-insulation-rebate-program |
| rpu-weatherization-whole-house-fan | whole house fan (attic) | fixed $100 / fan (limit 1) | standard | unknown | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/energy-rebates/weatherization |
| rpu-weatherization-solar-attic-fan | solar-powered attic fan | per_unit $100 / fan, cap $200 (limit 2) | standard | unknown | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/energy-rebates/weatherization |
| rpu-weatherization-electric-attic-fan | electric attic vent fan | per_unit $50 / fan, cap $100 (limit 2) | standard | unknown | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/energy-rebates/weatherization |
| bayren-ease-home-weatherization | insulation, air sealing, duct sealing | percent_cost 80% (co-pay capped at 20%) | income-qualified (≤120% AMI) | open | single_family | bayren | https://www.bayren.org/ease-home |

Notes that matter when reading the table:

- **LADWP launch special** is an extra $0.25 per sq ft on top of the base Attic Insulation Rebate. The base rates are on the same page ($0.50 per sq ft above R-19, $0.30 at R-19 or below) but are **held**, not indexed — see "Held" below. LADWP status "open" rests on the page's own line "Completed applications are accepted on a first-come, first-served basis" (house ruling RS-4, as in the efficiency lane). The property-type line on the page lists detached single family, duplex/attached, condo/townhome and apartment unit.
- **Riverside (RPU)** status stays `unknown`, as in the efficiency lane: the page's line says who may apply ("open to all RPU residential electric customers"), not that applications are open, and adds "Program is subject to fund availability". The page sets no housing-type limit, so the records list single_family + multifamily with that eligibility line as evidence. The fan caps ($200, $100) are the page's "limit 2" times the per-fan amount.
- **BayREN EASE Home** is the income-qualified tier only (≤120% AMI, PG&E customer, home built before 2010, four or fewer units, BayREN partner contractor required). The page says typical project scopes run $5,000–$7,000, so 80% is roughly $4,000–$5,600 on a typical job. The app values `percent_cost` against its assumed project cost ($15,000 default), which would overstate this one; Lane D may want to cap it.
- **Exclusivity.** No page among those read says "pick one" between two kept records, so every `cannot_combine_with` is empty (the test still checks symmetry). LADWP's terms bar a second rebate for the same product from another California utility program "including … Energy Upgrade California® Home Upgrade"; no EUC Home Upgrade record exists in any index, so there is nothing to link.

## Per-ZIP

Sources from `sourcesFor(placeFor(zip), { goal: "smb_efficiency", applicant: "property_owner" })`.

| ZIP | place | roof & attic records |
|---|---|---|
| 92805 | Anaheim (Anaheim PU + SoCalGas) | none: APU's Building Projects page (insulation) failed to extract twice |
| 92618 | Irvine (SCE + SoCalGas + SoCalREN) | none: no SCE/SoCalGas/SoCalREN residential insulation or cool-roof dollar figure on any page read |
| 95814 | Sacramento (SMUD + PG&E) | none new: SMUD Seal & Insulate (up to $3,000) is already in the efficiency index |
| 90012 | Los Angeles (LADWP + SoCalGas) | ladwp-airp-launch-special |
| 94103 | San Francisco (PG&E + BayREN) | bayren-ease-home-weatherization (income-qualified only) |
| 92101 | San Diego (SDG&E) | none: only 2018 Home Upgrade PDFs surfaced; not read as current |
| 93721 | Fresno (PG&E) | none |
| 92501 | Riverside (RPU + SoCalGas) | rpu-weatherization-whole-house-fan, rpu-weatherization-solar-attic-fan, rpu-weatherization-electric-attic-fan |

## Held: the quote is on the page, but `lib/quoteCheck.ts` nulls the amount (5)

`amountInQuote()` matches the figure's digits, so `0.5` is not found in "$0.50" (the trailing zero is read as a following digit) and `0.1` is not found in "10 ¢". These rates are real and verbatim on official pages. They would be nulled at query time, so they are left out of the index rather than shipped with an amount the app would discard. A one-line change in `quoteCheck` (compare the number parsed from the quote rather than its digit string) would let them in. A test pins the current behaviour so this list gets revisited when that changes.

| would-be id | amount on page (verbatim) | page |
|---|---|---|
| ladwp-airp-above-r19 | "$0.50 per sq ft" (above R-19) | LADWP Attic Insulation Rebate Program |
| ladwp-airp-r19-or-below | "$0.30 per sq ft" (R-19 or below; one of the two tiers per job) | LADWP Attic Insulation Rebate Program |
| ladwp-crp-cool-roof | "CRP Rebate $0.20-$0.60 per square foot" (a range; the page does not say which roof type gets which rate) | LADWP Consumer Rebate Program |
| rpu-weatherization-attic-insulation | "10 ¢ per sq. ft." (R-19) · "15 ¢ or 20 ¢ per sq. ft." (R-30 / R-38+; one tier per job) | RPU Weatherization |
| rpu-weatherization-cool-roof | "$0.10 per sq. ft." | RPU Weatherization |

## Extracted or searched but dropped

| item | why |
|---|---|
| SMUD Seal & Insulate (up to $3,000) | duplicate: already `smud-seal-and-insulate` in the efficiency index |
| RPU duct replacement ($150) | duplicate: already `rpu-weatherization-duct-replacement` in the efficiency index |
| LADWP whole house fan ($200) | duplicate: already `ladwp-crp-whole-house-fan` in the efficiency index |
| RPU exterior wall insulation (15 ¢/sq ft) | not a roof/attic measure (and a cent rate, see Held) |
| Anaheim PU Building Projects / Fire Safety / Home Incentives application | `/extract` failed to fetch (twice for Building Projects). A search snippet mentions a $350 fire-resistant vent rebate, but the page was not read, so nothing was recorded |
| Anaheim Weatherization Program | income-qualified direct install through SoCalGas ESA; no dollar figure |
| SCE Rebates & Marketplace | Home Performance Plus is area-limited (Disadvantaged / Low-Income communities) and states no dollar figure; no insulation or cool-roof rebate on the page |
| PG&E Rebates & Incentives | no residential insulation or cool-roof rebate on the page |
| SDG&E / SoCalGas Home Upgrade PDFs (2018–2019) | stale application forms; not read as current |
| SoCalREN Residential / Homeowners | multifamily and public-agency programs only; points homeowners to utility rebates |
| 3C-REN Residential | training calendar; no residential insulation incentive on the page |
| Energy Upgrade California — Insulation & Air Sealing | informational only; no dollar figure |
| BayREN knob-and-tube rebate (up to $2,000) | electrical wiring, not a roof/attic measure (it is part of EASE Home) |

## Gaps worth knowing

- The biggest roof/attic dollars found (LADWP attic insulation at $0.30–$0.50 per sq ft, LADWP and RPU cool roofs, RPU attic insulation) are all held by the quote-checker gap above, not by missing data.
- Anaheim PU's insulation page would not extract with basic `/extract`. A rerun at higher extract depth, or a different read path, is needed to cover 92805.
- No IOU (SCE, SoCalGas, PG&E, SDG&E) page read carried a current standard-tier residential attic insulation or cool-roof rebate.
- Glendale, Burbank, Pasadena and Alameda municipal utilities are not in the registry, so they were not searched.
