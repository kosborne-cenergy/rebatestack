# RebateStack — team work plan (5 people, 5 hours)

Read the [PRD](PRD.md) first. **Scope: California ZIPs only (proof of concept).** This file says who builds what, which files they own, and when we integrate. GitHub issues #1–#5 are the five lanes: claim one by commenting on it.

## How we stay unblocked

1. **Contracts first.** Every lane codes against [`lib/types.ts`](../lib/types.ts). Nobody waits for anybody: each lane builds against **fixtures** (saved real outputs) until the real upstream lands.
2. **One lane, one folder.** Each lane owns its files below. Touch another lane's file only by asking its owner. Merge conflicts are what kill hackathon teams.
3. **Small PRs to `main`, merged by Lane A.** Branch name `lane-x/short-desc`. PR when it runs, not when it's perfect. Target a PR every 45–60 minutes.
4. **Fixtures are real.** Lane B records real Tavily responses for the demo ZIPs into `fixtures/`. Those same files become the cached demo mode, so the backup costs nothing extra.
5. **Keys stay local.** Each person keeps their own `TAVILY_API_KEY` and `ANTHROPIC_API_KEY` in `.env.local` (gitignored). The demo laptop uses one key pair.

## Stack (decided)

Next.js App Router + TypeScript, one repo, deploy to Vercel (or localhost for the demo). The server-only API route streams SSE events. No database.

## PRD is frozen at v1.3. Build to this cutline.

**Must-have — works end to end by 2:30**
- Irvine (92618) and Anaheim (92805), heat pump, property owner: runs live in `hybrid` mode.
- Trace rail streams both live Tavily calls: the restricted announcement `/search` and the `/extract` re-check.
- Cited cards: Open · Excluded / conflict · Closed (HEEHRA, federal §25C), each with contractor rule + finder link + who files.
- Live / cached switch works with Wi-Fi off.

**Stretch — only after the must-have list is green**
- Third demo ZIP (SMUD or Bay Area).
- AI answer sheet for one program (GO ZERO single-family).
- Funds-left meter.
- Verifying sources beyond the core 8–10.

**Stretch: "My Plan" rebate tracker (Lane E, 12:55–1:20 only, after the must-have list is green)**
- "Track this rebate" on an open card adds it to a My Plan drawer. Status: Planned → Contractor booked → Pre-approved → Submitted → Paid.
- Per program: contractor name / phone (next to the official finder link), next appointment or deadline date, and a document checklist from the report's claim checklist.
- A running total by stage: targeted / in progress / approved or paid.
- **Browser `localStorage` only:** no accounts, no database, nothing sent to our server. One file: `components/RebateTracker.tsx`. No changes to `lib/types.ts`.
- Not clean by 1:20 → hide it and mention it as roadmap. It gets 10 seconds of the demo at most.

**Hard rules**
- Only Lane A edits `lib/types.ts`. Need a field? Ask in the Lane A issue.
- Lane E builds against `fixtures/sample-report.json` until the 1:45 integration.
- Push small and often: every working step gets a PR, so `main` never drifts more than an hour from what's on your laptop.
- The last 45 minutes belong to the demo recording. No feature work.

## Clock (Pacific time, today)
| Time | Gate |
|---|---|
| 11:25 | Keys work on Lane A's machine; every lane building in its own files |
| 11:50 | 2-minute check-in: anyone blocked more than 5 minutes tells Kevin |
| **12:15** | **Merge gate:** PRs merged one at a time, B → C → D → E → F, typecheck after each |
| 12:50 | Acceptance tests below, as a team |
| **1:25** | **Code freeze.** No logic commits after this. Lily speaks `docs/DEMO.md`, Kevin drives the browser |
| 1:55 | Video recorded and submitted |

## Acceptance tests (all six must pass by 1:25)
1. **Anaheim 92805**, property owner, single-family, heat pump replacing gas furnace + AC: real Tavily calls in the trace; APU + GO ZERO stacked with quotes; GO ZERO Phase 2 in New for you; HEEHRA and federal §25C shown as closed / ended.
2. **Irvine 92618**, same inputs: GO ZERO only; SCE's stale "$1,000 TECH" line flagged; the contrast with Anaheim is obvious.
3. **A ZIP we didn't script** (e.g. 95814 or 92101): no crash, real citations, the address notice when the ZIP may include unincorporated land, and "unknown" where a fact isn't found.
4. **Business owner, commercial, heat pump water heater:** GO ZERO small business ($4,000, replacing gas / propane only) and the landlord sign-off note when the space is leased.
5. **Bad input** (10001, abcde): instant "California only" / "5-digit ZIP" message, zero API calls.
6. **Links + Wi-Fi:** 3 citation links and 1 contractor button open real pages; flipping to Cached replays instantly.

