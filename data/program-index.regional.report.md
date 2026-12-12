# Regional program index — build report

Built 2026-12-12T21:20:12.897Z. 14 programs kept from 48 extracted, from 9 regional registry sources (ladwp, pge, sdge, bayren, valleyair, riverside-pu, cleanpowersf, sd-community-power, sdapcd). Pages read: 33 (0 failed). Tavily credits: 11. Claude fact calls: one per site group (claude-sonnet-5-5, lib/facts.ts). Quote check: 118/118 quotes found verbatim on their pages; 0 amounts nulled, 0 statuses set to unknown.

Keep rule: goal heat_pump / ev / solar_battery; source_id = registry id of the page the verified amount quote came from, and one of the regional sources; amount quote verified on its page and containing the number; applicant includes property_owner; property types non-empty and residential only; not area-limited; not a duplicate (same program_id, or same source + goal + amount + property types) of a program in fixtures/program-index.seed.json, data/program-index.wide.json or data/program-index.json. Status stays only with a verified status quote, else unknown.

## Per ZIP: what would stack (property owner, single-family, standard tier)

Only the regional index below. Statewide, federal and South Coast AQMD programs live in the seed/wide indexes and are not repeated here. A program stacks only when its status is open on a verified quote.

| ZIP | goal | stacks | total | listed, not counted |
|---|---|---|---|---|
| 90012 Los Angeles | heat_pump | ladwp-crp-heat-pump-hvac $2,500; ladwp-crp-heat-pump-water-heater $2,500 | $5,000 | — |
| 90012 Los Angeles | ev | ladwp-used-ev-rebate $1,500 | $1,500 | ladwp-residential-ev-charger-rebate (unknown_status) |
| 90012 Los Angeles | solar_battery | — | $0 | — |
| 94103 San Francisco | heat_pump | cleanpowersf-electrify-your-home-heat-pump-water-heater $1,200; cleanpowersf-electrify-your-home-heat-pump-heating $1,200 | $2,400 | — |
| 94103 San Francisco | ev | — | $0 | pge-residential-ev-charging-rebate-plus (unknown_status); pge-pre-owned-ev-rebate (unknown_status) |
| 94103 San Francisco | solar_battery | cleanpowersf-residential-battery-storage $750 | $750 | — |
| 92101 San Diego | heat_pump | — | $0 | — |
| 92101 San Diego | ev | — | $0 | — |
| 92101 San Diego | solar_battery | sdcp-solar-battery-savings $1,050 | $1,050 | — |
| 93721 Fresno | heat_pump | — | $0 | — |
| 93721 Fresno | ev | — | $0 | pge-residential-ev-charging-rebate-plus (unknown_status); pge-pre-owned-ev-rebate (unknown_status) |
| 93721 Fresno | solar_battery | — | $0 | — |
| 92501 Riverside | heat_pump | — | $0 | rpu-heat-pump-hvac (unknown_status) |
| 92501 Riverside | ev | rpu-ev-level-2-charger $1,500 | $1,500 | rpu-used-ev-rebate (unknown_status) |
| 92501 Riverside | solar_battery | — | $0 | rpu-energy-storage-rebate (unknown_status) |

How to read the totals:

- Totals come from lib/stack.ts buildReport (Lane D), unchanged. `per_unit` amounts use its default of 3 units (written for tons), so the per-kWh battery rebates (CleanPowerSF $250/kWh, SD Community Power $350/kWh) are counted at 3 kWh: $750 and $1,050. A real 13.5 kWh battery earns more (CleanPowerSF caps at $3,750). Understated, never overstated.
- The heat_pump goal adds every heat pump program the household could use, so LA (heat pump HVAC + heat pump water heater) and SF (heat pump heating + heat pump water heater) each sum two appliances. LADWP's HVAC figure is the top per-ton rate counted once, not per ton.
- `unknown_status` = the page gave no quotable open/closed line, so the program is listed but not counted (CLAUDE.md: a dollar enters the total only on verified facts).
- Fresno 93721: Valley Air's Drive Clean and wood-stove pages state no dollar amount on the pages read, and PG&E's two EV programs here are income-qualified with no quotable status, so the standard-tier total is $0. San Diego 92101: SDG&E's pages read hold only the income-qualified ESA program and a no-amount electrification guide; SDAPCD's residential page is a CARB Clean Cars 4 All pointer.

