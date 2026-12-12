# Wide program index — build report

Built 2026-12-12T20:44:41.356Z. 17 programs kept from 55 extracted, across 7 registry sources. Pages read: 40 of 40 picked (15 sources). Tavily credits: 17. Claude fact calls: one per site group (16 hosts). Quote check: 137/137 quotes found verbatim on their pages.

Keep rule: applicant includes property_owner; property_type non-empty and only single_family/multifamily; amount quote verified on the page; not area-limited; status kept only with a verified status quote, else unknown; source_id = registry id of the page the amount quote came from.

## Count by goal

| goal | n |
|---|---|
| heat_pump | 17 |

## Count by source

| source_id | n |
|---|---|
| scaqmd | 4 |
| bayren | 1 |
| cec | 2 |
| tech-clean-ca | 4 |
| sce | 1 |
| smud | 3 |
| anaheim-pu | 2 |

## Programs

| id | goal | source | amount | status | IQ only | property | URL |
|---|---|---|---|---|---|---|---|
| aqmd-go-zero-single-family-hvac | heat_pump | scaqmd | per_unit $500/heat pump | open |  | single_family | https://www.aqmd.gov/home/go-zero-faqs |
| aqmd-go-zero-single-family-water-heater | heat_pump | scaqmd | per_unit $500/unit | open |  | single_family | https://www.aqmd.gov/home/go-zero-faqs |
| aqmd-go-zero-multifamily-hvac | heat_pump | scaqmd | per_unit $500/heat pump (cap $300000) | open |  | multifamily | https://www.aqmd.gov/home/go-zero-faqs |
| aqmd-go-zero-multifamily-water-heater | heat_pump | scaqmd | per_unit $500/unit (cap $300000) | open |  | multifamily | https://www.aqmd.gov/home/go-zero-faqs |
| bayren-bambe-multifamily | heat_pump | bayren | per_unit $1500/apartment upgraded | open |  | multifamily | https://bayren.org/multifamily-property-owners/available-rebates |
| cec-heehra-single-family | heat_pump | cec | up_to $8000/system (cap $8000) | unknown | yes | single_family | https://www.energy.ca.gov/programs-and-topics/programs/inflation-reduction-act-residential-energy-rebate-programs-california |
| cec-heehra-multifamily | heat_pump | cec | up_to $14000/unit | open | yes | multifamily | https://www.energy.ca.gov/programs-and-topics/programs/inflation-reduction-act-residential-energy-rebate-programs-california |
| tech-heehra-single-family | heat_pump | tech-clean-ca | up_to $8000/home (cap $8000) | closed | yes | single_family | https://techcleanca.com/incentives/heehrarebates/ |
| tech-heehra-multifamily | heat_pump | tech-clean-ca | up_to $14000/residential unit (cap $14000) | closed | yes | multifamily | https://techcleanca.com/incentives/heehrarebates/ |
| tech-multifamily-standard-hpwh | heat_pump | tech-clean-ca | per_unit $4500/unit | closed |  | multifamily | https://techcleanca.com/incentives/multifamily-information/multifamily-standard-incentives |
| tech-multifamily-standard-hvac | heat_pump | tech-clean-ca | per_unit $4000/compressor | closed |  | multifamily | https://techcleanca.com/incentives/multifamily-information/multifamily-standard-incentives |
| sce-tech-heat-pump-hvac-single-family | heat_pump | sce | per_unit $1000/system (cap $2000) | unknown |  | single_family | https://www.sce.com/factsheet/ConsolidatedHeatPumpPrograms |
| smud-heat-pump-hvac-gas-to-electric | heat_pump | smud | fixed $3000/system | unknown |  | single_family+multifamily | https://www.smud.org/Rebates-and-Savings-Tips/Rebates-for-My-Home/Heating-and-Cooling-Rebates |
| smud-heat-pump-hvac-electric-to-electric | heat_pump | smud | fixed $1000/system | unknown |  | single_family+multifamily | https://www.smud.org/Rebates-and-Savings-Tips/Rebates-for-My-Home/Heating-and-Cooling-Rebates |
| smud-heat-pump-water-heater | heat_pump | smud | up_to $4000/unit (cap $4000) | unknown |  | single_family+multifamily | https://www.smud.org/Rebates-and-Savings-Tips/Rebates-for-My-Home/Home-Appliances-and-Electronics-Rebates |
| apu-heat-pump-hvac | heat_pump | anaheim-pu | per_unit $200/ton | open |  | single_family+multifamily | https://www.anaheim.net/2579/Heating-Cooling-Systems |
| apu-heat-pump-mini-split | heat_pump | anaheim-pu | per_unit $200/ton | open |  | single_family+multifamily | https://www.anaheim.net/2579/Heating-Cooling-Systems |

