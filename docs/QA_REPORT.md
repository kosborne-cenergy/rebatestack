# QA report: clean clone + live click-through

Run 2026-12-12 (Pacific), about 12:05–12:20 PM, against `main` at `b182bab`. Fresh clone, `npm ci`, `npx playwright install chromium`, Windows 11, Node 22.23.1. The clone has no `.env`, so the clean-machine server ran with no API keys. The live server is Kevin's dev server on :3000, which has the Tavily key.

## FAIL / WARN first

| # | Status | Finding | Where | Suggested owner |
|---|---|---|---|---|
| F1 | FAIL | The page title on `/` and `/demo` is "Create Next App" (a judge sees this in the browser tab) | `app/layout.tsx:16` `metadata.title` | A (Kevin) |
| F2 | FAIL | In Cached mode, the 92805 hero sub-line says "✓ 10 official sources checked · re-checked live", but a cached replay is not a live re-check. Live mode says 4 sources for the same ZIP | `lib/ui/viewModel.ts` `heroLine()` reads `program.recheck` stamps baked into the recorded fixture. It should also look at run mode / `meter.mode` | E (Lily/agent), with A for the plumbing of mode into the view |
| F3 | FAIL | `npx eslint .` exits 1: 1 error, `react-hooks/set-state-in-effect` | `lib/ui/usePlan.ts:21` `if (s) setPlan(store.load(s));` inside `useEffect` | E (My Plan) |
| W1 | WARN | The cached 92805 level strip says "County $0 (checked) · City $0 (checked)". The live run says "not checked yet". The fixture predates the "level counts as checked only if the index holds programs from it" honesty fix | `fixtures/` recorded 92805 run | B (Josh), re-record |
| W2 | WARN | anaheim.net citations: Node fetch gets 403 on both URLs. In a browser context, `/2579/Heating-Cooling-Systems` returns 200. `/1481/Rebate-Guidelines-Application` returns 403 "Attention Required! \| Cloudflare" in both headless and headed Chromium, so a judge may hit a challenge page on that one link | the citation link on the Anaheim PU card | B / C (pick a different evidence URL for that quote, or accept) |
| W3 | WARN | `/demo` with 10001 shows the card "We couldn't finish the live check · California only for now. · The recorded run still has every source and quote. [Try Cached mode]". This is an input error, not a failed live check, and pressing Try Cached mode only shows the same error again (dead end) | `app/demo/page.tsx` error card (`state.status === "error"`) | E |
| W4 | WARN | `/` shows "(Lane A placeholder UI)" to anyone who opens the bare URL | `app/page.tsx:30` (or redirect `/` to `/demo`) | A |
| W5 | WARN | `next build` reports 3 Turbopack warnings: "Dynamic filesystem access causes tracing of the whole project" | `lib/budget.ts:26`, `:43`, `:44` (ledger path) | A |
| W6 | WARN | eslint: 4 warnings. `no-page-custom-font` at `app/demo/_components/DemoStyles.tsx:119`; unused `_r` at `lib/pipeline.ts:103`; unused `_z`, `_p` at `lib/watch.ts:111` | as listed | E, A |
| W7 | WARN (tooling, fixed here) | Run against a keyless server, acceptance T1/T2/T3 "live run under 25 s" PASSed even though the server stepped down to the index (`meter.mode: index, stepped_down_reason: offline`). A green "live" did not mean live | `scripts/acceptance.ts` `timing()` | QA (this PR adds a "server actually ran live (credit meter)" soft check: WARN when keyless, PASS on :3000) |

## 1. Clean-clone gates

| Check | Status | Evidence |
|---|---|---|
| `npm ci` | PASS | exit 0, lockfile matched |
| `npm run typecheck` | PASS | exit 0 (`next typegen && tsc --noEmit`) |
| `npm test` | PASS | 69 tests, 69 pass, 0 fail |
| `npx next build` | PASS (3 warnings → W5) | exit 0. Routes: `/` static, `/demo` static, `/api/analyze` dynamic |
| `npx eslint .` | FAIL (F3) | exit 1: 5 problems, **1 error**, 4 warnings |

## 2. Acceptance + UI smoke

| Run | Status | Evidence |
|---|---|---|
| `acceptance --base :3106` (own clean build, NO keys) | PASS (44/44). With the W7 fix: WARN on the meter check | T1 $1,600 (APU + GO ZERO), T2 $1,000, T3 95814 SMUD stack, T4 residential-only refusal, T5 10001/abcde errors under 15 ms, T6 cached first report 118 ms. Meter: `mode index, stepped down: offline, 0 credits` |
| `ui-smoke --base :3106` | PASS | 45/45: `/` and `/demo` × 92805/92618/10001 + API business_owner refusal |
| `acceptance --base :3000` (live) | PASS | 44/44. T1 0.6 s / 28 events, T2 0.4 s, T3 0.3 s. Meter `mode hybrid, 3 credits` per run |
| `ui-smoke --base :3000` | PASS | 45/45, 0 WARN |

