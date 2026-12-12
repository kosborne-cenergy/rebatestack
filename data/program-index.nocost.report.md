# program-index.nocost.json — free / no-cost upgrades for income-qualified owners

Built 2026-12-12T21:47:17.414Z. Pages read with Tavily /extract (basic, markdown) on 2026-12-12; 12 cited pages saved in fixtures/nocost/pages.json. Every quote was checked by lib/quoteCheck.ts against the saved page text (46 of 46 verified).

**Amount rule.** Where the page states a dollar value it is the amount (one record: SDG&E Whole Home, up to $25,000). Where it says "no cost"/"free" with no dollar value, amount is null, a `benefit` quote carries the no-cost line, and notes begin "No cost to eligible households:". A null amount never adds dollars to any total.

| program_id | Name | Source | Goal | Property | Amount | Status | Benefit / amount quote (verified) |
|---|---|---|---|---|---|---|---|
| pge-esa-no-cost | Free upgrades — PG&E Energy Savings Assistance (ESA) | pge | smb_efficiency | single_family, multifamily | No cost (no $ figure) | open | "With ESA, qualified customers can get home improvements for free." |
| sce-esa-no-cost | Free upgrades — SCE Energy Savings Assistance (ESA) | sce | smb_efficiency | single_family | No cost (no $ figure) | open | "Save Money and Energy with Appliances and More at No Cost to You" |
| socalgas-esa-no-cost | Free upgrades — SoCalGas Energy Savings Assistance (ESA) | socalgas | smb_efficiency | single_family, multifamily | No cost (no $ figure) | open | "Save money and energy with professional energy-saving home improvements at no cost to you." |
| sdge-esa-no-cost | Free upgrades — SDG&E Energy Savings Assistance (ESA) | sdge | smb_efficiency | single_family, multifamily | No cost (no $ figure) | open | "Whether you rent or own, the Energy Savings Assistance (ESA) program can provide no-cost energy-efficient h…" |
| sdge-esa-whole-home | Free upgrades — SDG&E ESA Whole Home pilot | sdge | smb_efficiency | single_family | up to $25,000 | unknown | "Qualified homeowners and renters may receive energy-saving upgrades valued at up to $25,000 at zero cost." |
| csd-liwp-farmworker-housing | Free upgrades — CSD Low-Income Weatherization Program (LIWP) Farmworker Housing | csd | smb_efficiency | single_family | No cost (no $ figure) | unknown | "The LIWP Farmworker Housing Component provides no-cost rooftop solar PV systems and energy efficiency upgra…" |
| csd-liwp-multifamily | Free upgrades — CSD LIWP Multi-Family Energy Efficiency and Renewables | csd | smb_efficiency | multifamily | No cost (no $ figure) | unknown | "funding energy efficiency upgrades and rooftop solar photovoltaic (PV) systems at no cost to low-income hou…" |
| smud-energy-saver-bundle | Free upgrades — SMUD Energy Saver Bundle (income-eligible) | smud | smb_efficiency | single_family, multifamily | No cost (no $ figure) | open | "a SMUD Energy Specialist will walk you through personalized tips to conserve energy and determine if you qu…" |
| somah-multifamily-solar | Free upgrades — SOMAH (Solar on Multifamily Affordable Housing) | somah | solar_battery | multifamily | No cost (no $ figure) | unknown | "SOMAH provides you with no-cost, whole-building technical assistance (TA) and support services focused on s…" |

All records: `eligibility.income_qualified_only: true`, applicant `["property_owner"]`. Every utility ESA page also serves renters (kept, noted); renters are out of scope for the app.

## Per-ZIP list

Utility records apply where lib/registry.ts resolves that utility for the ZIP (`sourcesFor`). CSD (statewide) and SOMAH (PG&E/SCE/SDG&E/Pacific Power/Liberty territory) are **proposed** sources (data/sources.nocost.json): the live pipeline will not match them to any ZIP until they are added to data/ca-sources.json.

- **92805** (Anaheim; electric anaheim-pu, gas socalgas): socalgas-esa-no-cost · if proposed sources are added: csd-liwp-farmworker-housing, csd-liwp-multifamily
- **92618** (Irvine; electric sce, gas socalgas): sce-esa-no-cost, socalgas-esa-no-cost · if proposed sources are added: csd-liwp-farmworker-housing, csd-liwp-multifamily, somah-multifamily-solar
- **95814** (Sacramento; electric smud, gas pge): pge-esa-no-cost, smud-energy-saver-bundle · if proposed sources are added: csd-liwp-farmworker-housing, csd-liwp-multifamily
- **90012** (Los Angeles; electric ladwp, gas socalgas): socalgas-esa-no-cost · if proposed sources are added: csd-liwp-farmworker-housing, csd-liwp-multifamily
- **94103** (San Francisco; electric pge, gas pge): pge-esa-no-cost · if proposed sources are added: csd-liwp-farmworker-housing, csd-liwp-multifamily, somah-multifamily-solar
- **92101** (San Diego; electric sdge, gas sdge): sdge-esa-no-cost, sdge-esa-whole-home · if proposed sources are added: csd-liwp-farmworker-housing, csd-liwp-multifamily, somah-multifamily-solar
- **93721** (Fresno; electric pge, gas pge): pge-esa-no-cost · if proposed sources are added: csd-liwp-farmworker-housing, csd-liwp-multifamily, somah-multifamily-solar
- **92501** (Riverside; electric riverside-pu, gas socalgas): socalgas-esa-no-cost · if proposed sources are added: csd-liwp-farmworker-housing, csd-liwp-multifamily