**If a live run takes over 25 s:** cap `/extract` to the top 4–5 URLs, timeout 15 s, run the news `/search` and `/extract` in parallel. **If a .gov page blocks extraction:** show it in the trace as failed and use the saved fixture text for that URL. **If the Anthropic key hits a rate limit:** everyone except Lane A tests in cached mode.

## Lanes

| Lane | Owner | Builds | Owns these files | PRD steps |
|---|---|---|---|---|
| **A — Lead / orchestrator** | Kevin | Scaffold, contracts, the `/api/analyze` SSE route that calls B→C→D in order, live/cached switch, deploy, merging PRs | `app/api/analyze/route.ts`, `lib/types.ts`, `lib/events.ts`, `lib/cache.ts`, `package.json`, `CLAUDE.md` | runs 1–7 |
| **B — Sources + what's new (the moat)** | Josh (jvillama) | Verify + grow `data/ca-sources.json`; `scripts/refresh-registry.ts` maps every source's program + announcement pages and diffs against the last snapshot → `ChangeItem[]`; `discover()` = ZIP → county → registry sources (restricted `/search` only to break utility ties). Fixture recorder. | `data/`, `lib/discover.ts`, `lib/registry.ts`, `lib/watch.ts`, `lib/tavily.ts`, `scripts/refresh-registry.ts`, `scripts/record.ts`, `fixtures/` | 1–2, §7a |
| **C — Read + facts + index** | Ed | Haiku URL ranking → Tavily `/extract` (advanced) → Sonnet structured `Program[]` with verbatim quotes → `quoteCheck()`. **Builds `data/program-index.json` (`scripts/build-index.ts`) and the live re-check of matched programs (`lib/recheck.ts`)** (PRD §7b) | `lib/rank.ts`, `lib/extract.ts`, `lib/facts.ts`, `lib/quoteCheck.ts`, `lib/recheck.ts`, `scripts/build-index.ts`, `data/program-index.json`, `prompts/` | 3–5 |
| **D — Stack + truth** | _open_ | Stacking engine (pure code + unit tests), gap-fill search, claim checklist. Also builds the **hand-checked answer key** for the demo ZIPs and owns the demo script and video. | `lib/stack.ts`, `lib/gapfill.ts`, `lib/checklist.ts`, `tests/`, `docs/DEMO.md`, `fixtures/answer-key/` | 6–7 |
| **F — Graphics** | Gwyn | Logo + favicon, level and status badges, money-stack hero graphic, Anaheim vs Irvine comparison graphic, demo title/end cards, architecture diagram (stretch) | `public/brand/`, `components/graphics/`, `docs/media/`, `app/icon.svg` | output §6, demo |
| **E — UI** | Lily (lmsieu) | Input bar, live trace rail, verdict panel (hero total, stack cards, excluded, closed/unknown), citation chips, checklist, footer | `app/page.tsx`, `components/`, `app/globals.css` | output §6, §10 |

Every lane has Claude Code + Tavily. Lanes B and C spend the most Tavily credits. Budget about 1,500 credits per person, and log any run that costs over 50.

## Timeline and sync points

