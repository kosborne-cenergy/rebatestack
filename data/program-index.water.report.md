# Water-savings program index (residential) — build report

Built 2026-12-12T21:41:00.855Z. 38 programs kept across 8 sources (3 registry: ladwp, riverside-pu, city-sacramento; 5 proposed in `data/sources.water.json`). Goal on every record: `smb_efficiency` (the app's "home upgrades" goal). Every name starts "Water — ". No new goal added.

**Credits / calls.** Tavily: 6 `/search` calls (basic, max_results 10, include_domains per agency group: socalwatersmart.com · ladwp.com · irwd.com+anaheim.net+wmwd.com+riversideca.gov · bewatersmart.info+cityofsacramento.gov+rwah2o.org · sfpuc.gov+sfpuc.org · sandiego.gov+sdcwa.org+watersmartsd.org+fresno.gov) = 6 credits; 1 `/extract` call (basic, markdown, 20 URLs, 20 ok / 0 failed) = 4 credits; **total 10 Tavily credits** (budget was 6 searches + 8 extract credits). No Anthropic API calls: facts were read off the saved pages in-session and every quote is checked by code.

**Quote check.** 127/127 quotes on kept records found verbatim on their pages (`lib/quoteCheck.ts`); 0 amounts nulled, 0 statuses downgraded. Every record has a verified amount quote containing its figure. Page text is saved in `fixtures/water/pages.json` (all 20 extracted pages); `tests/water-index.test.ts` re-checks every quote against it. Mutation-tested: changing `western-clothes-washer` from 350 to 360 turns the amount test red; emptying `mwd-cistern.cannot_combine_with` turns the symmetry test red; both restored (file hash unchanged).

**Keep rule.** applicant = property_owner only; property_type only single_family / multifamily, from the page, else both with the page's own eligibility line as evidence and a note (records whose note says "Page sets no housing-type limit"); income tier separate (no income-qualified water rebate was found on the pages read — every record is standard); status "open" only from a quoted line on the agency's own page that invites applications or says first-come / funding limited (RS-4), else "unknown"; amount typed exactly as the page states it. **Per-square-foot turf/drip rates are `per_unit` with unit "sq ft…"**; any `cap` on them is computed by code from the page's sq-ft limit and said so in the note. Device rebates paid per item are `fixed` (one item) or `up_to`.

**Base vs. local money.** Metropolitan's SoCal Water$mart amounts are the regional base. A local agency figure that ADDS to it (LADWP $3/sq ft, Western Water $3/sq ft, MWD tree rebate, MWDOC spray-to-drip) is a separate record that stacks. A local figure that is the all-in total (Riverside PU, Western Water device amounts, IRWD controller) is an alternative to the base — `cannot_combine_with` both ways — so the stacker keeps one. A local page that only repeats Metropolitan's numbers is dropped. The all-in reading is inferred, not stated, for Riverside PU and Western Water: their barrel/cistern figures equal Metropolitan's base, RPU's turf falls to Metropolitan's $2/sq ft after 1,000 sq ft, and both route every application through SoCal Water$mart. Treating those amounts as alternatives is the conservative choice — it can under-count, never double-count.

## Programs

| id | measure | amount | tier | status | property | source | URL |
|---|---|---|---|---|---|---|---|
| mwd-turf-replacement | SoCal Water$mart Turf Replacement (Metropolitan base rate) | per_unit $2/sq ft (cap $10,000) | standard | open | single_family | mwd-socalwatersmart | https://socalwatersmart.com/en/residential/rebates/available-rebates/turf-replacement-program |
| mwd-turf-tree-rebate | SoCal Water$mart Tree Rebate (with turf replacement) | up_to $500/project (5 trees x $100) (cap $500) | standard | open | single_family | mwd-socalwatersmart | https://socalwatersmart.com/en/residential/rebates/available-rebates/turf-replacement-program |
| mwd-clothes-washer | SoCal Water$mart High-Efficiency Clothes Washer (Metropolitan base) | fixed $85/washer | standard | open | single_family+multifamily | mwd-socalwatersmart | https://socalwatersmart.com/en/residential/rebates/available-rebates/available-rebates-overview |
| mwd-premium-he-toilet | SoCal Water$mart Premium High-Efficiency Toilet (Metropolitan base) | fixed $40/toilet | standard | open | single_family+multifamily | mwd-socalwatersmart | https://socalwatersmart.com/en/residential |
| mwd-weather-based-irrigation-controller | SoCal Water$mart Weather-Based Irrigation Controller (Metropolitan base) | fixed $80/controller (under 1 acre) | standard | open | single_family+multifamily | mwd-socalwatersmart | https://socalwatersmart.com/en/residential/rebates/available-rebates/irrigation-controllers |
| mwd-soil-moisture-sensor | SoCal Water$mart Soil Moisture Sensor System (Metropolitan base) | fixed $80/controller (under 1 acre) | standard | open | single_family+multifamily | mwd-socalwatersmart | https://socalwatersmart.com/en/residential/rebates/available-rebates/available-rebates-overview |
| mwd-rain-barrel | SoCal Water$mart Rain Barrel | fixed $35/barrel (max 2) | standard | open | single_family+multifamily | mwd-socalwatersmart | https://socalwatersmart.com/en/residential/rebates/available-rebates/available-rebates-overview |
| mwd-cistern | SoCal Water$mart Rain Cistern | up_to $350/cistern (by capacity) (cap $350) | standard | open | single_family+multifamily | mwd-socalwatersmart | https://socalwatersmart.com/en/residential/rebates/available-rebates/available-rebates-overview |
| mwd-flow-monitor | SoCal Water$mart Flow Monitor / Leak Detection Device (Metropolitan base) | fixed $100/device | standard | open | single_family+multifamily | mwd-socalwatersmart | https://socalwatersmart.com/en/residential/rebates/available-rebates/available-rebates-overview |
| ladwp-turf-replacement-addon | LADWP Turf Replacement add-on (on top of Metropolitan's $2/sq ft) | per_unit $3/sq ft (cap $15,000) | standard | open | single_family | ladwp | https://www.ladwp.com/who-we-are/water-system/water-conservation/turf-replacement-rebate |
| ladwp-turf-replacement-multifamily | LADWP Turf Replacement, Commercial/Multi-Family rate (all-in) | per_unit $6/sq ft (cap $300,000) | standard | open | multifamily | ladwp | https://www.ladwp.com/who-we-are/water-system/water-conservation/turf-replacement-rebate |
| irwd-weather-based-irrigation-controller | IRWD Smart Sprinkler / Weather-Based Irrigation Controller (all-in) | up_to $200/controller (cap $200) | standard | unknown | single_family+multifamily | irwd | http://www.irwd.com/save-water-money/residential/rebates |
| irwd-mwdoc-spray-to-drip | Spray-to-Drip Rebate (MWDOC, via IRWD) | per_unit $0.25/sq ft | standard | unknown | single_family+multifamily | irwd | http://www.irwd.com/save-water-money/residential/rebates |
| rpu-turf-replacement | Riverside Public Utilities Residential Turf Replacement (all-in) | per_unit $7/sq ft (first 1,000; then $2) (cap $15,000) | standard | open | single_family | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/water-rebates/water-rebates |
| rpu-clothes-washer | Riverside Public Utilities High-Efficiency Clothes Washer (all-in) | fixed $285/washer | standard | open | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/water-rebates/water-rebates |
| rpu-premium-he-toilet | Riverside Public Utilities Premium High-Efficiency Toilet (all-in) | fixed $140/toilet | standard | open | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/water-rebates/water-rebates |
| rpu-weather-based-irrigation-controller | Riverside Public Utilities Weather-Based Irrigation Controller (all-in) | up_to $200/controller (under 1 acre) (cap $200) | standard | open | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/water-rebates/water-rebates |
| rpu-flow-monitor | Riverside Public Utilities Water Flow Monitoring Device (all-in) | up_to $175/device (cap $175) | standard | open | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/water-rebates/water-rebates |
| western-turf-replacement-addon | Western Water Turf Replacement add-on (on top of Metropolitan) | per_unit $3/sq ft (first 1,000) (cap $3,000) | standard | open | single_family | western-water | http://wmwd.com/411/Rebates |
| western-clothes-washer | Western Water High-Efficiency Clothes Washer (all-in) | fixed $350/washer | standard | open | single_family+multifamily | western-water | http://wmwd.com/411/Rebates |
| western-premium-he-toilet | Western Water Premium High-Efficiency Toilet (all-in) | fixed $250/toilet | standard | open | single_family+multifamily | western-water | http://wmwd.com/411/Rebates |
| western-weather-based-irrigation-controller | Western Water Weather-Based Irrigation Controller (all-in) | up_to $300/controller (cap $300) | standard | open | single_family+multifamily | western-water | http://wmwd.com/411/Rebates |
| sac-irrigation-upgrade-materials | City of Sacramento Irrigation Upgrade Rebate (drip / high-efficiency nozzles) | up_to $400/project (cap $400) | standard | open | single_family | city-sacramento | https://www.cityofsacramento.gov/content/dam/portal/dou/utilities/water/water-conservation/documents/updated-rebate-applications-(may-2024)/MAR%2026%20Irrigation%20Upgrade%20(SF)%20Print%20Application%20aa.pdf |
| sac-smart-irrigation-controller | City of Sacramento Smart Irrigation Controller Rebate | up_to $400/controller (cap $400) | standard | open | single_family | city-sacramento | https://www.cityofsacramento.gov/content/dam/portal/dou/utilities/water/water-conservation/documents/updated-rebate-applications-(may-2024)/MAR%2026%20Irrigation%20Upgrade%20(SF)%20Print%20Application%20aa.pdf |
| sfpuc-ultra-high-efficiency-toilet | SFPUC Ultra-High Efficiency Toilet Rebate | up_to $200/toilet (cap $200) | standard | unknown | single_family+multifamily | sfpuc | https://www.sfpuc.gov/en//accounts-services/sign-up-for-savings |
| sfpuc-hot-water-recirculation-pump | SFPUC Hot Water Recirculation Pump Rebate | fixed $100/pump | standard | unknown | single_family+multifamily | sfpuc | https://www.sfpuc.gov/en//accounts-services/sign-up-for-savings |
| sfpuc-laundry-to-landscape | SFPUC Laundry-to-Landscape Graywater Rebate | up_to $100/system (3 components) (cap $100) | standard | open | single_family+multifamily | sfpuc | https://www.sfpuc.gov/learning/conserve-water/graywater-laundry-landscape-rebate |
| fresno-lawn-to-garden | City of Fresno Expanded Lawn to Garden Rebate (residential) | per_unit $4/sq ft (cap $40,000) | standard | open | single_family+multifamily | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/lawntogarden |
| fresno-toilet-residential | City of Fresno Residential Toilet Rebate | up_to $105/toilet (cap $105) | standard | open | single_family | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |
| fresno-toilet-multifamily | City of Fresno Multi-Family Toilet Rebate | up_to $105/toilet (cap $105) | standard | open | multifamily | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |
| fresno-clothes-washer | City of Fresno Residential Clothes Washer Rebate | up_to $105/washer (cap $105) | standard | open | single_family | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |
| fresno-drip-irrigation | City of Fresno Micro (Drip) Irrigation Rebate | per_unit $0.55/sq ft (cap $550) | standard | open | single_family+multifamily | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |
| fresno-sprinkler-nozzles | City of Fresno High-Efficiency Sprinkler Nozzle Rebate | up_to $100/project ($4.50/nozzle, min 6) (cap $100) | standard | open | single_family+multifamily | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |
| fresno-smart-irrigation-controller | City of Fresno Smart Irrigation Controller Rebate | up_to $105/controller (cap $105) | standard | open | single_family+multifamily | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |
| fresno-rain-sensor | City of Fresno Rain Sensor Rebate | up_to $55/sensor (cap $55) | standard | open | single_family+multifamily | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |
| fresno-pool-cover | City of Fresno Swimming Pool Cover Rebate | up_to $105/cover (cap $105) | standard | open | single_family+multifamily | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |
| fresno-hot-water-recirculating-pump | City of Fresno Hot Water Recirculating Pump Rebate | up_to $105/pump (cap $105) | standard | open | single_family+multifamily | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |
| fresno-rain-barrel | City of Fresno Rain Barrel Rebate | up_to $55/account (up to 2 barrels) (cap $55) | standard | open | single_family+multifamily | city-fresno-water | https://www.fresno.gov/publicutilities/water-conservation-program/water-rebates |

## Alternatives (not combinable)

Each group is one choice per home; every member lists every other member in `cannot_combine_with`.

| group | members |
|---|---|
| one turf replacement rebate rate: Metropolitan base ($2/sq ft) or Riverside's all-in rate ($7 then $2/sq ft) | mwd-turf-replacement, rpu-turf-replacement |
| one high-efficiency clothes washer rebate: Metropolitan base ($85) or an agency's all-in amount | mwd-clothes-washer, rpu-clothes-washer, western-clothes-washer |
| one premium high-efficiency toilet rebate: Metropolitan base ($40) or an agency's all-in amount | mwd-premium-he-toilet, rpu-premium-he-toilet, western-premium-he-toilet |
| one smart-irrigation rebate: a weather-based controller (Metropolitan base or an agency's all-in amount) OR a soil moisture sensor system, never both (SoCal Water$mart rule) | mwd-weather-based-irrigation-controller, mwd-soil-moisture-sensor, irwd-weather-based-irrigation-controller, rpu-weather-based-irrigation-controller, western-weather-based-irrigation-controller |
| rain barrels or a cistern, not both (SoCal Water$mart rule) | mwd-rain-barrel, mwd-cistern |
| one flow monitor rebate: Metropolitan base ($100) or Riverside's all-in ($175) | mwd-flow-monitor, rpu-flow-monitor |

## Per-ZIP

- **92805 Anaheim (Orange)** — sources mwd-socalwatersmart: 9 records. Anaheim Public Utilities' water-rebate page links every device to SoCal Water$mart and states no amount of its own, so Anaheim gets Metropolitan's base records. Anaheim's own turf / leak-repair pages were not read.
  mwd-turf-replacement, mwd-turf-tree-rebate, mwd-clothes-washer, mwd-premium-he-toilet, mwd-weather-based-irrigation-controller, mwd-soil-moisture-sensor, mwd-rain-barrel, mwd-cistern, mwd-flow-monitor
- **92618 Irvine (Orange)** — sources mwd-socalwatersmart + irwd: 11 records. IRWD restates Metropolitan's washer, toilet, barrel, cistern, turf and flow-monitor amounts (dropped as duplicates); its smart-controller figure is an all-in alternative and the MWDOC spray-to-drip rebate is added.
  mwd-turf-replacement, mwd-turf-tree-rebate, mwd-clothes-washer, mwd-premium-he-toilet, mwd-weather-based-irrigation-controller, mwd-soil-moisture-sensor, mwd-rain-barrel, mwd-cistern, mwd-flow-monitor, irwd-weather-based-irrigation-controller, irwd-mwdoc-spray-to-drip
- **95814 Sacramento** — sources city-sacramento: 2 records. Outside Metropolitan. City of Sacramento Department of Utilities irrigation-upgrade form only; the city's toilet / washer / turf rebate amounts were not on a page read.
  sac-irrigation-upgrade-materials, sac-smart-irrigation-controller
- **90012 Los Angeles** — sources mwd-socalwatersmart + ladwp: 11 records. Metropolitan base records plus LADWP's own $3/sq ft turf share (stacks to the page's $5/sq ft) and the multifamily all-in turf rate.
  mwd-turf-replacement, mwd-turf-tree-rebate, mwd-clothes-washer, mwd-premium-he-toilet, mwd-weather-based-irrigation-controller, mwd-soil-moisture-sensor, mwd-rain-barrel, mwd-cistern, mwd-flow-monitor, ladwp-turf-replacement-addon, ladwp-turf-replacement-multifamily
- **94103 San Francisco** — sources sfpuc: 3 records. Outside Metropolitan. SFPUC toilet, hot-water recirculation pump, laundry-to-landscape.
  sfpuc-ultra-high-efficiency-toilet, sfpuc-hot-water-recirculation-pump, sfpuc-laundry-to-landscape
- **92101 San Diego** — sources mwd-socalwatersmart: 9 records. Metropolitan base records only. The City of San Diego rainwater-harvesting rebate is paused (dropped); the San Diego County Water Authority page restates Metropolitan's amounts (dropped).
  mwd-turf-replacement, mwd-turf-tree-rebate, mwd-clothes-washer, mwd-premium-he-toilet, mwd-weather-based-irrigation-controller, mwd-soil-moisture-sensor, mwd-rain-barrel, mwd-cistern, mwd-flow-monitor
- **93721 Fresno** — sources city-fresno-water: 11 records. Outside Metropolitan. City of Fresno Water Division: Lawn to Garden $4/sq ft plus ten device rebates.
  fresno-lawn-to-garden, fresno-toilet-residential, fresno-toilet-multifamily, fresno-clothes-washer, fresno-drip-irrigation, fresno-sprinkler-nozzles, fresno-smart-irrigation-controller, fresno-rain-sensor, fresno-pool-cover, fresno-hot-water-recirculating-pump, fresno-rain-barrel
- **92501 Riverside** — sources mwd-socalwatersmart + riverside-pu: 14 records. Riverside Public Utilities' amounts are all-in (they include Metropolitan's base), so each is an alternative to the matching Metropolitan record; the stacker keeps the higher one. Western Water's records do not apply here (its retail area excludes RPU customers).
  mwd-turf-replacement, mwd-turf-tree-rebate, mwd-clothes-washer, mwd-premium-he-toilet, mwd-weather-based-irrigation-controller, mwd-soil-moisture-sensor, mwd-rain-barrel, mwd-cistern, mwd-flow-monitor, rpu-turf-replacement, rpu-clothes-washer, rpu-premium-he-toilet, rpu-weather-based-irrigation-controller, rpu-flow-monitor

Western Water (`western-water`, 4 records) serves no demo ZIP.

## Dropped / not indexed, and why

| page / item | why |
|---|---|
| SDCWA residential rebates (sdcwa.org) — washer $85, toilet $40, barrels $35, turf $2/sq ft, tree $100, WBIC $80 | Same Metropolitan money restated, not added |
| IRWD — washer $85, toilet $40, barrel $35, cistern $250–$350, turf $2/sq ft, flow monitor $100, soil sensor $80 | Same Metropolitan money restated |
| RPU / IRWD / Western — rain barrels $35, cistern $250 | Same Metropolitan money restated |
| City of San Diego Rainwater Harvesting Rebate | Page: "temporarily paused … not being accepted"; no amount stated |
| City of San Diego page — "$2.00 per square foot up to 50,000 square feet" | Commercial turf program, not residential |
| Anaheim Public Utilities water-rebates page | Links to SoCal Water$mart; no amount of its own on the page |
| BeWaterSmart (RWA) — "up to $175" toilet | Regional range across many providers, "depend on the water provider"; no single agency's amount |
| BeWaterSmart City of Sacramento supplier page | Lists measures, no amounts |
| SFPUC washer, irrigation controller, rain barrel/cistern | Named on the page, no amount on the pages read |
| LADWP Water Conservation hub (ladwp.com/wc) | Program list, no amounts |
| LADWP / Western commercial turf rates; Fresno CII Lawn to Garden; Fresno commercial toilets | Commercial, out of scope (multifamily kept where the page names it) |
| Metropolitan rotating nozzles ($2/nozzle, min 15 or 30 — the two MWD pages disagree), RPU nozzles ($5, min 30), Western nozzles ($5), IRWD nozzles ($4), hose-bib controllers ($35) | Not in the target measure list; nozzle minimums conflict across MWD pages |
| IRWD Sprinkler Repair (50%), Mulch Madness (50% off) | Percent-of-cost on a service/material, no dollar figure to verify |

## Caveats for other lanes (not changed here)

- **Lane D (`lib/stack.ts`)**: `programValue()` on main multiplies every `per_unit` amount by `tons` (default 3). A $2/sq ft turf rate therefore counts as $6 in a total today. The water records follow the brief (sq-ft rates are `per_unit`, unit "sq ft…"); the stacker needs to skip or show-only per_unit amounts whose unit is not tons before these are merged into a total.
- **Lane B (`lib/registry.ts`)**: `Place` has electric/gas slots only, so water-only utilities (`irwd`, `sfpuc`, `city-fresno-water`, `western-water`) are not picked up by `sourcesFor()` even once added to the registry; `mwd-socalwatersmart` (program_administrator with counties) would be. LADWP and Riverside PU already resolve through the electric slot; City of Sacramento through the city layer. Metropolitan covers only *parts* of its six counties — a ZIP in those counties outside a member agency would wrongly get it.
- Proposed source layers use `utility_muni` (the brief said "utility"; that is not a value of the `Layer` type, which has utility_iou / utility_muni).