Notes: 92805 (Anaheim PU) and 92501 (Riverside PU) are municipal-electric ZIPs; only SoCalGas (gas) ESA applies there. 95814 gets SMUD (electric) and PG&E ESA (gas). 90012 is LADWP electric: no LADWP record kept (see Dropped), so only SoCalGas ESA.

## How a null-amount (no-cost) record renders today: NOT a "No cost" card

Checked against lib/stack.ts and lib/ui/viewModel.ts on main (not edited):

- Standard tier: excluded as `ineligible` ("…is for income-qualified households only.") at lib/stack.ts:114 (eligibilityExclusion). Correct.
- Income-qualified tier, status open: excluded as `no_verified_amount` at lib/stack.ts:208-214, detail "<name> is open, but no dollar amount was verified on its own page. Not counted.", and `clause: evidenceFor(p, "amount")` is undefined, so the verified no-cost `benefit` quote is not shown. lib/ui/viewModel.ts:294 maps the reason to the trap group **"Amount not verified"**, rendered by trapCards() (viewModel.ts:311) in the traps list (app/demo/_components/Verdict.tsx:28 and :201). It is not in `stack`, so it adds $0 and never prints "$0"; it does not disappear; but it reads as a caught trap, not as a free upgrade to apply for.
- Income-qualified tier, status unknown (LIWP x2, SOMAH, SDG&E Whole Home): excluded as `unknown_status` ("We could not confirm … is open. Not counted.") before the amount check.
- amountText() (viewModel.ts:173) would print "Amount not verified" for a null amount, but programCards() renders only stacked programs, so that path is never reached for these records.

A clear "No cost" card needs a lane D/E change (for example a `no_cost` reason, or a zero-dollar "free upgrades" list that shows the `benefit` quote). Not made here, per instructions.

## Dropped / not indexed

- **LADWP Home Energy Improvement Program (HEIP), single-family and Multi-Residential**: LADWP's all-programs list says "The program is free to eligible customers." but nothing on the pages read says HEIP is income-qualified, and both guessed program URLs failed (404 / fetch failed). Kept out rather than set income_qualified_only without a quote.
- **LADWP Refrigerator Exchange**: Program URL 404; not in the search results.
- **DOE Weatherization Assistance Program / LIHEAP weatherization (CSD local agencies)**: CSD's WAP page (csd.ca.gov/Pages/Residential-Energy-Efficiency.aspx, read) describes weatherization for low-income homeowners and renters but has no no-cost / free line, so no verifiable benefit quote. Re-read the CSD local-service-provider page or the 2026 LIHEAP State Plan PDF to add it.
- **CSD LIWP single-family (general)**: CSD says LIWP "currently includes two program components serving farmworker housing and multi-family affordable housing"; the single-family path is the Farmworker Housing component (indexed).
- **PG&E / SCE / SoCalGas ESA Multifamily Whole Building**: Described on the utility pages (income-qualified multifamily owners and tenants) with no no-cost line or dollar figure on the pages read; the program's own site (esamultifamily.com) was not read.
- **SCE/SoCalGas ESA Whole Home pilot**: SCE page: after D.26-07-007, "SCE and SoCalGas are no longer accepting new project applications." Closed.
- **SMUD Home Performance Program (smud.org/hpp)**: Read; no income-qualified or no-cost content.
- **SMUD EAPR bill discount; SMUD free EV charger**: A bill discount is not an upgrade; the EV charger belongs to the ev goal, not this lane.

## Credits

Tavily: 6 x /search basic (include_domains, max_results 8) = 6 credits. /extract basic markdown: batch 1 (20 URLs: 18 ok, 2 failed) = 3 credits; batch 2 (2 URLs: 1 ok, 1 failed) = 0 credits reported. **Total 9 credits.** 19 pages extracted (cap 20); 12 cited pages saved.

## Caveats

- SCE and SDG&E pages each say a co-payment may apply to some services (quoted in notes); "no cost" is the page's headline, not a promise for every measure.
- SOMAH: the install gets an incentive, not a free system; its only "no-cost" line is the technical assistance. The per-watt incentive was not read (calsomah.org/incentives-finance not extracted).
- Status "open" comes from each page's live apply / schedule line (same convention as the efficiency index); no page states a close date.
- The CSD and SOMAH records reach users only after data/sources.nocost.json is merged into data/ca-sources.json; the utility records match today. On main there is no lib/programIndex.ts yet: the index loads once PR #51 (integ/after-2pm) lands, which globs data/program-index.*.json.