| Clock | Everyone does | Done when |
|---|---|---|
| **0:00–0:20** | A: scaffold Next.js, commit, push. Everyone: clone, `npm i`, `.env.local`, read PRD + this file. **Team picks 3 California demo ZIPs** (PRD §4a: an SCE ZIP, a municipal-utility ZIP, a Bay Area or SMUD ZIP). | App runs on every laptop |
| **0:20–0:50** | B: first real discovery run for ZIP 1, recorded to `fixtures/`. C: prompts + schema against a hand-saved page. D: `stack.ts` with unit tests on a hand-written `Program[]`. E: static UI against a hand-written `Report`. A: SSE route with fake events. | **Sync 1 (0:50, 5 min):** B's fixture for ZIP 1 is on `main` |
| **0:50–1:45** | B: ZIPs 2–3, harden `/map`. C: run against B's fixture, quote check passing. D: answer key for ZIP 1 (open the real pages, write the true programs/amounts). E: trace rail renders `RunEvent`s. A: wire B→C→D in the route. | **Sync 2 (1:45, 10 min):** one real end-to-end run in the browser, any quality |
| **1:45–3:00** | Quality pass: C and D compare output to D's answer key and fix misses. E: polish + citation click-through. A: cached mode replays fixtures. B: latency (parallel calls, timeouts). | **Sync 3 (3:00):** all 3 ZIPs run live under ~30 s, cached mode works |
| **3:00–4:00** | Stress test: each person runs the other two ZIPs + one surprise ZIP and files issues. Fix only what breaks the demo. D: rehearse script. | Bug list empty or accepted |
| **4:00** | **Feature freeze.** Only A merges, only demo-blocking fixes. | |
| **4:00–4:45** | D + E record the 2-minute demo (cached mode on standby). | Video recorded |
| **4:45–5:00** | A submits. | Submitted |

## Interfaces each lane exposes (in `lib/types.ts`)

- B: `discover(input: RunInput, emit): Promise<DiscoveryResult>`
- C: `readAndExtract(input: RunInput, d: DiscoveryResult, emit): Promise<ExtractionResult>`
- D: `buildReport(input: RunInput, x: ExtractionResult, emit): Promise<Report>` (calls gap-fill internally)
- A: `emit(e: RunEvent)` writes one SSE event; the route calls B → C → D.

`emit` is how the trace rail fills up. Emit at every stage start/finish and for every URL read or failed.

## Definition of done (from PRD §14)

1. 3 demo ZIPs: live under 30 s, cached instantly.
2. Every dollar in the total has a verified quote on its linked page.
3. At least one ZIP shows an excluded or closed program with its reason.
4. Two ZIPs show visibly different stacks.
5. One dead page never breaks a run.
6. No error screen, no bare spinner, no mock data in the demo.

## Kickoff prompts (paste into your Claude Code)

All lanes start with: *"Read CLAUDE.md, docs/PRD.md and docs/WORKPLAN.md. I own Lane X. Only edit the files my lane owns."* Then:

- **A:** "Scaffold Next.js App Router + TS here without overwriting existing files. Create `lib/events.ts` with an SSE `emit` helper and `app/api/analyze/route.ts` that streams fake `RunEvent`s for every stage, then a fake `Report`. Then wire `discover` → `readAndExtract` → `buildReport` behind a `?mode=live|cached` switch, where cached replays `fixtures/<zip>/`."
- **B:** "Implement `lib/tavily.ts` (typed wrappers with timeouts) and `discover()` in `lib/discover.ts`: resolve ZIP → city/county/state, find electric + gas utility, air district and state energy office via Tavily `/search`, then `/map` the top 2–3 official domains for eligibility, amount, income-limit and funding-status pages. Dedupe. Write `scripts/record.ts` that saves every raw Tavily response for a ZIP into `fixtures/<zip>/`."
- **C:** "Implement `rank.ts` (Haiku 5.5 picks 10–14 URLs from `DiscoveryResult.candidates`), `extract.ts` (one Tavily `/extract` batch, advanced, markdown, keep `failed_results`), `facts.ts` (Sonnet 5.5 structured output → `Program[]`, every field with a verbatim quote + URL, `status` 'unknown' when not stated) and `quoteCheck.ts` (mark `Evidence.verified`; null the amount if its quote isn't found). Develop against `fixtures/`."
- **D:** "Implement `stack.ts` per PRD §9 as pure functions with unit tests (open-only totals, conflict brute-force, percent-of-cost with a visible assumed cost, reasons + clauses for every exclusion), `gapfill.ts` (≤2 Tavily searches for top programs with unknown status) and `checklist.ts`. Then help me build `fixtures/answer-key/<zip>.json` by hand from the official pages."
- **E:** "Build `app/page.tsx` per PRD §6 and §10: top input bar, left trace rail rendering `RunEvent`s from an EventSource on `/api/analyze`, right verdict panel from `Report`, citation chips that open the source URL, footer Live/Cached switch. Start from a hand-written sample `Report` in `fixtures/sample-report.json`."
