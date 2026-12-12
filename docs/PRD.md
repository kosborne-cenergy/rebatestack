# RebateStack PRD — hyper-local rebates and incentives stacker

2026-12-12 · Draft v0.1 for Claude Community × Tavily Build Day · Team RebateStack

## 1. One-line pitch

Enter a ZIP code, an upgrade goal and two profile toggles. RebateStack finds every city, county, utility, air-district and state incentive that applies, reads the fine print, and returns the largest dollar stack you can legally claim right now. It also lists the programs that conflict and the ones that are closed or waitlisted, and every number carries a citation.

## 2. Problem

Incentive money is split across four or five agencies per address, each with its own site, PDF and eligibility table. Rules change mid-year: pools run dry, waitlists open, and federal credits that people still quote have lapsed. A homeowner or small-business owner either spends hours reconciling this or buys equipment expecting money that no longer exists.

A plain LLM can't fix this, because its knowledge stops at its training cutoff and it will confidently describe programs that have ended. The fix needs live retrieval (Tavily) plus reasoning over many conflicting pages (Claude).

## 3. Goals and non-goals

**Goals (what a judge must see in 2 minutes)**

1. A hard dollar total for a real local ZIP, built only from programs shown as open.
2. At least one caught trap: a program excluded because it conflicts with a bigger one, or because its funds are closed.
3. Every number links to the official page it came from, with the quoted sentence.
4. A visible live trace of Tavily and Claude doing the work, step by step.

**Non-goals (cut for the 5-hour build)**

- No login, accounts, saved searches or database.
- No application filing or form pre-fill.
- No nationwide coverage guarantee. It works on any ZIP, but quality is tuned on the demo region.
- No tax or legal advice. Output is an estimate with a disclaimer.

## 4. Users and core scenario

**Primary user:** a homeowner, renter or small-business owner about to make one upgrade.

**Core scenario:** "I'm in 92618, I own my home, I'm income-qualified, I want a heat pump." In under 30 seconds the user gets: "$X open now across 3 programs; Program B excluded because it can't be combined with A; Program C waitlisted since [date]; reserve A before install."

## 5. Inputs

| Input | Control | Values |
|---|---|---|
| ZIP code | text, 5 digits | any U.S. ZIP |
| Goal | 4 presets | Heat pump HVAC / water heater · EV + home charger · Small-business efficiency upgrade · Solar + home battery |
| Applicant type | toggle | Homeowner · Renter · Small business |
| Tier | toggle | Standard · Income-qualified (or small business under 25 staff) |

Presets instead of free text keep every search query sharp, and an odd input can't derail the demo.

## 6. Output (right panel)

1. **Hero number:** total estimated stack (open programs only), plus the count of agencies and pages checked.
2. **Stackable and open:** one card per program with the amount, the agency level (city / county / utility / air district / state), the key condition (e.g. "reserve before installation") and a source chip with favicon.
3. **Excluded (conflict or ineligible):** programs that exist but lose to a better pick or fail a toggle, each with the verbatim clause that excludes it.
4. **Closed, waitlisted or status unknown:** never counted in the total. "Unknown" is shown honestly rather than guessed.
5. **Claim checklist:** the order of steps that keeps the money (contractor certification → pre-install reservation → install → receipt upload).
6. **Footer:** "Estimates from official pages read at [timestamp]. Confirm with each program before buying."

## 7. Pipeline

The app is stateless. One API route streams typed events to the browser over SSE.

| # | Step | Engine | Key settings | Output |
|---|---|---|---|---|
| 1 | Find local agencies | Tavily /search, 2–3 parallel queries | search_depth advanced, max_results ~8 | City, county, electric + gas utility, air district, state portal; root domains + direct program URLs |
| 2 | Find the fine-print pages | Tavily /map on top 2–3 domains | instructions = "rebate amounts, eligibility, income limits, stacking rules, funding status"; max_depth 2; limit 20; no external | URL list incl. buried FAQ and eligibility pages |
| 3 | Pick the best URLs | Claude Haiku 5.5 (claude-haiku-5-5) | rank by signal; prefer eligibility/status pages over press releases | 10–14 URLs |
| 4 | Read them | Tavily /extract, one batch | extract_depth advanced; format markdown; query focused on amounts, exclusions, deadlines, status; include favicon | Markdown per page + failed_results |
| 5 | Extract program facts | Claude Sonnet 5.5 (claude-sonnet-5-5), structured output | one record per program, each field with a verbatim quote + URL | Program records (§8) |
| 6 | Fill gaps | Tavily /search, at most 1–2 targeted calls | only for a top program missing a current funding status | Updated status or "unknown" |
| 7 | Stack | Deterministic code, not the model | rules in §9 | Final report JSON |

Confirm the Tavily parameter names above (especially /map `instructions` and /extract `query`) against the live Tavily docs in the first 30 minutes (see §13).

**The design choice that matters:** the model reads and quotes, and the code does the arithmetic and the stacking. A judge who clicks a number must find it on the page, and an LLM adding up dollars is the easiest place for the demo to go wrong.

## 8. Program record schema

