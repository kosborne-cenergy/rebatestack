# Efficiency + appliance program index (residential) — build report

Built 2026-12-12T21:17:16.948Z. 30 programs kept from 54 extracted, across 8 registry sources. Goal on every record: `smb_efficiency` (the app's "efficiency" upgrade; residential only here).

**Credits / calls.** Tavily: 6 `/search` calls (basic, include_domains = 15 utility / CCA / REN / CEC / TECH registry domains) = 6 credits; 1 `/extract` call (basic, markdown, 20 URLs, 20 ok / 0 failed) = 4 credits; **total 10 Tavily credits**. Claude: Ed's facts pipeline (`lib/facts.ts`, claude-sonnet-5-5), 14 calls (10 site groups; the BayREN group failed to parse and was retried one page per call, 4 calls; `bayren.org/find-incentives` failed twice and yielded nothing).

**Quote check.** 138/138 quotes on kept records found verbatim on their pages (`lib/quoteCheck.ts`); every kept record has a verified amount quote containing its dollar figure. The cited page text is saved in `fixtures/efficiency/pages.json` and `tests/efficiency-index.test.ts` re-checks every quote against it.

**Keep rule.** applicant includes property_owner; property_type only single_family / multifamily; amount quote verified and containing the figure; not area-limited; status from a verified quote that speaks to availability, else unknown; contractor / who-submits only from verified quotes (quoteCheck downgrades the rest); income-qualified tiers are separate records with income_qualified_only; source_id = registry id of the page the amount quote came from. Where a page states no housing-type limit for a measure, the record lists single_family + multifamily with the page's own customer-eligibility line as evidence and a note saying so (9 records).

Status "open" on utility pages rests on house ruling RS-4 (the agency's own page says first-come / until funding is expended, no closure notice) — see each record's status quote.

## Programs

| id | measure | amount | tier | status | property | source | URL |
|---|---|---|---|---|---|---|---|
| smud-induction-electric-to-induction | induction cooktop / range | fixed $100/unit | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Rebates-for-My-Home/Home-Appliances-and-Electronics-Rebates |
| smud-induction-gas-to-induction | induction cooktop / range | fixed $750/unit | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Rebates-for-My-Home/Home-Appliances-and-Electronics-Rebates |
| smud-hpwh-gas-to-electric-50gal | water heater | fixed $3,000/unit | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Improve-Home-Efficiency |
| smud-hpwh-gas-to-electric-65gal | water heater | fixed $3,500/unit | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Improve-Home-Efficiency |
| smud-hpwh-gas-to-electric-80gal | water heater | fixed $4,000/unit | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Improve-Home-Efficiency |
| smud-hpwh-electric-to-electric | water heater | fixed $1,000/unit | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Improve-Home-Efficiency |
| smud-go-electric-smart-panel | electrical panel / circuits | fixed $2,000/unit | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Improve-Home-Efficiency/Go-Electric-rebates |
| smud-go-electric-smart-panel-meter-replacement | electrical panel / circuits | fixed $2,500/unit | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Improve-Home-Efficiency/Go-Electric-rebates |
| smud-go-electric-meter-panel-replacement | electrical panel / circuits | fixed $1,500/unit | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Improve-Home-Efficiency/Go-Electric-rebates |
| smud-go-electric-circuits | electrical panel / circuits | up_to $2,000/sub-panels and circuits combined (cap $2,000) | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Improve-Home-Efficiency/Go-Electric-rebates |
| smud-seal-and-insulate | insulation / sealing / ducts | up_to $3,000/project (cap $3,000) | standard | open | single_family+multifamily | smud | https://www.smud.org/Rebates-and-Savings-Tips/Improve-Home-Efficiency/Seal-and-Insulate |
| ladwp-crp-pool-pump | pool / spa pump | fixed $500/unit | standard | open | single_family+multifamily | ladwp | https://www.ladwp.com/residential-services/assistance-programs/consumer-rebate-program |
| ladwp-crp-windows | windows | per_unit $2/sq ft | standard | open | single_family+multifamily | ladwp | https://www.ladwp.com/residential-services/assistance-programs/consumer-rebate-program |
| ladwp-crp-whole-house-fan | whole house fan | fixed $200/unit | standard | open | single_family+multifamily | ladwp | https://www.ladwp.com/residential-services/assistance-programs/consumer-rebate-program |
| ladwp-crp-heat-pump-water-heater | water heater | up_to $2,500/unit (cap $2,500) | standard | open | single_family+multifamily | ladwp | https://www.ladwp.com/residential-services/assistance-programs/consumer-rebate-program |
| sce-smart-thermostat-demand-response | smart thermostat | fixed $75/bill credit | standard | unknown | single_family+multifamily | sce | https://www.sce.com/save-money/rebates-financial-assistance/rebates-sce-marketplace |
| 3cren-mhes-heat-pump-water-heater-in-unit | water heater | per_unit $1,500/item | standard | unknown | multifamily | 3c-ren | https://www.3c-ren.org?p=13701 |
| 3cren-mhes-heat-pump-water-heater-central | water heater | per_unit $1,250/apartment served | standard | unknown | multifamily | 3c-ren | https://www.3c-ren.org?p=13701 |
| 3cren-mhes-heat-pump-clothes-dryer | heat pump clothes dryer | per_unit $250/item | standard | unknown | multifamily | 3c-ren | https://www.3c-ren.org?p=13701 |
| 3cren-mhes-electrical-upgrade-in-unit | electrical panel / circuits | up_to $2,000/apartment served | standard | unknown | multifamily | 3c-ren | https://www.3c-ren.org?p=13701 |
| 3cren-mhes-electrical-upgrade-common-area | electrical panel / circuits | per_unit $5,000/property | standard | unknown | multifamily | 3c-ren | https://www.3c-ren.org?p=13701 |
| socalgas-heer-tankless-water-heater | water heater | up_to $1,500/unit (cap $1,500) | standard | open | single_family | socalgas | https://www.socalgas.com/savings/rebates-and-incentives |
| socalgas-heer-storage-water-heater | water heater | up_to $575/unit (cap $575) | standard | open | single_family+multifamily | socalgas | https://www.socalgas.com/savings/rebates-and-incentives |
| cec-heehra-multifamily-efficiency | HEEHRA appliances + panel (IQ multifamily) | up_to $14,000/unit (cap $14,000) | income-qualified | open | multifamily | cec | https://www.energy.ca.gov/programs-and-topics/programs/inflation-reduction-act-residential-energy-rebate-programs-california |
| rpu-weatherization-duct-replacement | insulation / sealing / ducts | up_to $150/system (cap $150) | standard | unknown | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/energy-rebates/weatherization |
| rpu-weatherization-smart-thermostat | smart thermostat | fixed $50/thermostat | standard | unknown | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/energy-rebates/weatherization |
| rpu-weatherization-windows-glass-doors | windows | per_unit $1/sq ft | standard | unknown | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/energy-rebates/weatherization |
| rpu-weatherization-window-film | windows | per_unit $1/sq ft | standard | unknown | single_family+multifamily | riverside-pu | https://riversideca.gov/utilities/utilities/residents/rebates/energy-rebates/weatherization |
| rpu-pool-spa-pump | pool / spa pump | per_unit $200/pump | standard | unknown | single_family+multifamily | riverside-pu | https://www.riversideca.gov/utilities/residents/rebates/energy-rebates/pool-spa-pump |
| bayren-induction-cooktop | induction cooktop / range | fixed $750/unit | standard | unknown | single_family+multifamily | bayren | https://www.bayren.org/news/cooking-with-induction |

## Alternatives (not combinable)

Each group is one choice per home; every member lists the others in `cannot_combine_with`, so the stacker keeps only the highest-paying member.

| group | members |
|---|---|
| one induction cooktop/range replacement: electric-to-induction ($100) or gas-to-induction ($750) | smud-induction-electric-to-induction, smud-induction-gas-to-induction |
| one heat pump water heater: the rebate is set by tank size and the fuel it replaces | smud-hpwh-gas-to-electric-50gal, smud-hpwh-gas-to-electric-65gal, smud-hpwh-gas-to-electric-80gal, smud-hpwh-electric-to-electric |
| one panel project: smart panel ($2,000), smart panel with like-for-like meter panel replacement ($2,500), or like-for-like meter panel replacement ($1,500) | smud-go-electric-smart-panel, smud-go-electric-smart-panel-meter-replacement, smud-go-electric-meter-panel-replacement |
| one water-heating system per apartment: in-unit ($1,500 per item) or central ($1,250 per apartment served) | 3cren-mhes-heat-pump-water-heater-in-unit, 3cren-mhes-heat-pump-water-heater-central |
| one water heater replacement: tankless or storage | socalgas-heer-tankless-water-heater, socalgas-heer-storage-water-heater |

SMUD Go Electric sub-panel and range / cooktop / dryer circuits are one program, `smud-go-electric-circuits`: $500 each, up to $2,000 combined (the page's own cap).

## Extracted but dropped (21)

| id | why |
|---|---|
| ladwp-crp-cool-roof | no verified amount (amount quote missing, not on page, or figure not in the quote); property type not stated on page |
| ladwp-power-savers-smart-thermostat | newsletter teaser only: no eligibility, property-type or status line on the page (demand-response enrollment payment); property type not stated on page |
| ladwp-attic-insulation-rebate | no verified amount (amount quote missing, not on page, or figure not in the quote); property type not stated on page |
| sce-home-performance-plus | no verified amount (amount quote missing, not on page, or figure not in the quote); area-limited: Disadvantaged or Low-Income communities in SCE territory |
| sce-esa-smart-thermostat | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| sce-esa-heat-pump-water-heater | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| sce-esa-pool-pump | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| sce-esa-weatherization | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| sce-esa-multifamily-whole-building | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| sce-building-electrification-program | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| sce-esa-whole-home-pilot | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| 3cren-mhes-hpwh-contractor-incentive | paid to the contractor, not the property owner |
| socalgas-heer-energy-star-dryer | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| apu-home-incentive-program | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| cec-homes-ebd-direct-install | no verified amount (amount quote missing, not on page, or figure not in the quote); area-limited: under-resourced communities; property type not stated on page |
| cec-homes-pay-for-performance | no verified amount (amount quote missing, not on page, or figure not in the quote); property type not stated on page |
| rpu-weatherization-attic-insulation | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| rpu-weatherization-exterior-wall-insulation | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| bayren-home-energy-score | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| bayren-ease-home | no verified amount (amount quote missing, not on page, or figure not in the quote) |
| bayren-home-energy-score-rebate | page states no eligibility or property-type line for the $250 HES rebate; property type not stated on page |

## Gaps worth knowing

- No standard-tier **home energy assessment** record survived: BayREN's $250 Home Energy Score rebate has no eligibility line on its page; SCE Home Performance Plus states no dollar figure.
- **SCE / SoCalGas ESA** (income-qualified, free upgrades) is on the page but states no dollar figure per measure, so it cannot enter a total; dropped for no amount.
- Riverside attic / wall insulation are priced in cents per sq ft (10 ¢ / 15 ¢); the quote checker matches dollar figures only, so they were dropped rather than hand-entered.
- PG&E's rebates landing page and Anaheim's guideline page carried no residential efficiency dollar figures in the extracted text.
- `bayren-induction-cooktop` quotes a BayREN news post that does not state current availability; status stays unknown.