## Per region: programs in the index

- **90012 Los Angeles** (regional sources: ladwp): 4 program(s)
- **94103 San Francisco** (regional sources: pge, bayren, cleanpowersf): 5 program(s)
- **92101 San Diego** (regional sources: sdge, sd-community-power, sdapcd): 1 program(s)
- **93721 Fresno** (regional sources: pge, valleyair): 2 program(s)
- **92501 Riverside** (regional sources: riverside-pu): 4 program(s)

## Programs

| id | goal | source | amount | status | IQ only | property | amount quote | URL |
|---|---|---|---|---|---|---|---|---|
| ladwp-used-ev-rebate | ev | ladwp | up_to $1,500/vehicle | open |  | single_family, multifamily | "Anyone whose primary residence gets electricity from LADWP can qualify for rebates up to $1,500." | https://www.ladwp.com/residential-services/programs-and-rebates-residential/electric-vehicles/used-electric-vehicle-rebate-program |
| ladwp-residential-ev-charger-rebate | ev | ladwp | up_to $1,000/charger | unknown |  | single_family, multifamily | "All LADWP residential power account holders may receive rebates up to $1,000 on the purchase and installation of a qualified home EV charger." | https://www.ladwp.com/residential-services/programs-and-rebates-residential/electric-vehicles/residential-ev-charger-rebate-program |
| ladwp-crp-heat-pump-hvac | heat_pump | ladwp | up_to $2,500/ton | open |  | single_family, multifamily | "CRP Rebate up to $2,500 per ton" | https://www.ladwp.com/residential-services/assistance-programs/consumer-rebate-program |
| ladwp-crp-heat-pump-water-heater | heat_pump | ladwp | up_to $2,500/unit | open |  | single_family, multifamily | "CRP Rebate up to $2,500 per unit" | https://www.ladwp.com/residential-services/assistance-programs/consumer-rebate-program |
| pge-residential-ev-charging-rebate-plus | ev | pge | up_to $2,000/charger installation (cap $5,000) | unknown | yes | single_family, multifamily | "Up to $2,000 for installation of an eligible EV charger" | https://www.pge.com/en/clean-energy/electric-vehicles/getting-started-with-electric-vehicles/residential-electric-vehicle-charging-rebate.html |
| pge-pre-owned-ev-rebate | ev | pge | up_to $4,000/used EV (cap $4,000) | unknown | yes | single_family, multifamily | "Get up to $4,000 back on a used EV." | https://www.pge.com/en/save-energy-and-money/rebates-and-incentives.html |
| rpu-used-ev-rebate | ev | riverside-pu | up_to $1,000/vehicle (cap $1,000) | unknown |  | single_family, multifamily | "Get up to a $1,000 rebate for a used Battery Electric or Plug-In Hybrid vehicle if purchased or leased after January 1, 2023." | https://riversideca.gov/utilities/residents/rebates/ev-rebates |
| rpu-ev-level-2-charger | ev | riverside-pu | up_to $1,500/charger (cap $1,500) | open |  | single_family, multifamily | "on or after July 1, 2021, are eligible for up to a $1,500 rebate." | https://riversideca.gov/utilities/residents/rebates/ev-rebates |
| rpu-heat-pump-hvac | heat_pump | riverside-pu | per_unit $750/ton | unknown |  | single_family, multifamily | "Electric Heat Pump Air Conditioner SEER rating of 15.2 and above are rebated at $750 per ton." | https://riversideca.gov/utilities/residents/rebates/energy-rebates/heat-pump-and-air-conditioning-rebates |
| rpu-energy-storage-rebate | solar_battery | riverside-pu | per_unit $500/kWh (cap $10,000) | unknown |  | single_family, multifamily | "$500 per kWh, up to $10,000" | https://riversideca.gov/utilities/residents/rebates/energy-rebates/energy-storage-rebate-program |
| cleanpowersf-residential-battery-storage | solar_battery | cleanpowersf | per_unit $250/kWh (cap $3,750) | open |  | single_family, multifamily | "CleanPowerSF offers incentives starting at $250/kWh to help make battery storage more accessible for residents." | https://www.cleanpowersf.org/residential-battery-storage |
| cleanpowersf-electrify-your-home-heat-pump-water-heater | heat_pump | cleanpowersf | up_to $1,200/system (cap $1,200) | open |  | single_family, multifamily | "Earn up to $1,200 in bill credits." | https://www.cleanpowersf.org/waterheater |
| cleanpowersf-electrify-your-home-heat-pump-heating | heat_pump | cleanpowersf | up_to $1,200/system (cap $1,200) | open |  | single_family, multifamily | "Earn up to $1,200 in bill credits. See" | https://www.cleanpowersf.org/waterheater |
| sdcp-solar-battery-savings | solar_battery | sd-community-power | per_unit $350/kWh | open |  | single_family | "\| **Market rate** \| $350 per kWh \| $250 per kWh \|" | https://sdcommunitypower.org/solar-battery-savings |