```json
{
  "program_id": "string",
  "name": "string",
  "agency": "string",
  "level": "city | county | utility | air_district | state | federal",
  "goal": "heat_pump | ev | smb_efficiency | solar_battery",
  "amount": { "type": "fixed | per_unit | percent_cost | up_to", "value": 0, "unit": "string", "cap": 0 },
  "eligibility": { "applicant": ["homeowner", "renter", "small_business"], "income_qualified_only": false },
  "status": "open | waitlisted | closed | unknown",
  "status_as_of": "YYYY-MM-DD or null",
  "deadline": "YYYY-MM-DD or null",
  "requires_preapproval": false,
  "cannot_combine_with": ["program_id or description"],
  "evidence": [ { "field": "amount", "quote": "verbatim text", "url": "https://..." } ]
}
```

**Quote check (cheap, high trust):** after step 5, code confirms that each evidence quote appears in the extracted text of its URL. A field whose quote is not found drops to "unknown" and never enters the total.

## 9. Stacking rules (code)

1. Keep only programs that match the goal and both toggles.
2. The total counts only status = open. Waitlisted, closed and unknown programs are listed but never summed.
3. Conflicts: build pairs from `cannot_combine_with`, then choose the combination with the highest total. Brute force is fine below ~10 programs.
4. Percent-of-cost and caps: use one assumed project cost per goal preset and show it on screen, so the math is visible.
5. Each excluded program carries the reason and the clause that caused it.

## 10. UX layout

- **Top bar:** ZIP · goal · two toggles · Run.
- **Left (trace rail):** live cards ("Finding agencies → Mapping 18 pages → Reading 12 pages (1 failed) → Checking stacking rules"), each with an endpoint badge, a count and a time.
- **Right (verdict):** the §6 output.
- **Footer:** Live / Cached switch (§11).

## 11. Reliability and demo insurance

- Handle /extract `failed_results`: a blocked page shows as a grey "couldn't read" chip, never an error screen.
- Every Tavily call has a timeout, so the run completes with whatever it has.
- Cached mode replays 2–3 recorded live runs for the demo ZIPs (same event stream, same timing), in case the venue Wi-Fi or a city site fails.
- Target: under 30 seconds end to end on a live run.
- Rough Tavily cost: about 15–30 credits per run (advanced search ×3, map ×2–3, advanced extract of ~12 URLs, 1–2 gap searches), well inside the 8,000 credits. Confirm against Tavily's credit table.

## 12. Build plan (5 hours)

| Time | Work | Done when |
|---|---|---|
| 0:00–0:30 | Adapt presets to the kickoff prompt; pick host-city demo ZIPs; script-test /search, /map, /extract on real local pages | Clean markdown tables come back for the demo ZIP |
| 0:30–1:45 | API route: steps 1–7, SSE events, schema, quote check, stacking code | JSON report with real citations for 1 ZIP |
| 1:45–3:00 | UI: input bar, trace rail, verdict cards, citation chips, checklist | Full flow in browser |
| 3:00–4:00 | Test 3 ZIPs (two with different utilities); record cache; tune latency | 3 clean runs cached |
| 4:00–4:45 | Feature freeze; polish; record 2-minute demo | Video recorded |
| 4:45–5:00 | Buffer and submit | Submitted |

**Demo script (2:00):**
- 0:00–0:15: the local pain.
- 0:15–0:30: type a ZIP the judges will recognise and hit Run.
- 0:30–1:45: narrate the trace, show the total, open the excluded card and click one citation through to the official page.
- 1:45–2:00: why this needs live web data plus Claude, and that it works for any ZIP.

## 13. Facts to confirm before they go on screen

The source plan (a Gemini conversation) states several facts that were never checked against a primary source. Treat each one as unverified until confirmed:

1. Federal credit end dates: 25C / 25D after 2025, new/used EV credits after 30 Sep 2025, 30C after 30 Jun 2026. Confirm on irs.gov.
2. California HEEHRA single-family funding "fully reserved" as of 24 Feb 2026, plus the SCAQMD and Anaheim Public Utilities figures. Confirm each on the program's own page or drop it. The app finds current status live anyway.
3. Tavily parameter names and limits: /map `instructions`, /extract `query` and `chunks_per_source`, the 20-URL batch cap and credit costs. Confirm in docs.tavily.com.
4. Event rules: judging criteria, demo length, submission format and whether Snapshot is available. Confirm at kickoff.

The app's own output avoids this problem by design: every number is quoted from a page read that day.

## 14. Acceptance criteria

1. Each of the 3 demo ZIPs returns a report in under 30 seconds live, or instantly in cached mode.
2. Every dollar figure in the total has a quote that exists on the linked page.
3. At least one demo ZIP shows an excluded or closed program with its reason.
4. Two demo ZIPs with different utilities give visibly different stacks.
5. One unreachable page does not break the run.
6. No screen in the demo shows an error, a spinner without steps, or mock data.

## 15. Risks

| Risk | Impact | Mitigation |
|---|---|---|
| Program pages are PDFs or JS-heavy | Missing amounts | Advanced extract; fall back to "unknown"; pick demo ZIPs tested in hour 1 |
| Model misreads a table | Wrong dollar figure | Quote check + code-side math |
| Latency over 30 s | Weak live demo | Parallel searches, cap URLs at 14, cached mode |
| Kickoff prompt doesn't fit incentives | Low local-impact score | Fallback: permit / zoning feasibility auditor on the same pipeline |
| Overclaiming | Trust loss with judges | Disclaimer, open-only totals, "unknown" bucket |

## 16. Open questions

1. Host city and demo ZIPs (needed in the first 30 minutes).
2. Stack: a single Next.js app (recommended) or Vite + FastAPI?
3. Team size, and who owns the backend and who owns the UI.
4. The assumed project cost per preset for percent-based rebates.
