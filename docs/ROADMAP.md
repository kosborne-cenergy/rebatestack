# RebateStack: production roadmap (for judge Q&A)

**The 30-second answer to "how do you keep up with every city, utility and CCA in California?"**
> We don't search the web per user. We map who pays (the administrators), watch the official directories that list them, re-read the volatile budget pages daily, and verify live at query time. Any local program the map missed is caught by a one-call gap-fill search and added to the map, so the map grows with use.

## 1. Coverage: eight layers, each with an official directory that reveals new sources
| Layer | Where new sources appear |
|---|---|
| Federal | IRS energy-credit FAQs; DOE pass-through programs |
| State + regulator | CEC programs and solicitations; CPUC decisions and energy-efficiency implementer list; CARB |
| Statewide implementers | TECH Clean California; SGIP; statewide midstream rebate programs |
| Regional energy networks | CPUC's implementer list (SoCalREN, BayREN, 3C-REN and the others) |
| Utilities (IOUs + ~40 municipal) | Utility rebate pages; the CEC utility territory list |
| Community choice aggregators | The CalCCA program catalogue |
| Air districts (35) | Each district's incentives page; CARB's district list |
| Cities, counties, water agencies | City / county sustainability pages; water-agency rebate portals |

Today's registry (`data/ca-sources.json`) has 31 entries across these layers. 8–10 are verified for the demo ZIPs.

## 2. Four production pipelines
1. **Address-exact jurisdiction (replaces ZIP guessing).** Geocode the street address and run a point-in-polygon lookup against official boundaries: utility territories, CCA service areas, air districts, incorporated places / counties, and disadvantaged-community tracts (some programs pay more inside them). Result: each address gets its exact agency stack before a single search credit is spent. *Today: a ZIP table plus a "confirm your address" flag.*
2. **Discovery + coming-soon radar (weekly / monthly).** `/map` + `/extract` over the official directories; new utilities, CCAs and program URLs are queued into the registry. A weekly restricted `/search` over CEC solicitations, CPUC decisions and air-district board agendas surfaces programs months before launch → "Coming soon".
3. **Ingestion by volatility.** *Daily* for capped pools and budget trackers: hash the page first, and run Claude extraction only when the text changed. *Weekly* for utility, CCA, REN and air-district program pages. *Monthly / quarterly* for tax and statutory rules.
4. **Query-time verification + gap-fill.** Read the index (0 credits) → live `/extract` re-check of volatile matched programs not checked in the last 30–60 minutes → one restricted `/search` gap-fill for the user's city / county when the registry has nothing local, shown with a "Newly discovered" badge and queued into the registry.

## 3. Also next
- More categories (appliances, roofing, plumbing, seismic retrofit), per the mentor session (`docs/MENTOR_NOTES.md`).
- "My Plan" tracker with accounts and reminders (today: browser-only stretch).
- Other states, using the same eight-layer pattern.

## Unverified claims: do not say on stage
An AI planning note also cited specific programs and figures that **nobody on the team has checked against official pages**: a CEC HOMES "pay-for-performance" solicitation (RFP-26-501, ~$291M, up to $8,000), HEEHRA Phase II timing, MyFirstEV amounts, a municipal battery rebate figure, and §48E dates. An agent is checking the HOMES, HEEHRA and GO ZERO items now (results go into `docs/VERIFIED_FACTS.md`). Until then, describe the *pipeline* that would catch these programs, not the numbers.
