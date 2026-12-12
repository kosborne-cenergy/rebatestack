# EV + solar/battery program index — build report

Built 2026-12-12T21:19:16.866Z. 8 programs kept from 8 rebuilt, across 3 registry sources. Quote check (lib/quoteCheck.ts): 21/21 quotes found verbatim on their pages; 0 amounts nulled.

Pages: three from the widen-index extraction (2026-12-12) plus one fresh Tavily /extract batch (basic depth, 8 URLs, 2 read, 6 failed: five guessed sce.com sub-page URLs 404'd and airquality.org/SacCleanCars4All could not be fetched; usage reported 0 credits).

Rules: applicant property_owner; property_type single_family + multifamily only when the page names no housing restriction (each such program carries a note saying so); amount typed as stated and backed by a verified quote; status only from a verified status quote, else unknown; income_qualified_only true when the amount is for income-qualified households; source_id = registry id of the page's domain.

## Programs

| id | goal | source | amount | tier | status | URL |
|---|---|---|---|---|---|---|
| sce-charge-ready-home | ev | sce | up_to $4,200 / Level 2 home EV charger installation (incl. electrical panel upgrade) | standard | unknown | https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates |
| sce-pre-owned-ev-rebate | ev | sce | fixed $1,000 / pre-owned EV purchase or lease | standard | unknown | https://evrebates.sce.com/ |
| sce-pre-owned-ev-rebate-plus | ev | sce | fixed $4,000 / pre-owned EV purchase or lease | income_qualified | unknown | https://evrebates.sce.com/ |
| sce-charge-smart | ev | sce | up_to $100 | standard | unknown | https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates |
| sce-consumer-assistance-program | ev | sce | up_to $1,500 / vehicle retired | income_qualified | unknown | https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates |
| sce-home-ev-charger-installation-discount | ev | sce | fixed $100 / professional Level 2 charger installation | standard | unknown | https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates |
| sacmetro-clean-cars-4-all | ev | sacmetro-aqmd | up_to $9,500 / new or nearly new plug-in, battery-electric or hydrogen vehicle | income_qualified | unknown | https://www.airquality.org/residents/incentive-programs |
| valleyair-charge-up | ev | valleyair | per_unit $5,000 / Level 2 single-port charger (cap $50,000) | standard | open | https://valleyair.org/grants/charge-up |

## Quotes

### sce-charge-ready-home

- **amount** (verified): "Claim up to $4,200 in rebates when installing a Level 2 EV charger." — https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates
- **eligibility** (verified): "Receive up to $4,200 to help upgrade your home's electrical panel" — https://evrebates.sce.com/
- note: Housing type is unrestricted on the page: it names no single-family or multifamily limit, so both are listed. Neither page states an income tier for the $4,200 maximum; check evhome.sce.com before relying on the full amount.

### sce-pre-owned-ev-rebate

- **amount** (verified): "Purchase or lease an eligible pre-owned EV and receive a $1,000 rebate." — https://evrebates.sce.com/
- **eligibility** (verified): "Southern California Edison (SCE) is offering a pre-owned EV rebate of $1,000 or $4,000 to customers who purchase or lease an eligible pre-owned (used) EV." — https://evrebates.sce.com/
- **deadline** (verified): "To be considered for a Standard Rebate, a complete application must be submitted by December 31, 2026." — https://evrebates.sce.com/
- **window** (verified): "Submit an application within 180 days of vehicle purchase" — https://evrebates.sce.com/
- deadline: 2026-12-31
- note: Housing type is unrestricted on the page: it names no single-family or multifamily limit, so both are listed. Standard tier ends: applications due December 31, 2026; from January 1, 2027 only income-qualified customers are eligible.

### sce-pre-owned-ev-rebate-plus

- **amount** (verified): "Income-qualified applicants who purchase or lease an eligible pre-owned EV can receive a $4,000 rebate." — https://evrebates.sce.com/
- **eligibility** (verified): "Effective January 1, 2027, only income-qualified customers will be eligible for a rebate." — https://evrebates.sce.com/
- **window** (verified): "Submit an application within 180 days of vehicle purchase" — https://evrebates.sce.com/
- note: Housing type is unrestricted on the page: it names no single-family or multifamily limit, so both are listed. The SCE landing page's "up to $4,000" is this income-qualified tier; the standard tier is $1,000 (sce-pre-owned-ev-rebate).

### sce-charge-smart

- **amount** (verified): "Receive up to $100 just by charging smarter." — https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates
- **eligibility** (verified): "Take advantage of our available rebates and incentives to save on costs when purchasing or leasing a new or pre-owned (used) electric vehicle (EV)." — https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates
- note: Housing type is unrestricted on the page: it names no single-family or multifamily limit, so both are listed. An incentive for shifting EV charging, not an equipment rebate.

### sce-consumer-assistance-program

- **amount** (verified): "Earn up to $1,500 for retiring your operational vehicle." — https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates
- **eligibility** (verified): "Take advantage of our available rebates and incentives to save on costs when purchasing or leasing a new or pre-owned (used) electric vehicle (EV)." — https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates
- note: Housing type is unrestricted on the page: it names no single-family or multifamily limit, so both are listed. Flagged income-qualified conservatively: the SCE page states no income test, but the $1,500 retirement payment is the income-eligible tier of California's Consumer Assistance Program (not verified on this page). For retiring an operational vehicle.

### sce-home-ev-charger-installation-discount

- **amount** (verified): "Explore top-rated Level 2 chargers and save $100 on professional installation through the SCE Home Electrification Marketplace." — https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates
- **eligibility** (verified): "Certain incentives may even help cover the cost of your EV charging station." — https://www.sce.com/clean-energy-efficiency/electric-vehicles/rebates-rates
- note: Housing type is unrestricted on the page: it names no single-family or multifamily limit, so both are listed.

### sacmetro-clean-cars-4-all

- **amount** (verified): "get a grant up to $9,500 towards the purchase of a new or nearly new plug-in electric" — https://www.airquality.org/residents/incentive-programs
- **eligibility** (verified): "Clean Cars 4 All helps low-income Sacramento County residents get a new mobility option when they turn in an old vehicle for scrap." — https://www.airquality.org/residents/incentive-programs
- note: Housing type is unrestricted on the page: it names no single-family or multifamily limit, so both are listed. Low-income Sacramento County residents only; requires scrapping an old vehicle. Status unknown: the page's status line reads both Open and Closed.

### valleyair-charge-up

- **amount** (verified): "Level 2 Single Port | $5,000 | None" — https://valleyair.org/grants/charge-up
- **amount** (verified): "Funding Cap | $50,000 annually per applicant/site" — https://valleyair.org/grants/charge-up
- **status** (verified): "The District is currently accepting applications for its Charge Up! Program." — https://valleyair.org/grants/charge-up
- **eligibility** (verified): "This Program provides funding for public agencies, businesses, and property owners of multi-unit dwellings (i.e. apartment complexes, condominiums, etc.) in the San Joaquin Valley to install electric vehicle (EV) chargers." — https://valleyair.org/grants/charge-up
- note: Housing type is restricted on the page to multi-unit dwellings, so only multifamily is listed; the program's public-agency and business applicants are out of scope for this entry. Level 2 dual port is $6,000 and Level 3/DC fast $25,000 (30% cost share).

## Dropped

| id | goal | why |
|---|---|---|
| sce-portable-power-station-rebate | solar_battery | area-limited to SCE Tier 2/Tier 3 high fire risk areas; Program has no field to carry that limit, so it would show to every SCE address |
| sce-sgip-ratepayer-residential | solar_battery | no amount on the page; ratepayer budgets closed to new applicants |
| sce-sgip-rsse | solar_battery | no amount on the page; equity budget exhausted, waitlisted |
| sce-new-home-energy-storage-pilot | solar_battery | for new-home developers, not property owners; closed; no amount |
| ladwp-sgip-residential | solar_battery | no amount on the LADWP solar page |
| ladwp-solar-rooftops | solar_battery | participation program, no rebate amount |
| ladwp-shared-solar-multifamily | solar_battery | bill-fixing program for residents, no rebate amount |
| valleyair-calevip | ev | funds publicly available charging stations (business/public), not a home rebate |
| valleyair-drive-clean-rebate | ev | no amount on the page read |
| sacmetro-infrastructure-incentives | ev | no amount; closed; charging/fueling infrastructure for fleets |
| ladwp-commercial-ev-charger-rebate | ev | commercial |

No solar/battery program survived: every residential solar/battery entry on the pages read either states no dollar amount or is area-limited.

## Open questions

- sce-charge-ready-home: neither page states whether the $4,200 maximum is income-qualified only (evhome.sce.com not read). Listed as standard; check before demoing a standard-tier total.
- sce-consumer-assistance-program: flagged income-qualified without an on-page quote (the $1,500 retirement tier is the income-eligible tier of the state CAP; unverified here).
- sce-pre-owned-ev-rebate (standard $1,000) has a deadline of 2026-12-31; after that only the income-qualified $4,000 tier remains.