Notes from the pages:

- ladwp-used-ev-rebate: Households enrolled in EZ-SAVE or Lifeline can get up to $4,000; vehicle must be on the approved list and model year 2-8 years old; only one rebate per applicant. Review: Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- ladwp-residential-ev-charger-rebate: Income-qualified customers in Lifeline or EZ-SAVE get an additional $500 (up to $1,500); an extra $250 is available for a dedicated EV meter; LADWP recommends booking a service assessment before installing. Review: Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- ladwp-crp-heat-pump-hvac: Rebate depends on SEER2/HSPF2 rating; central/ducted units pay $1,000-$1,250 per ton, mini-splits $1,500-$2,500 per ton. New construction, ADUs and packaged terminal heat pumps are not eligible. Review: Page names homes and multi-residential dwellings; the model's 'up to $2,500 per ton' is the mini-split top rate, counted once (not per ton).
- ladwp-crp-heat-pump-water-heater: Rebate ranges from $1,500 to $2,500 per unit depending on tank size and UEF. New construction, additions and ADUs are not eligible. Review: Page names homes and multi-residential dwellings.
- pge-residential-ev-charging-rebate-plus: Up to $5,000 applies when a panel upgrade is needed along with the charger; rebate is paid to the Trade Ally Network contractor, and customers who already bought equipment only qualify for the Standard option. Review: Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- pge-pre-owned-ev-rebate: Only a summary on the rebates hub page; eligibility and application terms are not given in these pages. Review: Income-qualified only: the program requirements page lists income limits for every applicant. Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- rpu-used-ev-rebate: SHARE low-income customers can get up to $4,000. Limit one rebate per household every three years. Offer is subject to fund availability. Review: Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- rpu-ev-level-2-charger: SHARE low-income customers can get up to $2,500. Electrical permit required for hard-wired chargers. Limit one charger rebate per household every three years. A new or existing 240V outlet is not eligible. Review: Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- rpu-heat-pump-hvac: Heat pump must be 15.2 SEER or greater. For split systems both the condenser and evaporative coil must be new and listed in combination on the AHRI Directory. Review: Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- rpu-energy-storage-rebate: SHARE low-income customers get $850 per kWh up to $17,000. Systems must be purchased on or after July 1, 2026. Customers must be on a Time-of-Use rate for the life of the system. No solar required. One rebate per year per service address. Review: Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- cleanpowersf-residential-battery-storage: Market rate is $250/kWh; CARE and FERA customers get $600/kWh and DAC-SASH customers get $1,100/kWh. Incentive is capped at 15 kWh. Must be on PG&E's Solar Billing Plan and have no existing battery. Review: Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- cleanpowersf-electrify-your-home-heat-pump-water-heater: Paid as $50 per month for 24 months. Customers must enroll in an electrification rate such as EV2-A or E-ELEC. CARE/FERA customers may get an extra $600. Review: Paid as $50/month bill credits for 24 months. Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- cleanpowersf-electrify-your-home-heat-pump-heating: Paid as $50 per month for 24 months. Customers must enroll in an electrification rate such as EV2-A or E-ELEC. CARE/FERA customers may get an extra $600. Review: Paid as $50/month bill credits for 24 months. Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.
- sdcp-solar-battery-savings: Standard market-rate figure shown for new solar and battery; existing solar with a new battery is $250 per kWh, and nonmarket-rate customers get $500 or $350 per kWh. Participants also earn $0.10 per kWh discharged in the weekday dispatch window and must stay enrolled five years to keep the full rebate.

