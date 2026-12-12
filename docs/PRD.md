# RebateStack PRD — hyper-local rebates and incentives stacker

2026-12-12 · v1.3 (frozen) for Claude Community × Tavily Build Day · Team RebateStack · **Scope: California only (proof of concept)**

> ## Build this (read first: 60 seconds)
> - **Customer (cut to residential at 11:45):** a California **residential property owner** (home, or rental / multifamily building); business / commercial is out of scope today. **Input:** ZIP + goal + three toggles (who you are · property type · Standard / Income-qualified).
> - **Data:** a registry of official CA sources (`data/ca-sources.json`) → mapped and extracted ahead of time into a program index. **No open-web search.**
> - **Query (`hybrid`, the default):** filter the index (≤2 s answer) → re-check the matched 3–8 pages live with Tavily `/extract` + one `/search` restricted to the ZIP's sources (≤20 s) → update the cards.
> - **Output:** total by level, Open / Excluded / Closed cards with quotes, contractor rule + who files, New for you, an ordered checklist. Claude quotes; **code does the math**.
> - **Demo:** Anaheim 92805 vs Irvine 92618, homeowner replacing a **gas furnace + AC** with a heat pump. Facts are in `docs/VERIFIED_FACTS.md`.
> - **Scope / clock / lanes:** `docs/WORKPLAN.md` (Must-have by 2:30). **Data types:** `lib/types.ts`.
> - **When sections disagree, §0, §0b, WORKPLAN.md and lib/types.ts win.** §1 onward is earlier, more detailed reference: §7 describes only the `live` mode and per-source fallback, and §12's clock is replaced by WORKPLAN.

## 0. The customer experience (start with the end in mind)

### Who the customer is (the foundation)
**The customer is the person who owns the property or the business, because they're the one who signs the contract, pays for the upgrade and receives the rebate.** Renters are out of scope: they can't authorize a heat pump or solar install, and most programs pay the owner.

| Customer | Typical upgrade | What's different for them |
|---|---|---|
| **Property owner: their home** (single-family, condo, townhome) | Heat pump HVAC / water heater, EV charger, solar + battery | Residential programs; income-qualified tiers; usually the contractor or owner files |
| **Property owner: rental or multifamily** (landlord, HOA, small apartment owner) | Heat pumps per unit, common-area upgrades, EV charging for tenants | Multifamily programs with per-unit amounts and per-property caps (e.g. GO ZERO $300K per property); tenant-protection conditions are common |
| **Business owner** (owns or leases the space they operate in) | Efficiency upgrade, heat pump HVAC, EV charging, solar + battery | Business / commercial programs (e.g. GO ZERO small business $4,000 per system); a business that leases may need the landlord's sign-off, which the app flags |

The intake asks **who you are** (property owner or business owner) and **what kind of property** (single-family · multifamily / rental · commercial / business space), then the goal, the ZIP and the income-qualified / small-business tier.

Everything in this PRD exists to produce this experience. If a feature doesn't show up on this page, it's not Build Day work.

### The five questions a customer must be able to answer in under 2 minutes
1. **How much can I get?** (a total, split by who pays it)
2. **Why do I qualify, and what am I not getting and why?**
3. **Is it still open today, and is there money left?**
4. **Who has to do the work, and who files?**
5. **What do I do first?**

### The journey: one page, top to bottom

**Step 1 — Ask (5 seconds).** Headline: *"California rebates you can actually get, checked today."* The customer enters a ZIP, picks a goal (heat pump · EV + charger · small-business upgrade · solar + battery), picks who they are (property owner or business owner) and the property type, and ticks Standard or Income-qualified. Two example chips, "Anaheim heat pump" and "Irvine heat pump", let a judge try it in one click.

**Step 2 — The answer (about 1 second, from the index).**
> **Up to $X available now for a heat pump in 92805**
> Federal $0 (checked) · State $0 (checked) · Utility / air district $X · County $0 (checked) · City $0 (checked)
> 9 official sources checked · index built 11:40
>
> **Who serves 92805:** City of Anaheim · Orange County · Anaheim Public Utilities (electric) · SoCalGas (gas) · South Coast AQMD · CPUC · California · Federal

**Step 3 — It proves itself live (5–20 seconds).** A slim trace rail on the left fills in: *Re-checking 4 programs on their official pages… ✓ GO ZERO confirmed · ✓ Anaheim PU confirmed · Searching announcements from your 9 sources…* Each card gets a "re-checked live 12 s ago ✓" badge. If anything changed, the card updates in place and says what changed.

