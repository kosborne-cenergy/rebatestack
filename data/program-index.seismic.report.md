# Earthquake retrofit program index (residential) — build report

Built 2026-12-12T22:00:00.000Z. 11 programs kept across 4 proposed sources (`data/sources.seismic.json`). Goal on every record: `smb_efficiency` (the app's "home upgrades" goal). Every name starts "Earthquake retrofit — ".

**Credits / calls.** Tavily: 4 `/search` calls (basic; include_domains = earthquakebracebolt.com · earthquakesoftstory.com + californiaresidentialmitigationprogram.com · earthquakeauthority.com · berkeleyca.gov + oaklandca.gov + sf.gov + sfgov.org + ladbs.org) = 4 credits; 2 `/extract` calls (basic, markdown; 12 URLs → 11 ok / 1 failed, then 5 URLs → 5 ok) = 3 credits; **total 7 Tavily credits**. No Claude calls: the records were written by hand from the extracted text and run through `lib/quoteCheck.ts`.

**Quote check.** 91/91 quotes found verbatim on their pages. Every record has a verified amount quote that contains its figure. The cited page text is saved in `fixtures/seismic/pages.json` (9 pages). `tests/seismic-index.test.ts` re-checks every quote against it. Mutation check: changing `crmp-ebb-standard` from 3000 to 3500 turned 3 tests red ("no amount quote with 3500 found on its page"); restored, 9/9 green.

**Redirects.** earthquakebracebolt.com, /What-is-EBB, /How-Our-Program-Works/EBB-Registration-Process, /EBB-Retrofit-Grant-Program-2024/signup and /our-seismic-retrofit-programs/see-if-you-qualify all returned the same page (the CRMP EBB retrofit page, identical text). Only `https://www.earthquakebracebolt.com` is cited.

## Programs

| id | program | amount | tier | property | status | contractor | source |
|---|---|---|---|---|---|---|---|
| crmp-ebb-standard | Earthquake Brace + Bolt grant | up to $3,000 / house | standard | single_family | closed (as of 2026-12-12) | approved list (CRMP Contractor Directory); owner-builder allowed | ca-ebb |
| crmp-ebb-supplemental-income-eligible | EBB Supplemental Grant | up to $7,000 / house, on top of the $3,000 | income-qualified (≤ $94,480 household) | single_family | closed (as of 2026-12-12) | approved list | ca-ebb |
| crmp-ess-soft-story | Earthquake Soft-Story grant (living space over garage) | 75% of retrofit cost, cap $13,000 | standard | single_family | unknown | approved list (ESS Contractor Directory; no DIY) | ca-ess |
| crmp-emr-5-units … crmp-emr-10-units | Earthquake Multi-Unit Retrofit, 5–10 unit soft-story | up to $21,300 / $25,560 / $29,820 / $34,080 / $38,340 / $42,600 per building | standard | multifamily | closed; deadline 2026-09-30 | unknown (engineer required) | ca-emr |
| berkeley-retrofit-grant-construction | City of Berkeley Retrofit Grants, construction | 40% of construction cost, cap $150,000 | standard | multifamily (3+ units) | unknown | unknown | city-berkeley |
| berkeley-retrofit-grant-design | City of Berkeley Retrofit Grants, design | 75% of design cost, cap $10,000 | standard | multifamily (3+ units) | unknown | unknown | city-berkeley |

Key quotes (all verified):

- EBB amount: "Earthquake Brace + Bolt offers up to $3,000 for homeowners to seismically retrofit their houses." (earthquakebracebolt.com)
- Supplemental amount: "Income eligible homeowners can also apply for an additional grant of up to $7,000 (for families with a yearly household income of $94,480 or less)." (earthquakebracebolt.com)
- EBB status: "Sign Up to be Notified When Registration Opens" and "EBB program registration is open for a limited time each year." (earthquakebracebolt.com)
- EBB contractor: "If you hire a contractor to do the retrofit work, you must choose from the Contractor Directory." (earthquakebracebolt.com). Finder: https://www.californiaresidentialmitigationprogram.com/resources/find-a-contractor
- ESS amount: "will reimburse up to 75% of the total retrofit cost up to $13,000 depending on the house type." (earthquakesoftstory.com)
- EMR status: "Registration is Open August 19 through September 30, 2026." (CRMP EMR page)

## Calls the brief got different from the pages

- **Supplemental grant is "up to $7,000", not $10,000.** $10,000 is the $3,000 EBB grant plus the $7,000 maximum. The $7,000 is the largest regional maximum. The Supplemental Grant page lists Northern California bolt-only $2,800, Northern California brace + bolt $7,000, Southern California bolt-only $1,125 and Southern California brace + bolt $2,650. It does not say which counties count as Northern or Southern California, so one record carries $7,000 and the four maxima are saved as `amount_detail` evidence. A Southern California home would see an overstated figure. Fixing that needs a north/south county split from CRMP.
- **ESS is single-family, not multifamily.** ESS covers owner-occupied houses with living space over a garage. The multifamily soft-story program is **EMR** (5–10 units, in cities with a mandatory soft-story ordinance), indexed as six building-size tiers. The tiers exclude each other, because a building gets one tier.
- **EMR engineering money is not counted.** The page's table reads "Up to $21,300 + $7,000 in engineering costs" under the header "Incentive Amount (Inclusive of Engineering Costs)". It is unclear whether the $7,000 is added or already included, so only the base figure is recorded.

## Status rulings

- **EBB and Supplemental: closed.** The program page offers only a notify-me form for when registration opens, and says registration opens for a limited time each year. No next date is posted. The CRMP registration form page (crmp.org …/ebb-registration/status/ebb) has no open/closed text.
- **ESS: unknown.** The only "Registration Is Now Open" line is on a CRMP ad landing page for the 2024/2025 season ("New ZIP Codes added for ESS 2024!"), so it is not current. The quote is kept as `registration_page` evidence and is not used for status.
- **EMR: closed.** The posted window, August 19 – September 30, 2026, had passed by the 2026-12-12 read.
- **Berkeley: unknown.** The Retrofit Grants program page failed to extract, and the funding overview has no status line.

## Coverage and proposed sources (`data/sources.seismic.json`, not merged into ca-sources.json)

| id | layer | covers | coverage quote |
|---|---|---|---|
| ca-ebb | program_administrator | `service_area` (ZIP-limited; no county list on the page) | "As of January 15, 2025, EBB will be in over 1,100 high hazard ZIP Codes throughout California." |
| ca-ess | program_administrator | `service_area` (posted ESS ZIPs; Berkeley lists 94702, 94703, 94704, 94705, 94707, 94708, 94709, 94710) | "This is a pilot program … Program locations and ZIP Codes will be posted on the website." |
| ca-emr | program_administrator | `cities`: Albany, Berkeley, Mill Valley, Oakland, San Francisco, San Jose, Beverly Hills, Burbank, Culver City, Los Angeles, Pasadena, Santa Monica, Torrance, West Hollywood | the page's "EMR-Eligible Cities in California" table |
| city-berkeley | city | `cities`: Berkeley | Berkeley funding page |

The EBB page lists no counties, and EBB is not statewide, so neither `counties: [...]` nor `["*"]` would be faithful. `ca-ebb` and `ca-ess` therefore carry `service_area`. The current `lib/registry.ts` routes a program_administrator only when `covers.counties` is set, so these two will not route by ZIP until a ZIP list is added (CRMP publishes a ZIP Code Search but the page gives no list). `ca-ebb` and `ca-emr` share the domain californiaresidentialmitigationprogram.com.

## Checked, not indexed (notes only)

- **CEA earthquake insurance premium discount** (not a rebate): "you may be eligible to receive up to a 25% discount on your CEA earthquake insurance premium if your house meets select criteria and has been seismically retrofitted in accordance with California standards." Discount table: raised foundation 20% (built 1940–1979) / 25% (1939 or earlier); other non-slab foundation 10% / 15%.
- **Oakland:** the $250 permit fee (Voluntary Seismic Strengthening Incentive Program) is a fee reduction, not a grant. The mandatory soft-story program says "financial aid (or assistance) is not available for this program." Oakland's EBB blurb gives an income limit of $87,360, which differs from CRMP's $94,480, so CRMP's figure is used.
- **Berkeley transfer-tax refund** ("up to 1/3 of the amount you paid for the transfer tax", within one year of sale): a real owner refund, but the amount depends on the sale price and cannot be typed as a fixed figure. Not indexed.
- **San Francisco and Los Angeles:** the restricted search returned only SF's seismic retrofit *financing* page (not extracted) and nothing from ladbs.org. No owner grant or rebate was found on those domains, though the search was too narrow to rule one out.
- **Berkeley Retrofit Grants program page** (`/funding-seismic-retrofits/retrofit-grants`): Tavily extract failed.