## Dropped

| id | goal | source | why |
|---|---|---|---|
| ladwp-go-zero-heat-pump | heat_pump | ladwp | review: LADWP page only points to South Coast AQMD's GO ZERO, already in data/program-index.wide.json (aqmd-go-zero-*) |
| pge-residential-ev-charging-standard | ev | pge | review: amount is 50% of the charger's purchase price with no dollar cap on the page; the stack engine would apply it to the $15,000 assumed project cost |
| pge-generator-battery-rebate | solar_battery | pge | review: portable backup batteries/generators (not home solar or storage), limited to high fire-threat areas |
| sdge-esa-heat-pump-water-heater | heat_pump | sdge | amount quote did not verify on its page (or its number is not in the quote) |
| sdge-cherp | heat_pump | sdge | page states no dollar amount |
| bayren-ca-energy-smart-homes | heat_pump | bayren | page states no dollar amount |
| bayren-pge-battery-generator | solar_battery | bayren | page states no dollar amount |
| bayren-pge-ev-rebates | ev | bayren | page states no dollar amount |
| bayren-bay-area-sunshares | solar_battery | bayren | page states no dollar amount |
| bayren-alameda-mp-heat-pump | heat_pump | bayren | page states no dollar amount |
| bayren-alameda-mp-ev | ev | bayren | page states no dollar amount |
| bayren-piedmont-electrification | heat_pump | bayren | page states no dollar amount |
| bayren-mce-solar-storage | solar_battery | bayren | page states no dollar amount |
| bayren-cleanpowersf-water-heater | heat_pump | bayren | review: BayREN page restating CleanPowerSF's offer; kept from CleanPowerSF's own page instead |
| bayren-westlight-heat-pump | heat_pump | bayren | page states no dollar amount |
| bayren-westlight-used-ev | ev | bayren | page states no dollar amount |
| bayren-svce-home-rebates | heat_pump | bayren | review: BayREN page restating Silicon Valley Clean Energy's offer; SVCE serves none of the five ZIPs |
| bayren-svp-heat-pump | heat_pump | bayren | page states no dollar amount |
| bayren-svp-ev | ev | bayren | page states no dollar amount |
| bayren-svp-battery-storage | solar_battery | bayren | page states no dollar amount |
| bayren-palo-alto-heat-pump-water-heater | heat_pump | bayren | page states no dollar amount |
| bayren-palo-alto-ev | ev | bayren | page states no dollar amount |
| bayren-scp-heat-pump | heat_pump | bayren | page states no dollar amount |
| bayren-healdsburg-heat-pump | heat_pump | bayren | page states no dollar amount |
| rpu-myfirstev | ev | riverside-pu | review: CARB's statewide program (administered by CARB) described on an RPU page, not an RPU rebate |
| cleanpowersf-electrify-my-ride-evs | ev | cleanpowersf | review: page states no residential or income eligibility line for the EV discount, so it cannot be scoped to a property owner |
| cleanpowersf-ev-charge-sf | ev | cleanpowersf | review: EV charging-infrastructure financing for projects (up to $120,000), not a household rebate; no residential eligibility line |
| cleanpowersf-clean-cars-4-all | ev | cleanpowersf | review: Bay Area AQMD program restated on a CleanPowerSF page, limited to certain SF ZIP codes and low-income households |
| cleanpowersf-driving-clean-assistance-program | ev | cleanpowersf | amount quote did not verify on its page (or its number is not in the quote) |
| valleyair-drive-clean-rebate | ev | valleyair | page states no dollar amount |
| sdcp-ev-charging-rewards | ev | sd-community-power | page states no dollar amount |
| sdapcd-zero-emission-truck-pilot | ev | sdapcd | page states no dollar amount |
| sdapcd-clean-cars-4-all | ev | ? | amount page is not on a registry domain |
| sdge-pre-owned-ev-rebate | ev | sdge | page states no dollar amount |