**Step 4 — Your money (program cards).** One card per program in the stack:
- amount and how it's computed ("$200 per ton × 3 tons = $600")
- **why you qualify** (the eligibility line, quoted)
- conditions (e.g. "finalized permit + before/after photos required")
- **who does the work:** "approved contractor required" + **Find an approved contractor** (opens the program's own finder)
- **who files:** contractor / you, with the portal link and the time window
- **funds left:** a meter when the program publishes its remaining budget (e.g. "$4.1M of $20M left in your region, as of Dec 10"), from the program's own budget report and dated. When nothing is published, it says *"Open while funds last; no remaining amount published"*, never an implied "plenty left"
- source chip; hover shows the exact quote, click opens the page

**Step 5 — Traps we caught (the trust builder).**
- *HEEHRA (state, federal funds): fully reserved for single-family since Feb 24, 2026, not counted.*
- *Federal §25C heat pump credit: ended for property placed in service after Dec 31, 2025, not counted.*
- *Program X: can't be combined with Program Y; we kept the bigger one.*

**Step 6 — New for you.** Announcements and changes from this person's sources only, e.g. *"GO ZERO Phase 2: $60.2M approved Oct 2, 2026; heat pumps installed on or after Sep 4, 2026 qualify."*

**Step 7 — Your plan.** A numbered checklist in the order that keeps the money: choose a contractor approved for every program you're stacking → reserve where required → pull the permit → install → photos + invoice → who files what, where, by when. Print / copy button.

**Step 8 — Apply, with AI filling the form (you stay in control).** On each program card, **Start application**:
1. The customer answers a short set of questions once (name, service address, account number from their bill, equipment model, install date, contractor). These stay in **their browser session only**: never stored by us and never sent to Tavily.
2. Claude reads that program's own application form (fields pulled from the official page or PDF) and fills in an **answer sheet**: every form field, the customer's answer, and a copy button. Anything the form needs that we don't have is flagged ("upload: final permit", "your contractor enters this").
3. **Open the official application** opens the program's own portal in a new tab. The customer pastes (or, stretch goal, lets the in-browser helper fill the fields), checks everything, and **presses submit themselves**.

RebateStack never submits, never creates the customer's portal account, and never handles passwords, payment details or a bank account. When the contractor files instead of the customer, the sheet becomes a **hand-off sheet** for the contractor.

**Step 9 — Compare a neighbor.** *"Try 92618 (Irvine)"*: the same goal ten miles away gives a different stack. That's the local-impact moment.

### What the customer never sees
A spinner with no steps, an error screen, a number without a source, a guessed status, a contractor we chose for them, or a request for their name, address, income amount or email.

### Worked demo example (facts checked 2026-12-12 on official pages; amounts subject to change)
| Program | Fact | Source |
|---|---|---|
| South Coast AQMD GO ZERO Phase 2 | Board approved $60.2M on Oct 2, 2026. Single-family $500–$1,000, or $1,000–$2,000 in overburdened communities. Installs on or after Sep 4, 2026. Finalized permit + old/new unit photos required. Single-family portal live | aqmd.gov/go-zero · aqmd.gov/home/go-zero-faqs · AQMD Oct–Dec 2026 newsletter |
| HEEHRA (TECH Clean California) | Single-family fully reserved since Feb 24, 2026; multifamily since Sep 1, 2026 | techcleanca.com/incentives/heehrarebates/ |
| Federal §25C / §25D / §30D / §25E / §30C | Ended (dates in §13) | IRS P.L. 119-21 FAQ |
| Anaheim Public Utilities (92805) | $200 per ton, heat pump HVAC / mini-split, replacement only, apply within 1 year; its page calls the AQMD rebate "separate" from APU's | anaheim.net/2579 · anaheim.net/1481 |
| SCE / TECH Clean California (Irvine 92618) | $1,000 per heat pump HVAC system (up to 2), claimed through the contractor, "while funding lasts"; current funding unknown. (An AI summary said "$0", which was wrong) | sce.com/factsheet/ConsolidatedHeatPumpPrograms |

Full checked list with quotes and URLs: `docs/VERIFIED_FACTS.md`. Demo story: **same county, same air district, different utility → a different stack and different paperwork** (Anaheim: you file APU within a year; Irvine: your contractor claims TECH).

## 0b. System overview and requirements

**Two loops, one source of truth.** The **project loop** (agents A1–A4) works for RebateStack before anyone arrives: it maps official sources, extracts program rules with quotes, and records what changed. The **customer loop** (agents C1–C4) works for one person inside one request: it routes their ZIP to the bodies that govern it, filters the index, re-checks live, stacks, and hands them a plan. They meet only at the **program index + change feed**. The customer loop never searches the open web; the project loop never sees a customer.

RebateStack answers one question for one person: **"What money can I actually get for this upgrade, here, right now, and what do I do to get it?"** Everything below serves that answer.

### 0b.1 Top down: who uses it and what they need

| Actor | What they need | How they reach it (Build Day) | Later |
|---|---|---|---|
| **Customer** (California property owner or business owner) | Their total, what's excluded and why, what's new for them, approved contractors, how to apply | The **website**: ZIP + goal + three toggles (who you are, property type, tier) → report | Shareable report link; "watch this for me" alerts; an API/MCP endpoint so other AI agents can ask on a customer's behalf |
| **Judge / visitor** | Proof it's real: live Tavily + Claude work, a citation that clicks through | The same website, with the trace rail visible | n/a |
| **Our team (operator)** | Sources kept current, index fresh, credits under control | Scripts + ledger + a "last refreshed" line | Scheduled runs, an admin page |

### 0b.2 Bottom up: how we get the data

```mermaid
flowchart LR
  R[Registry<br/>data/ca-sources.json<br/>31 CA sources, 9 layers] --> M[Map<br/>Tavily /map<br/>program, announcement,<br/>contractor pages]
  M --> X[Read<br/>Tavily /extract]
  X --> F[Facts<br/>Claude Sonnet<br/>Program records + quotes]
  F --> Q[Quote check<br/>code]
  Q --> I[(Program index<br/>data/program-index.json)]
  I --> D[Diff vs last build]
  D --> C[(Change feed<br/>data/changes.json)]
  I --> S[Serve a query]
  C --> S
  S --> L[Live re-check<br/>Tavily /extract + restricted /search]
  L --> U[Customer report]
```

**Data layers, in order of trust:** the official source page (truth) → the extracted quote (verified against that page) → the program record (fields backed by quotes) → the index (all programs) → the report (filtered + stacked for one person). Nothing reaches the report without a quote that traces back down this chain.

### 0b.3 Agents: two teams of agents, clearly separated

An **agent** here is a job with a goal, a fixed set of tools (specific Tavily endpoints + Claude), a credit budget and a pass/fail gate. Project agents run in the background and never see a customer. Customer agents run inside one request, for one person, and store nothing about them.

**Project agents (work for RebateStack and keep the data true)**

| Agent | Goal | Tools | Trigger | Output | Gate |
|---|---|---|---|---|---|
| A1 **Source Scout** | Find and maintain official sources and their program / announcement / contractor pages | /map, restricted /search, Claude Haiku | Start of day, before demo, or a new source added | `data/ca-sources.json`, `data/registry-pages/` | Official domain only; `verified` flag set by a person |
| A2 **Index Builder** | Turn every program page into program records | /extract, Claude Sonnet (structured output) | After A1 | `data/program-index.json` | Quote check; build credit cap |
| A3 **Change Watcher** | Find new, reopened, changed and closed programs plus announcements | diff vs last index, restricted news /search | After A2 | `data/changes.json` | Each change carries a quote + date |
| A4 **Auditor** | Compare the index against the hand-checked answer key | code + Claude | After A2, before demo | pass/fail per demo ZIP | Demo ZIPs must pass |

**Customer agents (work for one person, inside one request)**

| Agent | Goal | Tools | Output | Gate |
|---|---|---|---|---|
| C1 **Matcher** | Which sources govern this ZIP, and which indexed programs fit this goal + profile | registry + index (no web calls) | candidate programs | profile filters applied in code |
| C2 **Stacker** | Best legal total; exclusions with reasons; **operational conflicts** (stacked programs need different contractors / filers, or one needs a reservation before the contract is signed) | code only | stack, excluded, by-level totals, conflict warnings | open-only total; conflict rules |
| C3 **Re-checker** | Confirm the matched programs are still open at the same amount, and find what's new for this person | /extract (≤8 pages), restricted /search | `recheck` per program, `new_for_you` | run credit cap; steps down to index mode |
| C4 **Application Guide** | Contractor requirement, finder link, who files, documents, order of steps | from program records | checklist | fields only from quoted evidence |
| C5 **Form Filler** | Fill the program's application for this customer, for them to submit | the indexed form-field list (A2 extracts it) + Claude, with the customer's session answers | answer sheet with copy buttons; contractor hand-off sheet; stretch: in-browser field fill | never submits; session-only data; no credentials or payment |

### 0b.4 Requirements

**Data (D)**
- **D1** Sources are official only: government, regulator, utility, CCA, air district, CPUC-authorized administrator. Each lives in the registry with its layer and coverage.
- **D2** Every ZIP is covered at all levels: federal, state, regulator, program administrator, county, city, utility (+ CCA) and air district. A level with nothing open is shown as checked.
- **D3** Every program field that reaches a customer (amount, status, eligibility, conflicts, contractor, application) has a verbatim quote, verified on its page. Otherwise it is `unknown`.
- **D4** Every program record carries `indexed_at`, and every re-check carries its own time. Staleness is always visible.
- **D5** Changes between index builds are recorded with a date and a quote.
- **D6** Ended and fully reserved programs stay in the index on purpose (e.g. §25C, HEEHRA single-family), so the customer is warned instead of left to assume.

**Customer experience (X)**
- **X1** California ZIP + 4 goal presets + three toggles (who you are, property type, tier); anything outside California is politely declined.
- **X2** The first answer comes from the index in ≤2 s; live re-check results land within ≤20 s.
- **X3** The report shows: total split by level; stackable programs; excluded with reason + clause; closed / waitlisted / unknown; New for you; contractor + who-files per program; ordered checklist; sources checked; times.
- **X4** Every number opens its source page and shows its quote.
- **X5** No account, no personal data stored. Only ZIP, goal, who-you-are, property type and tier are used, and income is a tier, never an amount.
- **X6** The app shows "estimates, confirm with the program" everywhere. It gives no tax or legal advice.
- **X7** Funds remaining are shown only from the program's own published figure, with its as-of date. Otherwise the card says no figure is published.
- **X8** Application help prepares, the customer submits. Answers are session-only; Claude fills an answer sheet from the program's own form fields; the official portal opens in a new tab; the customer reviews and submits. We never submit, create accounts, or handle passwords, payment or bank details.

**Agents and operations (A)**
- **A1** Project agents run only when started by the team (Build Day). Scheduling is later.
- **A2** Every Tavily call goes through the budget wrapper and ledger. Run, daily and build caps step the app down instead of failing.
- **A3** Every agent emits trace events. The customer-facing trace shows C1–C4; the operator log shows A1–A4.
- **A4** Contractors are linked from the program's own finder. We never copy, rank or recommend them.

**Build Day cutline**
- All 31 registry entries are listed (the coverage story). **8–10 are fully verified**: the ones that govern the 3 demo ZIPs, plus HEEHRA and the federal ended-credit rules.
- One script runs the project loop (refresh → index → changes). No scheduler.
- Funds-left meter for any demo program that publishes a figure (e.g. TECH Clean California's budget report).
- Form filling: the **answer sheet** for one demo program (e.g. GO ZERO single-family). The in-browser autofill is a stretch goal only.
- All three run modes behind one switch; the demo default is `hybrid`.
- To check before adding (from an AI summary, not yet verified): additional regional energy networks (Inland, San Diego, rural RENs), BayREN Home+ ending, a TECH Clean California Aliso Canyon offering (Nov 2026), HEEHRA Phase II.

**Non-goals for Build Day:** alerts and emails, accounts, saved reports, an outside API/MCP, states other than California, **submitting** applications for people (we fill, they submit).

### 0b.5 Decisions the team must make in the first 30 minutes
1. Demo ZIPs are decided: 92618 (Irvine, SCE) and 92805 (Anaheim, APU). A third (SMUD or Bay Area) is a stretch goal.
2. Who runs A1–A3 on Build Day: Lane B runs A1 + A3, Lane C runs A2, and Lane D runs A4.
3. One demo Tavily key and one demo Anthropic key, and who holds them.

## 1. One-line pitch

Enter a California ZIP code, an upgrade goal and three toggles (who you are, property type, tier). RebateStack checks all four levels of government (city, county, California state and federal), the Public Utilities Commission and the program administrators it authorizes, plus the person's utility and air district, finds every incentive that applies, reads the fine print, and returns the largest dollar stack you can legally claim right now. It also lists the programs that conflict and the ones that are closed or waitlisted, and every number carries a citation.

## 1a. The moat: where to look, what's new, what's relevant to you

Anyone can call a search API. What RebateStack owns:

1. **Where to look.** A maintained registry of the official California sources where incentive money actually lives (§7a), and the exact program and announcement pages on each one. No wide web search, no tokens spent on SEO pages.
2. **What's new.** Every registry refresh diffs each source's pages against the last snapshot and watches its announcement pages. New programs, reopened waitlists, changed amounts and closures surface as **"New since <date>"**, so the product gets better the longer it runs.
3. **What's relevant to this person.** Results are filtered and ranked by the person's ZIP (which sources govern them), goal, applicant type and tier. They see only money they can actually claim, plus only the announcements that touch it.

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
- We never submit applications. Build Day includes an AI answer sheet for one program (GO ZERO single-family); in-browser autofill is a stretch goal.
- **California only.** A non-California ZIP gets a polite "California only for now" message. The concept proof is that two California ZIPs a few miles apart give different, cited stacks. Other states are a roadmap slide, not a build item.
- No tax or legal advice. Output is an estimate with a disclaimer.

## 4. Users and core scenario

**Primary user:** a California property owner (home, rental or multifamily) or business owner about to make one upgrade.

**Core scenario:** "I'm in 92618, I own my home, I'm income-qualified, I want a heat pump." In under 30 seconds the user gets: "$X open now across 3 programs; Program B excluded because it can't be combined with A; Program C waitlisted since [date]; reserve A before install."

## 4a. California scope: the sources we expect to hit

California is a good single-state proof because one ZIP can sit under several layers at once: an investor-owned or municipal utility, a regional air district, a city and the state. The pipeline does **not** discover sources live; it reads the registry (§7a). The list below is a seed so Lane B can test discovery and Lane D can build the answer key. **Every program on it must be confirmed on its own page on Build Day before it appears anywhere.** Programs open and close mid-year.

| Layer | Examples to check (not claims) |
|---|---|
| Regulator | **California Public Utilities Commission (CPUC)** approves and funds utility programs (energy efficiency, SGIP, EV, low-income). New programs and budget changes show up in its decisions and news first, so it's a key what's-new source |
| Program administrators (CPUC-authorized) | Regional energy networks (SoCalREN, BayREN, 3C-REN) and statewide programs (Energy Upgrade California hub, Golden State Rebates). They often run the actual rebate, not the utility |
| Investor-owned utilities | PG&E, SCE, SDG&E (electric); SoCalGas (gas) |
| Municipal utilities (best for the "different ZIP, different stack" moment) | LADWP, SMUD, Anaheim Public Utilities, Riverside Public Utilities, Glendale / Burbank / Pasadena water & power |
| Community choice aggregators | e.g. Clean Power Alliance, MCE, Peninsula Clean Energy, Orange County Power Authority |
| Air districts | South Coast AQMD, Bay Area AQMD, San Joaquin Valley APCD, Sacramento Metro AQMD |
| State programs | California Energy Commission home-electrification rebates (HEEHRA / HOMES), TECH Clean California, Clean Cars 4 All, Self-Generation Incentive Program (SGIP) |
| City | City sustainability / climate / small-business pages, e.g. Los Angeles, Irvine, Anaheim, Sacramento, SF Environment |
| County | County sustainability and economic-development pages, e.g. LA County, Orange County, Sacramento County |
| Federal | **Still live:** federal money delivered through the state (HEEHRA / HOMES via the CEC) and business programs (e.g. USDA REAP for rural small businesses; §179D-type deductions, which need a check). **Ended:** §25C, §25D, §30D, §25E, §30C (see §13), shown so users stop counting on them |

**Demo ZIP picks:** pick two Orange County or LA-area ZIPs, one served by SCE and one by a municipal utility (e.g. Anaheim or LADWP), plus one Bay Area or Sacramento (SMUD) ZIP. Lane D confirms all three in hour 1.

## 5. Inputs

| Input | Control | Values |
|---|---|---|
| ZIP code | text, 5 digits | California ZIPs only (90001–96162), validated before any API call |
| Goal | 4 presets | Heat pump HVAC / water heater · EV + home charger · Small-business efficiency upgrade · Solar + home battery |
| Who you are | toggle | Property owner · Business owner |
| Property type | toggle | Single-family home · Multifamily / rental · Commercial / business space |
| Tier | toggle | Standard · Income-qualified (or small business under 25 staff) |

Presets instead of free text keep every search query sharp, and an odd input can't derail the demo.

## 6. Output (right panel)

1. **Hero number:** total estimated stack (open programs only), **split by level: Federal · State · County · City · Utility / air district**. A level with nothing open shows "$0 (checked)", so the person knows it was looked at, not skipped. Plus the count of agencies and pages checked.
2. **Stackable and open:** one card per program with the amount, the agency level, the key condition (e.g. "reserve before installation") and a source chip with favicon. Each card also shows **who does the work and who files**:
   - **Contractor:** "approved contractor required" (plus "program-trained" when the program says so), "any licensed contractor" or "self-install OK", with a **Find an approved contractor** button that opens the program's **own** contractor finder. We link to the official list. We never copy it into our own directory or rank contractors: the program decides who qualifies, and its list stays current.
   - **Application:** who submits it (contractor / you / either), the portal link, the documents needed (final permit, before/after photos, invoice, income proof) and the time window ("within 1 year of purchase", "reserve before install").
3. **Excluded (conflict or ineligible):** programs that exist but lose to a better pick or fail a toggle, each with the verbatim clause that excludes it.
4. **Closed, waitlisted or status unknown:** never counted in the total. "Unknown" is shown honestly rather than guessed.
5. **Claim checklist:** the order of steps that keeps the money, built from each program's application facts. For example: pick a contractor approved by *every* program you're stacking → reserve / pre-approve where required → install with permit → collect photos + invoice → contractor or you submit, per program. When stacked programs need different contractors or different filers, the checklist says so; that's a common way people lose money.
6. **New for you:** announcements and program changes from this person's sources since the last refresh (new program, reopened, amount changed, closing soon), filtered to their goal and profile, each with its date and link.
7. **Footer:** "Estimates from official pages read at [timestamp]. Sources last refreshed [timestamp]. Confirm with each program before buying."

## 7. Pipeline

> **This is the `live` run mode and the per-source fallback only.** The default `hybrid` path is §7b: filter the index, then re-check 3–8 pages.

The app is stateless. One API route streams typed events to the browser over SSE.

| # | Step | Engine | Key settings | Output |
|---|---|---|---|---|
| 1 | Pick sources for this ZIP | Registry lookup (code, 0 credits) + at most 1 Tavily /search restricted by `include_domains` to registry domains | ZIP → county (static table) → registry entries covering it; restricted search only to break a utility tie | The 3–6 registry sources that govern this ZIP |
| 2 | Their program pages | Pre-mapped index (`data/registry-pages/`), refreshed by `scripts/refresh-registry.ts` using Tavily /map | refresh uses `select_paths` + instructions, max_depth 2, limit 20, **allow_external: false**, timeout 30; live run reads the index, with a live `/map` only if a source's index is missing | Candidate program URLs, already known |
| 3 | Pick the best URLs | Claude Haiku 5.5 (claude-haiku-5-5) | rank by signal; prefer eligibility/status pages over press releases | 10–14 URLs |
| 4 | Read them | Tavily /extract, one batch (max 20 URLs) | extract_depth advanced; format markdown; query on amounts, exclusions, deadlines, status; chunks_per_source 3–5 (only works with query); include_favicon; timeout ≤30 | `results[].raw_content` + `failed_results[]` (check both even on HTTP 200) |
| 5 | Extract program facts | Claude Sonnet 5.5 (claude-sonnet-5-5), structured output | one record per program, each field with a verbatim quote + URL | Program records (§8) |
| 6 | Fill gaps | Tavily /search, at most 1–2 targeted calls | only for a top program missing a current funding status | Updated status or "unknown" |
| 7 | Stack | Deterministic code, not the model | rules in §9 | Final report JSON |

Tavily parameters above were checked against docs.tavily.com and its OpenAPI spec on 2026-12-12; see `docs/TAVILY_NOTES.md`. Claude SDK details (structured output via `output_config.format`) are in `docs/CLAUDE_API_NOTES.md`.

**The design choice that matters:** the model reads and quotes, and the code does the arithmetic and the stacking. A judge who clicks a number must find it on the page, and an LLM adding up dollars is the easiest place for the demo to go wrong.

## 7a. Known-source registry: no wide web search

Because the scope is California, we **already know where incentive money lives**: a short list of official utility, air-district, city and state sites. So RebateStack doesn't search the open web for sources. It keeps a **maintained registry** and spends Tavily credits and Claude tokens only on reading those sources' fine print.

- **`data/ca-sources.json`**: one entry per source with its layer, official domain, what it covers (statewide, counties, or a utility service area), seed program URLs, and `select_paths` patterns for its program pages.
- **Mapped ahead of time.** `scripts/refresh-registry.ts` runs Tavily `/map` on every registry domain and saves the program-page index to `data/registry-pages/<id>.json` with a timestamp. Run it at the start of Build Day and again before the demo. This is what "we maintain the sources" means in the pitch.
- **Live run:** ZIP → county → registry entries that cover it → their pre-mapped program pages → rank → `/extract` live. Program status comes from a page read in that run, never from the index.
- **The only search left is narrow:** `/search` with `include_domains` = the registry domains. It's used to (a) confirm which utility serves the ZIP when a county has more than one, and (b) fill a missing funding status. It never runs open-web discovery.
- **What's-new watch:** the refresh also maps each source's `announcement_paths` and keeps the previous index. **New URLs** and announcement pages dated since the last refresh are queued, and their extracted text is checked for program changes. The live run can also call `/search` with `include_domains` = this ZIP's sources, `topic: "news"` and `time_range: "month"` for the latest announcements. Every change becomes a `ChangeItem` (new program, reopened, waitlisted, closed, amount changed) shown in "New for you".
- **Coverage gap:** a program on a site outside the registry is missed. A **"not in registry"** note in the UI names what we checked, and adding a source is one JSON entry plus a refresh.

**Why it's better for judges:** faster (no discovery hop), cheaper (a run drops to ~10 credits, mostly `/extract`), more reliable (only official domains, so no SEO spam or third-party blogs), and an easy story to tell: "we don't search the web, we watch the 15–20 places California's money actually lives."

## 7b. Two pathways, one engine: pre-indexed answers + live re-check

**Path 1: Index ahead (the main path).** A build job runs before anyone visits:
1. `scripts/refresh-registry.ts`: map every registry source's program and announcement pages.
2. `scripts/build-index.ts`: `/extract` every program page (batches of 20), Sonnet pulls `Program[]` with quotes, `quoteCheck`, then saves to **`data/program-index.json`** (every California program, all four government levels, with source, quotes, status, `status_as_of`, `indexed_at`).
3. Compare with the previous index: new, changed, reopened and closed programs become `ChangeItem[]` → `data/changes.json` (the "what's new" feed).

Rough cost: ~26 sources × ~10 program pages ≈ 260 extracts ≈ 100–120 Tavily credits per full build, plus the Claude extraction calls. Run it at the start of Build Day and again before the demo.

**Path 2: Visitor query (instant).** ZIP + goal + toggles → registry tells us which sources govern the ZIP → **filter the index** to matching programs (no web calls, ~1 s) → stack them → show the report.

**Live re-check (keeps it honest and shows Tavily working).** In the same request, re-`/extract` just the 3–8 matched program pages (one batch), re-verify each amount quote and status, and update the cards in place: "re-checked live 12 s ago ✓" or "changed since index: amount now $X". A program that fails the re-check drops out of the total with its reason. Optional: one restricted news `/search` for this ZIP's sources since `indexed_at`.

**Fallback:** if the index has nothing for a ZIP's source, fall back to the live pipeline (§7 steps 3–6) for that source only.

**What the judge sees:** an instant answer, then the trace rail showing the live re-check landing: "Index: 214 programs from 26 sources, built 11:40 · Re-checking 6 programs live… 6/6 confirmed".

## 8. Program record schema

```json
{
  "program_id": "string",
  "name": "string",
  "agency": "string",
  "level": "city | county | utility | air_district | state | federal",
  "goal": "heat_pump | ev | smb_efficiency | solar_battery",
  "amount": { "type": "fixed | per_unit | percent_cost | up_to", "value": 0, "unit": "string", "cap": 0 },
  "eligibility": { "applicant": ["property_owner", "business_owner"], "property_type": ["single_family", "multifamily", "commercial"], "income_qualified_only": false },
  "status": "open | waitlisted | closed | unknown",
  "status_as_of": "YYYY-MM-DD or null",
  "deadline": "YYYY-MM-DD or null",
  "requires_preapproval": false,
  "cannot_combine_with": ["program_id or description"],
  "evidence": [ { "field": "amount", "quote": "verbatim text", "url": "https://..." } ]
}
```

Contractor and application fields come from each source's `contractor_paths` pages (approved-contractor finder, enrollment/training, how-to-apply). Each field carries its own evidence quote. If a page doesn't say, the field is `unknown`, never guessed.

**Quote check (cheap, high trust):** after step 5, code confirms that each evidence quote appears in the extracted text of its URL. A field whose quote is not found drops to "unknown" and never enters the total.

## 9. Stacking rules (code)

1. Keep only programs that match the goal and both toggles.
1a. Every report covers all four government levels (federal, state, county, city) plus utility and air district. Federal money administered by the state is tagged `level: federal` with `administered_by` = the state agency, and is counted once.
2. The total counts only status = open. Waitlisted, closed and unknown programs are listed but never summed.
3. Conflicts: build pairs from `cannot_combine_with`, then choose the combination with the highest total. Brute force is fine below ~10 programs.
4. Percent-of-cost and caps: use one assumed project cost per goal preset and show it on screen, so the math is visible.
5. Each excluded program carries the reason and the clause that caused it.

## 10. UX layout

- **Top bar:** ZIP · goal · three toggles (who you are, property type, tier) · Run.
- **Left (trace rail):** live cards ("Finding agencies → Mapping 18 pages → Reading 12 pages (1 failed) → Checking stacking rules"), each with an endpoint badge, a count and a time.
- **Right (verdict):** the §6 output.
- **Footer:** Live / Cached switch (§11).

## 11. Reliability and demo insurance

- Handle /extract `failed_results`: a blocked page shows as a grey "couldn't read" chip, never an error screen.
- Every Tavily call has a timeout, so the run completes with whatever it has.
- Cached mode replays 2–3 recorded live runs for the demo ZIPs (same event stream, same timing), in case the venue Wi-Fi or a city site fails.
- Target: under 30 seconds end to end on a live run.
- Tavily cost per live run: about 10 credits (advanced extract of ~14 URLs ≈ 6, plus up to 2 restricted searches ≈ 4). A full registry refresh is about 2 credits per 10 pages mapped per source. Cost isn't the constraint; latency is, and the registry removes the slowest hop.

## 11a. Credit budget and run modes: never run out mid-demo

Tavily supports both pathways, so the app runs in **one of three modes**, chosen by config and stepped down automatically when credits run low:

| Mode | What runs | Tavily credits per visitor query | When |
|---|---|---|---|
| `hybrid` (default) | index filter → instant report → live re-check of matched pages | ~2–4 (one `/extract` batch of 3–8 pages) | normal |
| `index` | index filter only; cards show "as of index HH:MM", no live calls | 0 | budget low, Wi-Fi bad, or many judges hitting it at once |
| `live` | full live pipeline for the ZIP (§7) | ~10 | source missing from the index, or to demo the raw pipeline |

Plus the background jobs: registry refresh (~2 credits / 10 pages mapped) and index build (~100–120 per full build).

**Budget guard (`lib/budget.ts`, Lane A):**
- Every Tavily call goes through one wrapper that sends `include_usage: true`, reads the credits actually charged, and adds them to a ledger (`data/credit-ledger.jsonl`: time, endpoint, credits, run id).
- Env caps: `TAVILY_RUN_CAP` (per query, default 6), `TAVILY_DAILY_CAP` (default 1,500 per key), `TAVILY_BUILD_CAP` (per index build, default 200).
- **Stepping down, never failing:** a query that would pass its cap skips the re-check and shows "served from index". Once the daily cap is reached, the app switches to `index` mode and the footer says so. A build that hits its cap stops, saves what it has, and lists the sources it skipped.
- **Reuse before re-reading:** a page re-checked in the last `RECHECK_TTL` (default 30 min) is not fetched again. Its last result is reused and labelled with its time. Many judges hitting the same ZIP cost one re-check, not one each.
- The trace rail and footer show credits: "this run: 3 credits · today: 412 / 1,500 · mode: hybrid".

**Keys:** each teammate develops on their own Tavily key, so one person's experiments can't drain the demo. The **demo key is used only on the demo laptop and the index build**, and its ledger is checked at 3:00 and 4:00.

**Claude tokens get the same treatment:** extraction runs at index-build time, not per visitor. A visitor query sends Claude only the re-checked pages (or nothing in `index` mode). The large system prompt is cached.

## 12. Build plan (superseded: see WORKPLAN.md for the clock and cutline; only the demo script below still applies)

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

1. ~~Federal credit end dates~~ **Confirmed 2026-12-12** against the IRS FAQ on P.L. 119-21 (https://www.irs.gov/newsroom/faqs-for-modification-of-sections-25c-25d-25e-30c-30d-45l-45w-and-179d-under-public-law-119-21-139-stat-72-july-4-2025-commonly-known-as-the-one-big-beautiful-bill-obbb). The four credits use three different tests, so word each one exactly in the pitch:
   - §25C ends for property *placed in service* after 31 Dec 2025.
   - §25D ends for *expenditures made* after 31 Dec 2025. An expenditure counts as made when installation is completed.
   - §30D (new EVs) and §25E (used EVs) end for vehicles *acquired* after 30 Sep 2025. "Acquired" means a written binding contract was signed and a payment made, not the delivery date.
   - §30C (home charger) ends for property *placed in service* after 30 Jun 2026.

   Our quotes came through a page-summarizing fetch tool, so re-read the IRS page before quoting it word for word. Not legal or tax advice.
2. **Checked 2026-12-12 on official pages:** HEEHRA single-family fully reserved since Feb 24, 2026, and multifamily since Sep 1, 2026 (techcleanca.com). GO ZERO Phase 2: $60.2M approved Oct 2, 2026, with installs on or after Sep 4, 2026 eligible (aqmd.gov). **Not supported:** "income verifications after Feb 24 aren't processed", so don't use it. The CEC's HEEHRA page is stale and still reads "available"; TECH is the authority. HEEHRA Phase II ($152M) is "not yet available", so watch for it. Anaheim PU $200/ton is **verified**. "SCE customers get $0" is **refuted**: SCE lists a $1,000 TECH heat pump incentive. See `docs/VERIFIED_FACTS.md`.
3. ~~Tavily parameter names and limits~~ **Confirmed 2026-12-12**, see `docs/TAVILY_NOTES.md`. Snapshot was not found in Tavily's docs, so don't plan on it.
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
| Latency over 30 s | Weak live demo | Index-first answer, cap URLs at 14, cached mode |
| Tavily credits run out | Live calls fail during the demo | Per-run / daily / build caps; automatic step-down to `index` mode; re-check reuse window; separate demo key |
| Kickoff prompt doesn't fit incentives | Low local-impact score | Fallback: permit / zoning feasibility auditor on the same pipeline |
| Program lives on a site not in the registry | Missed money | "Not in registry" note lists sources checked; adding a source = one JSON entry + refresh |
| Overclaiming | Trust loss with judges | Disclaimer, open-only totals, "unknown" bucket |

## 16. Open questions

1. Demo ZIPs are decided: 92618 and 92805 (see the box at the top).
2. Stack: a single Next.js app (recommended) or Vite + FastAPI?
3. Team size, and who owns the backend and who owns the UI.
4. The assumed project cost per preset for percent-based rebates.