## Duplicates of seed programs (do not double-count)

| new id | seed id | note |
|---|---|---|
| apu-heat-pump-hvac | apu-heat-pump | same APU $200/ton rebate, same page |
| smud-heat-pump-hvac-gas-to-electric | smud-heat-pump-hvac | same SMUD $3,000 gas-to-electric HVAC rebate (seed quotes the news release, new quotes the rebate page) |
| tech-heehra-single-family | heehra-sf | same HEEHRA single-family rebate; new one carries the $8,000 amount, still closed |
| cec-heehra-single-family | heehra-sf | same HEEHRA single-family rebate as listed by CEC (administrator); TECH implements it. Status unknown on the CEC page vs closed on TECH — use TECH |
| sce-tech-heat-pump-hvac-single-family | tech-sce-hvac | same TECH HVAC rebate on SCE's factsheet; seed says closed, new extraction found no status quote (unknown) — treat as closed |
| aqmd-go-zero-single-family-hvac | aqmd-go-zero-sf | same Go Zero residential HVAC rebate; seed reads $1,000 (3+ tons) from the newsletter, FAQ reads $500 per heat pump — amounts disagree, keep one |

Also duplicated WITHIN the new set: `cec-heehra-multifamily` and `tech-heehra-multifamily` are the same HEEHRA multifamily rebate ($14,000/unit) — and their statuses CONFLICT (CEC page: open; TECH page: closed). Count one. `apu-heat-pump-mini-split` quotes the same $200/ton line as `apu-heat-pump-hvac`; likely one rebate.

## Demo-ZIP impact (heat_pump, property_owner, single_family)

New programs whose source_id is in the ZIP's sources and that list single_family, goal heat_pump. "dup" = already in the seed.

- **92618**: aqmd-go-zero-single-family-hvac (per_unit $500/heat pump, open, dup of aqmd-go-zero-sf); aqmd-go-zero-single-family-water-heater (per_unit $500/unit, open); cec-heehra-single-family (up_to $8000/system (cap $8000), unknown, IQ, dup of heehra-sf); tech-heehra-single-family (up_to $8000/home (cap $8000), closed, IQ, dup of heehra-sf); sce-tech-heat-pump-hvac-single-family (per_unit $1000/system (cap $2000), unknown, dup of tech-sce-hvac)
- **92805**: aqmd-go-zero-single-family-hvac (per_unit $500/heat pump, open, dup of aqmd-go-zero-sf); aqmd-go-zero-single-family-water-heater (per_unit $500/unit, open); cec-heehra-single-family (up_to $8000/system (cap $8000), unknown, IQ, dup of heehra-sf); tech-heehra-single-family (up_to $8000/home (cap $8000), closed, IQ, dup of heehra-sf); apu-heat-pump-hvac (per_unit $200/ton, open, dup of apu-heat-pump); apu-heat-pump-mini-split (per_unit $200/ton, open)
- **95814**: cec-heehra-single-family (up_to $8000/system (cap $8000), unknown, IQ, dup of heehra-sf); tech-heehra-single-family (up_to $8000/home (cap $8000), closed, IQ, dup of heehra-sf); smud-heat-pump-hvac-gas-to-electric (fixed $3000/system, unknown, dup of smud-heat-pump-hvac); smud-heat-pump-hvac-electric-to-electric (fixed $1000/system, unknown); smud-heat-pump-water-heater (up_to $4000/unit (cap $4000), unknown)

## Extracted but dropped