## Pages read

- https://www.ladwp.com/residential-services/programs-and-rebates-residential (7,016 chars)
- https://www.ladwp.com/residential-services/programs-and-rebates-residential/electric-vehicles/used-electric-vehicle-rebate-program (11,524 chars)
- https://www.ladwp.com/residential-services/solar-programs (697 chars)
- https://www.pge.com/en/save-energy-and-money/rebates-and-incentives.html (1,892 chars)
- https://www.pge.com/en/clean-energy/electric-vehicles/getting-started-with-electric-vehicles/residential-electric-vehicle-charging-rebate.html (18,010 chars)
- https://www.pge.com/en/outages-and-safety/outage-preparedness-and-support/general-outage-resources/generator-and-battery-rebate-program.html (9,410 chars)
- https://www.sdge.com/residential/pay-bill/get-payment-bill-assistance/assistance-programs/no-cost-energy-efficient-home-improvements (4,257 chars)
- https://www.bayren.org/find-incentives (8,928 chars)
- https://www.bayren.org/hes (2,450 chars)
- https://riversideca.gov/utilities/residents/rebates/ev-rebates (16,015 chars)
- https://riversideca.gov/utilities/residents/rebates/energy-rebates/heat-pump-and-air-conditioning-rebates (5,128 chars)
- https://riversideca.gov/utilities/residents/rebates/about (2,437 chars)
- https://www.cleanpowersf.org/news/residential-battery-storage-program (4,958 chars)
- https://ww2.valleyair.org/news-outreach-and-education/news/cleaner-air-starts-at-home-expanded-heating-incentives-available-this-winter/ (1,594 chars)
- https://ww2.valleyair.org/grants/drive-clean-in-the-san-joaquin/ (1,366 chars)
- https://www.cleanpowersf.org/programs-and-rebates-for-residents (5,661 chars)
- https://riversideca.gov/utilities/residents/rebates/energy-rebates/energy-storage-rebate-program (9,053 chars)
- https://ww2.valleyair.org/grants/burn-cleaner/ (4,129 chars)
- https://riversideca.gov/utilities/residents/rebates/electrify-riverside (11,510 chars)
- https://www.cleanpowersf.org/electric-vehicles-e-bikes (5,526 chars)
- https://sdcommunitypower.org/rebates-incentives-offers/ (4,206 chars)
- https://sdcommunitypower.org/save/ (1,911 chars)
- https://www.sdapcd.org/content/sdapcd/grants.html (4,034 chars)
- https://www.sdapcd.org/content/sdapcd/grants/grants-equipment.html (5,010 chars)
- https://www.ladwp.com/residential-services/programs-and-rebates-residential/electric-vehicles/residential-ev-charger-rebate-program (9,019 chars)
- https://www.ladwp.com/residential-services/assistance-programs/consumer-rebate-program (7,480 chars)
- https://evrebates.pge.com/program-requirements (7,102 chars)
- https://sdcommunitypower.org/solar-battery-savings (16,209 chars)
- https://www.sdge.com/residential/savings-center/tips/home-electrification (8,458 chars)
- https://evrebates.sdge.com/faqs (10,933 chars)
- https://www.cleanpowersf.org/residential-battery-storage (8,955 chars)
- https://www.cleanpowersf.org/waterheater (14,727 chars)
- https://www.valleyair.org/efmpportal/VehicleRebateApplication.aspx (1,247 chars)

## Credits and calls

| step | endpoint | detail | credits |
|---|---|---|---|
| seed | extract | 20 URLs | 4 |
| seed | extract | 4 URLs | 0 |
| find | search | ladwp "LADWP residential rebate heat pump EV charger" | 1 |
| find | search | pge "PG&E Pre-Owned EV Rebate Program up to $4,000" | 1 |
| find | search | valleyair "Drive Clean Rebate electric vehicle rebate amount" | 1 |
| find | search | sd-community-power "home battery storage incentive solar battery savings" | 1 |
| find | search | sdge "SDG&E residential rebate heat pump water heater EV charger" | 1 |
| extra | extract | 9 URLs | 2 |
| | | **total Tavily** | **11** |
