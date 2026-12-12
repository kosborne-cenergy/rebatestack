# RebateStack

**▶ Live app: https://rebatestack-460820468381.us-west1.run.app** (Google Cloud Run · live Tavily + Claude)


**Claude Community × Tavily Build Day, 2026-12-12 · California · residential only · proof of concept**

## Team: who's doing what
| Person | GitHub | Lane | Issue | Status |
|---|---|---|---|---|
| Kevin (lead) | @kosborne-cenergy | **A**: API route, modes, budget, merges | [#1](../../issues/1) | scaffold + stream + cached mode on `main` |
| Ed | @ed-borio | **C**: read pages + Claude facts + index | [#3](../../issues/3) | starting; real pages ready in `fixtures/raw/core-pages-extract.json` |
| Gwyn | _(add username)_ | **F**: graphics | [#6](../../issues/6) | starting |
| Josh | @jvillama | **B**: sources + Tavily | [#2](../../issues/2) | starting |
| _open_ | | **D**: stacking + answer key + demo script | [#4](../../issues/4) | open: claim it |
| Lily | @lmsieu | **E**: UI · **demo speaker** | [#5](../../issues/5) | building; speaks `docs/DEMO.md` at the 1:25 recording |

Teammates not yet on a lane: @Vanya123191 (Lane D is open). **To claim one:** comment "taking D" on its issue. Kevin assigns you and updates this table. **One person per lane, and nobody else (human or AI) builds in a claimed lane.**

## What we're building (one sentence)
A California **residential property owner** (a home, or a rental / multifamily building) enters a ZIP and an upgrade (heat pump, EV charger, efficiency, solar + battery). In seconds RebateStack shows **how much money they can actually get right now**, why, what's closed or ended, who must do the work, and what to do first. Every number links to the official page it came from.

## Why it's different
We don't search the open web. We keep a **registry of the official California sources** (federal, state, CPUC, county, city, utility, air district: `data/ca-sources.json`), index their programs ahead of time, and **re-check the matched programs live** with Tavily when someone asks. Claude reads and quotes. Code does the math. No number without a verified quote.

## The demo (the only story we must nail)
Same county, same air district, ten miles apart, **different utility → different money and different paperwork**. Homeowner replacing a **gas furnace + AC** with a heat pump:

| | Anaheim 92805 (Anaheim Public Utilities) | Irvine 92618 (SCE) |
|---|---|---|
| Open | APU $200/ton (you apply within 1 year) + GO ZERO Phase 2 (re-opened: $60.2M approved Oct 2, 2026) | GO ZERO Phase 2 |
| Traps caught | HEEHRA single-family fully reserved · federal §25C ended | same, **plus** SCE's stale "$1,000 TECH" factsheet that TECH's own pages contradict |

Facts, quotes and URLs: [`docs/VERIFIED_FACTS.md`](docs/VERIFIED_FACTS.md).

## Must-have (works by 2:30)
Both ZIPs run live in `hybrid` mode · the trace rail shows the live Tavily calls · cited Open / Excluded / Closed cards with contractor rule + who files · a live/cached switch that works offline. Everything else is a stretch goal. See [`docs/WORKPLAN.md`](docs/WORKPLAN.md).

## Lanes (claim yours by commenting on the issue)
| Lane | Issue | Owns |
|---|---|---|
| A: lead, API route, modes, budget, merges | [#1](../../issues/1) | `app/api/analyze/`, `lib/types.ts`, `lib/events.ts`, `lib/budget.ts`, `lib/cache.ts` |
| B: sources + what's new (Tavily) | [#2](../../issues/2) | `data/`, `lib/tavily.ts`, `lib/discover.ts`, `lib/registry.ts`, `lib/watch.ts`, `scripts/refresh-registry.ts`, `scripts/record.ts` |
| C: read + facts + index (Claude) | [#3](../../issues/3) | `lib/rank.ts`, `lib/extract.ts`, `lib/facts.ts`, `lib/quoteCheck.ts`, `lib/recheck.ts`, `scripts/build-index.ts`, `prompts/` |
| D: stacking, answer key, demo script | [#4](../../issues/4) | `lib/stack.ts`, `lib/gapfill.ts`, `lib/checklist.ts`, `tests/`, `docs/DEMO.md`, `fixtures/answer-key/` |
| F: graphics (Gwyn) | [#6](../../issues/6) | `public/brand/`, `components/graphics/`, `docs/media/`, `app/icon.svg` |
| E: UI | [#5](../../issues/5) | `app/page.tsx`, `components/`, `app/globals.css` |

**Rules:** only Lane A edits `lib/types.ts` · stay in your lane's files · branch `lane-x/...` → small PR → Lane A merges · push often · develop against `fixtures/` to save credits.

## Start in 3 minutes
```bash
git clone https://github.com/kosborne-cenergy/rebatestack && cd rebatestack
npm install
cp .env.example .env.local   # add your own TAVILY_API_KEY and ANTHROPIC_API_KEY
npm run dev                  # http://localhost:3000 ; stream: /api/analyze?zip=92805
```
Then tell your Claude Code: *"Read CLAUDE.md, README.md, docs/WORKPLAN.md and lib/types.ts. I own Lane X. Start on issue #N."*

The PRD ([`docs/PRD.md`](docs/PRD.md), frozen at v1.3) is the deep reference. Read §0 (the customer experience) first. Mentor notes + new requirements (address vs ZIP): [`docs/MENTOR_NOTES.md`](docs/MENTOR_NOTES.md).

> Totals are estimates from official pages as read at run time. Not tax or legal advice.