So offline/cached behaviour works on a clean machine: the keyless build serves the index answer with correct totals and no errors.

## 3. Live click-through of `/demo` on :3000 (`scripts/qa-clickthrough.ts`)

| ZIP / action | Total | Stacked | Traps | Hero sub-line | Level strip | Time to final |
|---|---|---|---|---|---|---|
| 92805 Live | $1,600 | Anaheim Public Utilities Heat Pump Rebate; GO ZERO Phase 2 (single-family) | HEEHRA; §25C | ✓ 4 official sources checked · re-checked live | Federal $0 (checked) · State $0 (checked) · County not checked yet · City not checked yet · Utility / air district $1,600 | 0.89 s |
| 92618 Live | $1,000 | GO ZERO Phase 2 (single-family) | HEEHRA; §25C; TECH Clean California (SCE factsheet) | ✓ 4 official sources checked · re-checked live | … Utility / air district $1,000 | 0.46 s |
| 95814 Live | $3,000 | SMUD heat pump HVAC rebate (gas-to-electric) | HEEHRA; §25C | ✓ 3 official sources checked · re-checked live | … Utility / air district $3,000 | 0.46 s |
| "Try the neighbor: Irvine 92618 →" from 92805 | $1,000 | GO ZERO | same as 92618 | re-checked live | same as 92618 | 0.47 s; ZIP field updates to 92618. PASS |
| 92805 Cached | $1,600 | same as live | same as live | **✓ 10 official sources checked · re-checked live** → F2 | County $0 (checked) · City $0 (checked) → W1 | 1.1 s |

"Re-checked live" in Live mode is backed by the server meter (`hybrid`, 3 credits per run) and a `recheck` stage count of 5. Sub-second finals on :3000 mean the server is reusing its recent re-checks. That is consistent with the credit meter, but a judge will not see a cold-cache time.

### Links (HEAD and GET from Node with a browser User-Agent; browser `page.goto` when not 2xx)

| Kind | URL | HEAD | GET | Browser | Status |
|---|---|---|---|---|---|
| citation | https://www.anaheim.net/2579/Heating-Cooling-Systems | 403 | 403 | 200 (later probe: real title "Heating & Cooling Systems \| Anaheim, CA") | WARN (W2) |
| citation | https://www.anaheim.net/1481/Rebate-Guidelines-Application | 403 | 403 | 403 Cloudflare "Attention Required!" (headless and headed) | WARN (W2) |
| citation | https://www.aqmd.gov/home/research/pubs-docs-reports/newsletters/oct-nov-dec-2026/popular-go-zero-incentive-program-expanded-with--60-million-in-new-funding | 200 | 200 | — | PASS |
| contractor | https://www.aqmd.gov/go-zero/go-zero-training | 200 | 200 | — | PASS |
| contractor | https://smudcontractornetwork.org/ | 200 | 200 | — | PASS |

Every "Find an approved contractor" link seen (2 unique across 92805, 92618, 95814 and cached) is covered above.

### Session health

| Check | Status | Evidence |
|---|---|---|
| Console errors/warnings across the whole session | PASS | 0 |
| Uncaught page errors | PASS | 0 |
| Failed network requests / HTTP ≥ 400 from the app | PASS | 0 |
| Page title | FAIL (F1) | "Create Next App" on `/demo` and `/` |

## 4. Bad inputs

| Input | Surface | Status | What the user sees |
|---|---|---|---|
| 10001 | `/demo` | WARN (W3) | Error card: "We couldn't finish the live check · California only for now." plus a Try Cached mode button that leads back to the same card. No crash |
| abcde | `/demo` | PASS | The ZIP field strips non-digits (value stays empty) and "Show my rebates" is disabled |
| business_owner | `/demo` | PASS | Not selectable: "Who you are" is fixed to "Property owner" |
| abcde / 10001 | `/` | PASS | "Enter a 5-digit ZIP code." / "California only for now." in the trace. No crash |
| abcde / 10001 / business_owner | `/api/analyze` | PASS | One SSE `error` event each: "Enter a 5-digit ZIP code." / "California only for now." / "Residential only for now: homes and rental or multifamily buildings." |

## 5. Accessibility smoke

| Check | Status | Evidence |
|---|---|---|
| Every button has an accessible name | PASS | 0 unnamed out of 8, 9 and 7 buttons on `/demo` (three states) and 1 on `/` |
| Images have alt | PASS | no `<img>` elements on either page |
| No "undefined" / "NaN" / "[object Object]" text | PASS | 0 hits in all four states |

## Reproduce

```
npm ci && npx playwright install chromium
npm run typecheck && npm test && npx next build && npx eslint .
npx next start -p 3106            # no .env = keyless
npm run acceptance -- --base http://localhost:3106
npm run ui-smoke -- --base http://localhost:3106
npx tsx scripts/qa-clickthrough.ts --base http://localhost:3000   # JSON → test-results/qa/clickthrough.json
```
