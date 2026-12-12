# Wildfire home-hardening program index (residential): build report

Built 2026-12-12 (`built_at` in `data/program-index.wildfire.json`). **5 programs kept**, under 3 proposed sources (`data/sources.wildfire.json`, not merged into `data/ca-sources.json`). Every record has goal `smb_efficiency` (the app's home-upgrades goal), applicant `property_owner`, and a name that starts with "Wildfire hardening — ".

**Credits / calls.** Tavily: 6 `/search` calls (basic, max 8 results, include_domains per query) = **6 credits**. 2 `/extract` calls (basic, markdown): 14 URLs (3 credits) + 4 URLs (1 credit), so **18 pages and 4 credits**, with 18 ok and 0 failed (the CWMP application portal returned only a "CSS Error" stub, 46 chars). **Total: 10 Tavily credits.** No Claude/LLM extraction calls. Every record was written by hand from the page text and then run through `lib/quoteCheck.ts`.

**Quote check.** All 44 quotes on the kept records were found verbatim on their pages (44/44). No amounts were nulled and no statuses downgraded. The 7 cited pages are saved in `fixtures/wildfire/pages.json`, and `tests/wildfire-index.test.ts` re-checks every quote against them, including the source coverage quotes. A mutation check (CWMP amount 40000 → 45000) turned 3 tests red; restoring the amount made them green again.

**Keep rule.** The program must pay for, or perform, home hardening or defensible-space work for a residential owner. The amount must be typed from a verified quote that contains the figure. If the program does the work free and states no dollar figure, `amount` is null, a verified `benefit` quote is attached, and `notes` starts "No cost". Income tiers are separate records. Status comes from a verified quote, otherwise "unknown". Contractor and who-submits are set only from verified quotes. Each `source_id` lists only the counties its official page names. A program limited to sub-county communities says "confirm your address" in `notes`.

## Programs

| id | what it pays for | amount | tier | status | property | source (counties) | amount / benefit URL |
|---|---|---|---|---|---|---|---|
| cwmp-hardening-iq-le120ami | retrofit + defensible space, full cost at ≤120% AMI | up_to $40,000 / household | income-qualified | unknown | single_family | cwmp (Lake, Shasta, Siskiyou, El Dorado, Tuolumne) | https://www.caloes.ca.gov/wp-content/uploads/CWMP/Framework/A8-OutreachToolkit-September-10-2025.pdf |
| cwmp-hardening-cost-share-gt120ami | same work, homeowner pays 10% (cap $3,000) at >120–200% AMI or 25% (cap $6,000) above 200% | null (no figure published) | standard | unknown | single_family | cwmp (same 5) | https://www.caloes.ca.gov/wp-content/uploads/CWMP/CWMP-Monthly-Status-Report-July-2026.pdf |
| sdcounty-cwmp-hardening-iq-le120ami | CWMP pilot in Dulzura / Campo / Potrero | up_to $40,000 / household | income-qualified | **closed** | single_family + multifamily (not apartment complexes) | sdcounty-fire-cwmp (San Diego) | https://www.caloes.ca.gov/wp-content/uploads/CWMP/Framework/A8-OutreachToolkit-September-10-2025.pdf |
| fscsdc-defensible-space-assistance | one free day of defensible-space crew work (SDG&E-funded) | null, no cost | income-qualified (≤50% AMI) | **closed** through end of 2026 | single_family | fsc-san-diego (San Diego) | https://firesafesdcounty.org/dsap |
| fscsdc-compliance-assistance | one free day of work for owners with a notice to abate (SDG&E-funded) | null, no cost | income-qualified (≤50% AMI) | **closed** through end of 2026 | single_family | fsc-san-diego (San Diego) | https://firesafesdcounty.org/compliance/ |

Notes on amounts:
- **CWMP $40,000.** The 2025 Cal OES outreach toolkit says "as much as $40,000", which is typed as `up_to`. The July 2026 status report says the program covers "the full cost … upwards of $40,000" at or below 120% AMI, and its average grand total per home is $51,573.05. So $40,000 may understate the work actually done. Both quotes are on the record.
- **Status.** The CWMP statewide status is unknown. The status report says "The Shasta team has stopped accepting new applications", and no open/closed line was read for Lake, Siskiyou, El Dorado or Tuolumne.

## Per-ZIP (demo / test ZIPs, county from `lib/registry.ts`)

| ZIP | county | wildfire programs |
|---|---|---|
| 92805 Anaheim | Orange | none found |
| 92618 Irvine | Orange | none found |
| 95814 Sacramento | Sacramento | none found |
| 90012 Los Angeles | Los Angeles | none found |
| 94103 San Francisco | San Francisco | none found |
| 93721 Fresno | Fresno | none found |
| 92501 Riverside | Riverside | none live (CWMP "program development underway" in Riverside County) |
| 92101 San Diego | San Diego | sdcounty-cwmp-hardening-iq-le120ami (closed; Dulzura/Campo/Potrero only), fscsdc-defensible-space-assistance (closed; south-county area), fscsdc-compliance-assistance (closed) |

None of the three San Diego programs is open as of the pages read on 2026-12-12. Downtown 92101 is also outside the CWMP project areas.

## Proposed sources (`data/sources.wildfire.json`)

| id | layer | domain | covers.counties | coverage quote |
|---|---|---|---|---|
| cwmp | state | caloes.ca.gov | Lake, Shasta, Siskiyou, El Dorado, Tuolumne | "established local FEMA HMGP programs in San Diego, Shasta, Lake, Tuolumne, and El Dorado Counties…" + Siskiyou "State-only funded project" (status report) |
| sdcounty-fire-cwmp | county | sandiegocounty.gov | San Diego | "The state chose three San Diego County communities for the pilot." |
| fsc-san-diego | program_administrator | firesafesdcounty.org | San Diego | DSAP page: offered by the Fire Safe Council of San Diego County… / "a part of San Diego County not within our 2026 DSAP service area" |

None of these sources claims statewide coverage. San Diego is kept out of `cwmp` on purpose: its pilot sits under `sdcounty-fire-cwmp`, so a San Diego ZIP does not see the program twice.

## Dropped / report-only

| item | why |
|---|---|
| Wildfire Prepared Home (IBHS) | A designation, not a rebate. The homeowner pays a "$125 application fee (nonrefundable)", and IBHS says "Insurance discounts are not guaranteed and vary by insurer and state." Insurance note only. (wildfireprepared.org/frequently-asked-questions; available in CA per /incentives) |
| CA Dept of Insurance "Safer from Wildfires" discounts | An insurance discount, not a rebate. CDI: "Insurance Commissioner Ricardo Lara is requiring insurance companies to give discounts to residential and commercial policyholders under the Safer from Wildfres framework", and the amount varies by insurer. Insurance note only. |
| CWMP San Diego above-120%-AMI tier | The county page says "The program is for residents with low or moderate income." The statewide cost-share table still lists 12 San Diego applicants above 120% AMI. Not resolved, so no standard-tier SD record. |
| CWMP Riverside County | "program development underway"; no live program read. |
| Fire Safe Council of San Diego County Home Assessment Program | A free assessment only, with no work paid or performed. |
| CAL FIRE Wildfire Prevention Grants / CA Fire Safe Council grants | Grants go to organizations (community chipping days, fuel breaks), not to individual owners. |
| Sacramento County fire safe councils | The page is coordination and education only. It names no owner-paid program. |
| LA County (recovery.lacounty.gov, file.lacounty.gov) | Rebuild guidance and plans only. No owner grant or vent rebate found. |
| Orange County, SCE, SDG&E (direct) | No owner home-hardening payment program surfaced in the searches. SDG&E funds both Fire Safe Council programs above. |
| City of San Diego Home Risk Assessment | A fee ($163) for the owner, not a payment. |

## What was not searched

The ZIP list's Orange, LA, Riverside and Sacramento counties got one search each (shared queries). Their fire-district and city sites (OCFA, LA County Fire, CAL FIRE RRU, Metro Fire) and SCE's site were not crawled page by page. "None found" means none in these 6 searches and 18 pages, not that none exists.
