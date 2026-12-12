# California rebate finder: hackathon plan

Dec 12, 2026 · @Lily Sieu

## User experience

A California homeowner or landlord types an address and picks what they need, and in under a minute sees which rebates they can get, who runs each one, and which contractors can do the work. No AI chat, no jargon.

1. **Enter the address.** The app works out the electric utility, gas utility, community choice provider (CCA), city and county for that address.
2. **Pick a category.** Appliance (fridge, water heater, heat pump, induction stove), HVAC, solar and batteries, insulation and windows, roofing, EV charger, seismic retrofit.
3. **See matching programs as cards.** Each card shows the rebate amount, who administers it (for example SCE, LADWP or SoCalREN), the main eligibility rules (income, owner vs renter, home age), and a status badge: Open, Low funds, Waitlist or Closed.
4. **Pick a program.** See the approved contractors or retailers for it, the steps to apply, and a link to the official application.
5. **Check before applying.** A "Check it's still open" button runs a live lookup on the program page, because funds can run out between refreshes.

The user never sees the search layer. They see structured cards built from data we gathered ahead of time.

## Data pipeline

Our edge is knowing exactly which pages to read, so Tavily spends its calls extracting from known sources instead of hunting for them.

1. **Seed source list.** A curated table of program pages per administrator (see the source list below). Each row has a URL, administrator, territory and categories.
2. **Extract.** Run Tavily Extract on each seed URL (and Tavily Crawl on program index pages) to pull the page text.
3. **Structure.** Claude turns each page into a program record: name, administrator, territory (utility, city, county or ZIP list), categories, amount, eligibility, how to apply, contractor list URL, status, last checked.
4. **Territory lookup.** Map an address to its utilities and CCA using the CEC utility service territory maps and a ZIP or city table. For the demo, a hand-built ZIP table for a few areas is enough.
5. **Scheduled refresh.** Re-extract every source weekly. Programs change monthly to quarterly, so weekly is plenty.
6. **Discovery in quiet hours.** A Tavily Search job looks for new programs, for example "new rebate program 2027 site:sce.com", and adds new URLs to the seed list for review.
7. **Live funding check.** When a user taps "Check it's still open", run one Tavily Extract on that program's page (or Search with a short `max_age`) and look for words like "waitlist", "funds exhausted" or "closed". Update the badge and the record.

## Architecture

Go hybrid: users search a pre-built database, and Tavily runs live only for the funding check and for weekly refreshes.

| Option | Speed for user | Cost per search | Fresh? | Verdict |
| --- | --- | --- | --- | --- |
| Live search on every query | 10 to 30 s | High (many Tavily calls) | Yes | Too slow and unpredictable for non-technical users |
| Pre-built database only | Under 1 s | Near zero | Up to a week old | Misses programs that just ran out |
| **Hybrid (recommended)** | Under 1 s, plus 2 to 5 s for the live check | One Tavily call per check | Yes where it matters | Fast, cheap, and honest about funding |

Funding really does run out mid-cycle. The federal HEEHRA rebates were fully reserved statewide for single-family homes on Feb 24, 2026, and Golden State Rebates retail offers ended July 31, 2026 (source list below). A database alone would still show both as open.

Suggested stack: a simple React or Next.js front end, SQLite or Postgres for program records, a Python job for Tavily Extract plus Claude structuring, and a cron for the weekly refresh.

## Hackathon demo scope

Demo one region end to end, Los Angeles County, with three addresses that land on different administrators.

- **Addresses:** one in the City of LA (LADWP electric, SoCalGas gas), one in unincorporated LA County or El Monte (SCE, SoCalGas, Clean Power Alliance), and one in the Bay Area for contrast (PG&E, BayREN, MCE).
- **Categories:** appliances (water heater, fridge), heat pump HVAC, solar and battery, seismic retrofit.
- **Data:** about 15 seed URLs from the source list, extracted with Tavily and structured by Claude into a JSON or SQLite file before the demo.
- **Live moment:** tap "Check it's still open" on a HEEHRA card and show it flip to Closed from the live page.
- **Cut for now:** exact territory maps (use a ZIP table), user accounts, the application itself, other states.

Known gap: roofing and plumbing are mostly not covered by energy programs. Only cool roofs (LADWP) and water heaters appear. Say so on screen rather than showing an empty result.

## Who qualifies and what each program pays