| id | goal | why |
|---|---|---|
| aqmd-go-zero-small-business | smb_efficiency | not open to property owners; includes commercial |
| sacmetro-clean-cars-4-all | ev | property type not stated on page |
| sacmetro-infrastructure-incentives | ev | no verified amount; property type not stated on page |
| carb-lct-light-duty-equity-clean-mobility | ev | no verified amount; property type not stated on page |
| carb-community-air-protection-incentives | ev | no verified amount; property type not stated on page |
| socalren-htr-direct-install-multifamily | heat_pump | no verified amount |
| ladwp-sgip-residential | solar_battery | no verified amount; property type not stated on page |
| ladwp-solar-rooftops | solar_battery | no verified amount; property type not stated on page |
| ladwp-shared-solar-multifamily | solar_battery | no verified amount |
| ladwp-commercial-ev-charger-rebate | ev | no verified amount; property type not stated on page |
| ladwp-commercial-direct-install | smb_efficiency | no verified amount; not open to property owners; includes commercial |
| ladwp-boss-commercial | smb_efficiency | no verified amount; not open to property owners; includes commercial |
| ladwp-commercial-product-marketplace | smb_efficiency | no verified amount; not open to property owners; includes commercial |
| ladwp-commercial-lighting-incentive | smb_efficiency | no verified amount; not open to property owners; includes commercial |
| valleyair-charge-up | ev | includes commercial |
| valleyair-drive-clean-rebate | ev | no verified amount; property type not stated on page |
| valleyair-calevip | ev | property type not stated on page |
| valleyair-communities-in-charge | ev | no verified amount; property type not stated on page |
| irvine-cdbp-hpwh-contractor-training | heat_pump | no verified amount; property type not stated on page |
| irs-25c-energy-efficient-home-improvement-credit | heat_pump | no verified amount; property type not stated on page |
| irs-25d-residential-clean-energy-credit | solar_battery | no verified amount; property type not stated on page |
| irs-25e-previously-owned-clean-vehicles-credit | ev | no verified amount; property type not stated on page |
| irs-30c-alternative-fuel-vehicle-refueling-property-credit | ev | no verified amount; property type not stated on page |
| irs-30d-new-clean-vehicle-credit | ev | no verified amount; property type not stated on page |
| irs-45w-qualified-commercial-clean-vehicle-credit | ev | no verified amount; not open to property owners; property type not stated on page |
| irs-179d-energy-efficient-commercial-buildings-deduction | smb_efficiency | no verified amount; not open to property owners; includes commercial |
| tech-sfv-single-family | heat_pump | no verified amount; area-limited: Aliso Canyon priority community ZIP codes in the San Fernando Valley |
| sce-tech-heat-pump-water-heater | heat_pump | property type not stated on page |
| sce-pre-owned-ev-rebate | ev | property type not stated on page |
| sce-charge-ready-home | ev | property type not stated on page |
| sce-charge-smart | ev | property type not stated on page |
| sce-consumer-assistance-program | ev | property type not stated on page |
| sce-home-ev-charger-installation-discount | ev | property type not stated on page |
| sce-sgip-ratepayer-residential | solar_battery | no verified amount; property type not stated on page |
| sce-sgip-rsse | solar_battery | no verified amount; property type not stated on page |
| sce-portable-power-station-rebate | solar_battery | property type not stated on page; area-limited: Tier 2 or Tier 3 high fire risk areas |
| sce-new-home-energy-storage-pilot | solar_battery | no verified amount |
| sce-smart-thermostat-incentive | smb_efficiency | not open to property owners; property type not stated on page |

## Pages that failed or yielded nothing

All 40 picked pages extracted (first batch of 20 timed out at 30 s and was re-read at 60 s). Pages that produced no extracted program at all:

- tech-clean-ca: https://techcleanca.com/incentives/single-family-incentives
- socalgas: https://www.socalgas.com/savings/rebates-and-incentives
- socalgas: https://eecp.socalgas.com/m/rebates/3702M/2023PHR
- socalgas: https://eecp.socalgas.com/m/rebates/3702M/2023TWH
- socalgas: https://eecp.socalgas.com/m/rebates/3702M/2019SWH
- smud: https://www.smud.org/Rebates-and-Savings-Tips/Go-Electric/Residential-Go-Electric
- smud: https://www.smud.org/Rebates-and-Savings-Tips/Rebates-for-My-Home
- scaqmd: https://www.aqmd.gov/go-zero/go-zero-other-incentives
- socalren: https://socalren.org/residential/homeowners
- socalren: https://socalren.org/residential
- bayren: https://bayren.org/home-rebates
- bayren: https://bayren.org/homeowners/your-home-energy-score-hes-rebate
- bayren: https://bayren.org/homeowners/efficiency-and-sustainable-energy-ease-home-program
- city-irvine: https://cityofirvine.org/sustainability/rebates-incentives
- ladwp: https://ladwp.com/residential-services/programs-and-rebates-residential
- ladwp: https://ladwp.com/residential-services/assistance-programs/efficient-product-marketplace-epm

Sources in the registry with no program-type page in the snapshot (not read): doe-home-rebates, cpuc, energy-upgrade-ca, golden-state-rebates, 3c-ren, la-county, orange-county, sacramento-county, city-los-angeles, city-anaheim, pge, sdge. Skipped as business-only or non-residential: usda-reap, city-sacramento (mobility pages), sf-environment (press only), baaqmd (event page + PDF).
