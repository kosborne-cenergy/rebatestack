# Tax + financing options for California owners (`data/program-index.finance.json`)

**These are not rebates.** Every record has `amount: null`, so it never adds dollars to a total. `tests/finance-index.test.ts` checks that a stack over these records contributes $0, alone and next to the seed rebates, for every goal, property type, applicant and tier.

Read 2026-12-12 with Tavily (`/search` to find the official pages, `/extract` advanced to read them). Every quote below is checked by `lib/quoteCheck.ts` against the saved page text in `fixtures/finance/pages.json`: 32 of 32 quotes verified, 5 of 5 records kept.

## Records

| Record | Goal | Who | Status | Benefit (quoted) | Source |
|---|---|---|---|---|---|
| Tax — California solar property-tax new construction exclusion (Rev. & Tax. Code §73) | solar_battery | owner; single-family, multifamily | open, ends for systems completed on or after Jan 1, 2027 (deadline 2026-12-31) | "When an active solar energy system is installed, it is not assessed, meaning that the existing assessment will not increase." | `ca-boe` (proposed), [BOE](https://www.boe.ca.gov/proptaxes/active-solar-energy-system) |
| Financing — GoGreen Home energy loans (CAEATFA) | smb_efficiency | owner; single-family, 2-4 units | unknown (no status line) | "GoGreen Home offers a credit enhancement to mitigate the risk of default, which enables participating lenders to offer lower rates, longer payback terms and higher loan amounts…" | `caeatfa-gogreen` (proposed), [CAEATFA](https://www.treasurer.ca.gov/caeatfa/gogreen/home) |
| Financing — Residential PACE (repaid on your property-tax bill) | smb_efficiency | owner; single-family | unknown (depends on your city/county) | "Homeowners should know the money borrowed and associated costs are added to your property taxes for the term of the PACE contract." | `ca-dfpi` (proposed), [DFPI](https://dfpi.ca.gov/regulated-industries/property-assessed-clean-energy-pace-program-administrators/pace-property-assessed-clean-energy-what-homeowners-need-to-know) |
| Financing — SoCalGas Zero-Percent On-Bill Financing (multifamily owners, common areas) | smb_efficiency | owner; multifamily (owner not living on site) | unknown | "On-Bill Financing offers interest free financing for the purchase and installation of equipment covered by SoCalGas’ energy efficiency programs." | `socalgas` (registry), [flyer PDF](https://www.socalgas.com/sites/default/files/2025-03/SCG-OBF-Flyer.pdf) |
| Financing — SDG&E on-bill repayment for affordable multifamily owners | smb_efficiency | owner; master-metered affordable multifamily | unknown | "This convenient option lets you repay the loan through your monthly utility bill, so you can enjoy the immediate benefits of energy efficiency while spreading the cost of upgrades over time." | `sdge` (registry), [SDG&E](https://www.sdge.com/residential/savings-center/rebates/financing-options) |

### Key terms carried as quoted evidence

- **Solar exclusion sunset.** BOE's page: "The statute is now scheduled to sunset on January 1, 2027." BOE's Sept 1, 2026 letter to assessors (LTA 2026/034) on SB 710 (Stats. 2025, ch. 328): the exclusion "will become inoperative, rather than repealed, on January 1, 2027", and systems already excluded stay excluded until the property changes ownership. LTA 2024/031: it applies to systems "in process or completed before January 1, 2027". Status is "open" with 19 days left; after December 31, 2026 the record should move to closed.
- **GoGreen terms.** Up to 30% of the loan may fund non-energy improvements; at least 70% must be eligible energy measures (SDG&E page). 0% heat-pump offer: "0% APR for loan terms up to 10 years", limited to qualifying households in Priority Populations communities. Property must be served by PG&E, SDG&E, SCE, SoCalGas, City of Palo Alto Utilities, or (electric) a publicly owned utility.
- **PACE consumer protections (DFPI, quoted).** Oral "Key Terms" confirmation before signing; the administrator must determine the owner's reasonable ability to pay; amount financed no more than 15% of value up to the first $700,000 and under 10% above it; "PACE contracts are signed financing agreements that are difficult to void"; check the license of both the contractor and the lender. Sacramento County: repaid over 5 to 20 years (up to 25 for qualifying solar). San Diego County participates in five PACE programs.

## Dropped or not added, and why

| Candidate | Why |
|---|---|
| PG&E On-Bill Financing | The page sits under PG&E's programs for businesses; no residential offer found. |
| SoCalGas 0% OBF for single-family homes | The flyer lists only non-residential customers and non-resident owners of multifamily units. Kept as the multifamily record above. |
| SCE on-bill financing | SCE's page describes a residential tariffed on-bill program only as a proposal (search snippet); no live offer. Not saved, not added. |
| HEEHRA / HOMES | Already in the index (seed `heehra-sf`, `tech-heehra-multifamily`; HOMES status in `docs/VERIFIED_FACTS.md`). Pointer only, no duplicate records. |
| Federal §25C / §25D credits | Ended after Dec 31, 2025 (`docs/VERIFIED_FACTS.md`). Not listed as available. |
| AB 2389 (2026, solar exclusion extension) | Not law. The leginfo status page could not be extracted; a Tavily search snippet of it reads "05/14/26 In committee: Held under submission." Treat as `likely`; recheck before relying on it. The record's status uses BOE's own lines only. |

## Proposed sources (`data/sources.finance.json`, not merged into `data/ca-sources.json`)

| id | domain | layer | Statewide scope quote |
|---|---|---|---|
| `ca-boe` | boe.ca.gov | state | "TO COUNTY ASSESSORS:" (LTA 2024/031, sent to every county assessor; §73 is state law) |
| `caeatfa-gogreen` | gogreenfinancing.com | state | "through the State of California’s GoGreen Home Energy Financing Program" |
| `ca-dfpi` | dfpi.ca.gov | regulator | "The Department of Financial Protection and Innovation began licensing PACE program administrators and regulating the PACE industry in 2019." |

Until these are added to the registry, the three records that point at them are not matched to any ZIP (`lib/pipeline.ts` `filterIndex` keeps only this ZIP's registry sources). The SoCalGas and SDG&E records use existing registry ids and will match.

## How a null-amount record renders today (not changed here)

Nothing shows "$0" and nothing errors. A null amount contributes 0 (`programValue` returns 0; `buildReport` never stacks it). But the record lands in the excluded "traps" list with a label meant for rebates:

- status `unknown` (the four financing records): `lib/stack.ts` line 102 on main (line 113 on `integ/after-2pm`) gives "We could not confirm <name> is open. Not counted." under the trap label "Status unknown".
- status `open` (the solar tax exclusion): `lib/stack.ts` lines 208-214 on main (lines 219-225 on `integ/after-2pm`) give "<name> is open, but no dollar amount was verified on its own page. Not counted." under "Amount not verified" (`lib/ui/viewModel.ts` `REASON_LABEL`, line 294 on main / 303 on integ). If one ever reached a program card, `amountText` would print "Amount not verified" (`lib/ui/viewModel.ts` line 173 on main / 174 on integ).

Both read as a missing rebate, not as a financing or tax option. A separate "Financing and tax options" reason or section would fix it; that is a Lane D/E change and was not made here.

## Credits (Tavily, 2026-12-12)

| Call | Credits |
|---|---|
| 6 searches (official domains only) | 6 |
| 3 searches (BOE sunset, BOE FAQ, utility on-bill) | 3 |
| 2 searches (SB 710 status) | 2 |
| 2 searches (county PACE, GoGreen measures) | 2 |
| 1 search (2026 extension bills) | 1 |
| 2 advanced searches (AB 2389 status) | 4 |
| extract, 15 pages | 6 |
| extract, 7 pages | 3 |
| extract, 3 leginfo pages (all failed) | 1 |
| **Total** | **28** |