The CPUC does not pay consumers directly. It approves ratepayer money, and utilities and regional networks run the programs and set the rules below. Amounts were read from each program's official page on Dec 12, 2026. Programs not run under the CPUC are marked.

| Program | Who qualifies | What the consumer gets | Contractor |
| --- | --- | --- | --- |
| [Energy Savings Assistance](https://www.cpuc.ca.gov/esa) (PG&E, SCE, SDG&E, SoCalGas) | Income at or below 250% of the federal poverty level: $39,900 for 1 person, $82,500 for 4 (Jun 2026 to May 2027). Automatic if enrolled in [CalFresh, Medi-Cal, LIHEAP, SSI, WIC and others](https://www.pge.com/en/save-energy-and-money/energy-saving-programs/energy-savings-assistance-program.html). Owners and renters. | Free: attic insulation, weatherstripping, refrigerator (if 15+ years old), furnace and water heater repair or replacement, heat pump water heater | Utility's ESA crews |
| [SGIP Residential Solar and Storage Equity](https://webproda.cpuc.ca.gov/-/media/cpuc-website/divisions/energy-division/documents/self-generation-incentive-program/sgip-fact-sheet---residential-solar-and-storage-equity_ver2.pdf) (IOUs and LADWP) | Single-family income at or below 80% of area median income (AMI), or enrolled in CARE, FERA or ESA. Low-income apartments of 5+ units also qualify. | $1.10 per Wh of battery and $3.10 per W of solar. A 15 kWh battery plus 5 kW solar is about $32,000, close to the full cost. Waitlist possible. | Approved developers |
| [SoCalGas home rebates](https://www.socalgas.com/savings/rebates-and-incentives) | SoCalGas customer, existing home, new equipment installed this year. First come, first served until Dec 31, 2026. | Tankless water heater $80 to $1,500; storage water heater $300 to $575; furnace $1.40 to $25 per kBTUh; wall oven $500; dryer $70; solar water heating $2,500 to $5,000 | Licensed contractor for furnaces |
| [SCE rebates](https://www.sce.com/save-money/rebates-financial-assistance/rebates-sce-marketplace) | SCE customer. Home Performance Plus: single-family or up to 4 units in disadvantaged or low-income communities. | $75 bill credit for a smart thermostat. Home Performance Plus: free assessment and "enhanced rebates" (amounts not posted). | Not stated |
| [SDG&E Marketplace](https://marketplace.sdge.com/rebates) | SDG&E customer | Heat pump water heater replacing electric $500; smart thermostat $40 to $75; room AC $15 | No |
| [BayREN EASE Home](https://vi.bayren.org/ease-home) | PG&E customer in the 9 Bay Area counties; home of 1 to 4 units built before 2010; income at or below 120% AMI ([$187,575 for 4 in Alameda, $239,325 in Santa Clara](https://www.bayren.org/ease-home-income-guidelines)); renters with owner's signature. Must include insulation, duct work or induction cooking. | 80% of the cost (typical project $5,000 to $7,000); knob-and-tube wiring up to $2,000; $200 Home Energy Score rebate | BayREN partner contractor required |
| [HEEHRA](https://techcleanca.com/heehrarebates/) (federal, run by CEC) | Income below 80% AMI, or 80% to 150% AMI, replacing a non-heat-pump heater | Single-family heat pump up to $8,000 (below 80% AMI) or $4,000 (80 to 150%); multifamily up to $14,000 per unit. **Fully reserved, closed to new projects.** | HEEHRA-trained contractor |
| [TECH Clean California](https://techcleanca.com/incentives/single-family-incentives) | IOU customers installing heat pump HVAC or water heaters | Amounts vary by technology and income and are not posted on the page; paid through the contractor | Enrolled contractor required |
| [Clean Power Alliance](https://cleanpoweralliance.org/programs/) (CCA) | CPA customers. Power Share and free solar are by income and location; AC and thermostat need CARE or FERA. | Battery rebate up to $3,500; 20% bill discount (Power Share); free solar and battery for income-qualified homeowners; $300 off a room AC; free smart thermostat | Not stated |
| [LADWP Consumer Rebate Program](https://www.ladwp.com/sites/default/files/2026-02/2024_FACT_SHEETS_CRP_Eng_042024.pdf) (municipal, not CPUC) | LADWP residential customer; apply within 12 months of purchase; limited funds | Heat pump water heater $1,500; heat pump HVAC $300 per ton; windows $2 per sq ft; cool roof up to $0.60 per sq ft; pool pump $500; whole house fan $200 | Not required |
| [SMUD](https://www.smud.org/HVAC) (municipal, not CPUC) | SMUD customer, individually metered home | Gas-to-electric heat pump $3,000 (variable-stage) or $2,000 (two-stage); electric-to-electric $1,000; panel and circuits up to $5,500 | SMUD Contractor Network required |
| [Earthquake Brace + Bolt](https://www.crmp.org/our-seismic-retrofit-programs/the-retrofits/ebb-retrofit) (CEA and Cal OES, not CPUC) | Wood-frame house built before 1980 on a raised foundation, in one of 1,100+ high-risk ZIP codes; yearly registration window | Up to $3,000; plus up to $7,000 more if household income is $94,480 or less | CRMP directory contractor, or do it yourself |

Two programs from the source list are gone: the California Energy-Smart Homes rebate (up to $6,500) is retired, and Golden State Rebates ended its retail offers.

For the database, these rules fit a handful of fields: income test (percent of poverty level, percent of AMI, or enrollment in CARE, FERA or CalFresh), utility, home type and age, owner or renter, contractor required, and amount type (flat, per unit, percent of cost, with a cap).

## Starter California source list

21 seed sources across investor-owned utilities (IOUs), regional energy networks (RENs), community choice providers (CCAs), municipal utilities and state programs. "Live" means the page was opened on Dec 12, 2026; rows marked "page not opened" came from search results and need a check. A CSV copy is in the project files as california-rebate-sources.csv.

| Program | Administrator | Territory | Categories | Contractor list | Status |
| --- | --- | --- | --- | --- | --- |
| [SCE rebates and Marketplace](https://www.sce.com/save-money/rebates-financial-assistance/rebates-sce-marketplace) | Southern California Edison; IOU (CPUC) | SCE electric territory, central and southern CA | Smart thermostats, electrification, income-qualified home upgrades | No, retailers only | Live |
| [PG&E building electrification and rebates](https://www.pge.com/en/clean-energy/building-electrification.html) | Pacific Gas and Electric; IOU (CPUC) | Northern and central CA | Heat pumps, all-electric appliances (Energy-Smart Homes), no-cost audits, neighborhood upgrade programs | Points to Switch Is On contractor finder | Live |
| [SoCalGas rebates](https://www.socalgas.com/savings/rebates-and-incentives) | Southern California Gas; IOU (CPUC) | SoCalGas gas territory, central and southern CA | Water heaters, furnaces, dryers, ovens, pool heaters, solar water heating | No, licensed contractor for furnaces | Live |
| [SDG&E Marketplace rebates](https://marketplace.sdge.com/rebates) | San Diego Gas and Electric; IOU (CPUC) | San Diego County, south Orange County | Smart thermostats, heat pump water heaters, room AC | No | Live; notes Golden State Rebates retail offers ended |
| [Energy Savings Assistance (ESA)](https://www.cpuc.ca.gov/esa) | PG&E, SCE, SDG&E, SoCalGas; CPUC oversees | IOU territories; CARE/FERA income limits | Free insulation, weatherization, fridge, furnace | Utility-assigned crews | Live |
| [Self-Generation Incentive Program (SGIP)](https://www.cpuc.ca.gov/sgip) | PG&E, SCE, SoCalGas, SDG&E via CSE, LADWP; CPUC | Statewide IOU territories plus LADWP | Battery storage; solar plus storage for low-income homes ($280M equity budget) | Approved developers | Live; check budget before applying |
| [TECH Clean California](https://techcleanca.com/incentives) | Statewide, CPUC funded | IOU territories | Heat pump HVAC, heat pump water heaters, single and multifamily | Yes, enrolled contractors required | Live |
| [HEEHRA (federal IRA home electrification rebates)](https://techcleanca.com/heehra/) | California Energy Commission, delivered by TECH Clean California | Statewide, income-qualified | Heat pumps, panels, wiring, insulation | Yes, HEEHRA-trained contractors only | Fully reserved: single-family since Feb 24 2026, multifamily since Sep 1 2026 |
| [CEC IRA rebate programs (HOMES)](https://www.energy.ca.gov/programs-and-topics/programs/inflation-reduction-act-residential-energy-rebate-programs) | California Energy Commission | Statewide | Whole-home efficiency (pay for performance) | Not yet | Implementer RFP Oct 2026; page not opened |
| [Golden State Rebates](https://goldenstaterebates.clearesult.com/) | CPUC statewide, run by CLEAResult | IOU customers; AC offer for Clean Power Alliance | Instant retail rebates; $300 instant AC | Retailers | Winding down: retail offers ended Jul 31 2026 |
| [BayREN EASE Home and more](https://www.bayren.org) | Bay Area Regional Energy Network (ABAG); REN (CPUC) | 9 Bay Area counties | Health and comfort upgrades (EASE Home, up to 80% of cost), Home Energy Score rebate, income-qualified | Yes, Find a Qualified Contractor page | Live |
| [SoCalREN multifamily programs](https://socalren.org/multifamily/general_multifamily) | Southern California Regional Energy Network (LA County); REN (CPUC) | SCE and SoCalGas territory | Multifamily efficiency, hard-to-reach direct install | Unknown | Linked from I-REN; page not opened |
| [I-REN incentive finder](https://iren.gov/181/More-Energy-Solutions) | Inland Regional Energy Network; REN (CPUC) | Riverside and San Bernardino counties | Links to ESA, LIHEAP, electrification, SOMAH | No | Live |
| [SDREN](https://sdcommunitypower.org/sdren/) | San Diego Regional Energy Network (San Diego Community Power); REN (CPUC) | San Diego County | Efficiency upgrades for owners, renters, buildings | Unknown | Live |
| [LADWP Consumer Rebate Program](https://www.ladwp.com/crp) | Los Angeles Dept of Water and Power; municipal, not CPUC | City of Los Angeles | Cool roofs, windows, HVAC, heat pumps, heat pump water heaters, pool pumps, whole house fans | Not listed | Live |
| [SMUD home rebates](https://www.smud.org/Rebates-and-Savings-Tips/Rebates-for-My-Home) | Sacramento Municipal Utility District; municipal, not CPUC | Sacramento County | Appliances, HVAC, heat pump water heaters, instant store rebates | Yes, SMUD Contractor Network required for HVAC | Live |
| [Clean Power Alliance programs](https://cleanpoweralliance.org/programs/) | Clean Power Alliance; CCA | LA and Ventura county cities (SCE wires) | Sun Storage battery rebate up to $3,500, demand response credits, EV charging | No | Live |
| [MCE rebates](https://mcecleanenergy.org/rebates) | MCE; CCA | Marin, Contra Costa, Napa, Solano | Electrification, EV, solar, income-qualified extras | Yes, contractor finder tool | Live |
| [Earthquake Brace + Bolt](https://www.crmp.org/our-seismic-retrofit-programs/the-retrofits/ebb-retrofit) | California Residential Mitigation Program (CEA + Cal OES); not CPUC | High-risk ZIP codes; owners and rentals | Seismic retrofit of older homes (foundation bolting and bracing), up to $3,000 | Contractor directory (confirm) | URL from CEA release; page not opened |
| [Earthquake Multi-Unit Retrofit (EMR)](https://www.crmp.org/our-seismic-retrofit-programs/the-retrofits/emr-retrofit) | California Residential Mitigation Program; not CPUC | 14 cities with soft-story ordinances; 5 to 10 unit buildings | Soft-story retrofit, up to $49,600 | Unknown | Registration opened 2026 |
| [The Switch Is On](https://www.switchison.org/ca) | Building Decarbonization Coalition (nonprofit); aggregator | Statewide | Incentive finder, contractor finder, product finder for electrification | Yes, statewide contractor finder | Live; closest existing competitor and a good seed source |

Two things to note. The Switch Is On already offers an incentive and contractor finder, so the pitch should stress plain language, the administrator view, non-energy categories like seismic, and the live funding check. Brace + Bolt and EMR are not CPUC programs, but they cover the "foundation straps" ask from the mentor conversation.

Other sources found: [HEEHRA status news](https://techcleanca.com/about/news/heehra-rebates-for-single-family-homes-in-northern-california-fully-reserved-as-of-february-24-2026/), [BayREN EASE Home launch](https://abag.ca.gov/news/bayren-launching-ease-home-program-replace-single-family-home), [EMR press release](https://www.earthquakeauthority.com/press-room/press-releases/2026/earthquake-multi-unit-retrofit-emr-program-opens-registration-targets-soft-story-apartment-buildings-in-14-earthquake-prone-california-cities).
