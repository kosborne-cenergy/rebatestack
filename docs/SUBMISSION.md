# RebateStack — Build Day submission

## 1. Name and tagline

**RebateStack**

California rebates you can actually get, checked live, with every dollar cited.

## 2. Description

Rebate money in California is split across federal, state, utility, air district, county and city programs. Pools run dry, programs reopen, and old pages keep advertising money that is gone. RebateStack takes a California ZIP and an upgrade, such as a heat pump. It shows what is open today, what is closed or reserved, who must do the work, who files, and what to do first. Tavily maps a fixed list of official sources ahead of time, then re-reads the matched program pages live. Claude pulls each rule with a word-for-word quote. Code checks every quote against the page and does all the math. A number without a quote never reaches the screen. Each figure links to its official page.

## 3. How we use Tavily

- **Known-source registry, not the open web.** We keep a list of official California sources: federal, state, CPUC, program administrators, utilities, air districts, counties and cities. Tavily reads only those. No credits go to blogs or ad pages.
- **`/map` ahead of time.** A refresh script maps each registry domain's program, announcement and contractor pages (`select_paths`, `allow_external: false`). It saves a dated page list, so a visitor query has no discovery step.
- **`/extract` for the live re-check.** When someone asks, we re-read only the 3–8 matched program pages in one advanced batch. Each card shows "re-checked live" or what changed. A page that fails to load shows a grey chip, not an error.
- **`/search` restricted to registry domains.** `include_domains` is set to the ZIP's own sources. We use it to break a utility tie and to catch recent announcements (`topic: news`, last month). It never searches the open web.
- **A credit budget that steps down instead of failing.** Every call goes through one wrapper that logs the credits charged. There are per-query, daily and index-build caps. Near a cap, the app skips the live re-check and serves from the index, and says so. A page re-checked in the last 30 minutes is reused.

## 4. How we use Claude

- **Structured extraction with verbatim quotes.** Claude Sonnet reads each program page and returns program records. Every field (amount, status, eligibility, contractor rule, who files) carries the exact sentence it came from. A field the page does not state is marked "unknown".
- **Quote verification in code.** A plain code check searches the page text for each quote. If the quote is not there, the amount is removed. Claude is never the last word on a number.
- **Haiku ranking.** Claude Haiku picks the best program pages from the mapped list. It prefers eligibility and status pages over press releases, so the extract budget goes to the fine print.
- **Code does the math.** Totals, stacking, conflicts and exclusions are plain code with unit tests. Only programs marked open are added up. Closed, reserved and unknown programs are listed with their reason, never summed.
- **Application answer sheet.** Claude reads a program's own application fields and fills an answer sheet from the customer's answers, with copy buttons. The customer opens the official portal and presses submit themselves. Their answers stay in their browser session.

## 4b. How we differ from existing finders
Catalogs like DSIRE, Rewiring America's calculator and The Switch Is On already list many programs, including many city and municipal-utility ones. RebateStack adds three things a catalog can't:
1. **It checks status live.** It re-reads the official page when you ask: it caught GO ZERO Phase 2 opening Nov 6, HEEHRA single-family fully reserved, and SCE's undated "$1,000 TECH" factsheet that TECH's own pages contradict.
2. **It works out the stack and the traps.** Which programs combine, which one you file yourself (Anaheim's, within a year) and which your contractor files, and rules that kill a rebate (GO ZERO needs a gas furnace replaced and a finalized permit).
3. **It ends in a plan.** An ordered checklist and links to each program's own approved-contractor finder.

Scope today: California, residential property owners (homes and rental / multifamily buildings).

## 5. Local impact

Take two Orange County cities under the same air district: Anaheim (92805) and Irvine. A homeowner in each is replacing a gas furnace and AC with a heat pump. In Anaheim, the city utility pays $200 per ton for a qualifying heat pump, and the owner applies within one year of purchase. Both cities can use South Coast AQMD's GO ZERO rebate. Its Phase 1 single-family money ran out on September 4, 2026, and the board approved $60.2 million for Phase 2 on October 2, 2026. GO ZERO only pays when a gas or propane furnace or water heater is replaced. A heat pump that only replaces an AC gets nothing. In Irvine, SCE's factsheet still lists a $1,000 heat pump incentive through TECH Clean California. The factsheet is undated, and TECH's current single-family offering covers only San Fernando Valley ZIPs. RebateStack flags it as a stale page instead of counting it. In both cities, federal HEEHRA rebates are fully reserved for single-family homes, and the federal §25C tax credit ended after December 31, 2025. People still quote both. Same county, same air district, different utility: different money and different paperwork.

## 6. Two-minute demo script (read aloud)

**0:00–0:15 — The pain**
"If you want a heat pump in California, the rebate money is spread across many agencies. Some of it ran out. Some of it came back. And some pages still advertise money that's gone. Most people find out after they've paid."

**0:15–0:30 — The input**
"This is RebateStack. I'm a homeowner in Anaheim, ZIP 92805. I'm replacing a gas furnace and AC with a heat pump. I type the ZIP, pick heat pump, pick homeowner, and hit Run."

**0:30–1:45 — The trace, the total, the trap, the proof, the neighbor**
"An answer shows up right away from our index. On the left, Tavily is re-reading the official program pages live, right now. Each card turns green when its page confirms it.

Here's my total. [Read the total on screen.] Anaheim's utility pays two hundred dollars a ton, and I apply within a year. The air district's GO ZERO program adds more, because I'm replacing a gas furnace.

Down here are the traps. The federal HEEHRA rebate is fully reserved for single-family homes. The federal heat pump tax credit ended last year. Neither one is counted.

Every number has a source. I click this one. It opens Anaheim's own page, and there's the same sentence.

Now the same job in Irvine, ZIP 92618. Same county. Same air district. Different utility. The Anaheim rebate is gone. And here's a new trap card. SCE's factsheet still advertises a one-thousand-dollar heat pump rebate. TECH Clean California's own pages show the current offer covers only the San Fernando Valley. So we don't count it."

**1:45–2:00 — Why it matters**
"A chatbot can't do this. Its knowledge stops at a date, and these programs change every month. Tavily reads the official pages today. Claude quotes them word for word. Our code checks each quote and does the math. So you see money you can actually get, before you buy."

## 7. What's next

- **Address lookup for unincorporated areas.** One ZIP can include a city and county land with different programs. Next, we check the street address against city boundaries before naming city programs.
- **More upgrade types.** Seismic retrofit is first, then appliances, roofing and plumbing.
- **Scheduled refresh.** A weekly full refresh and index rebuild, plus a daily watch of announcement pages on registry domains to catch new, reopened and closed programs.
- **More states.** The registry design carries over: list a state's official sources, map them, and index them.

## 8. Limitations

Totals are estimates from official pages read at run time. California only. Confirm with each program before you buy. This is not tax or legal advice.
