# RebateStack

**Team RebateStack — Claude Community × Tavily Build Day (2026-12-12)**

Enter a ZIP code, an upgrade goal and two profile toggles. RebateStack finds every city, county, utility, air-district and state incentive that applies, reads the fine print, and returns the largest dollar stack you can legally claim right now. It also lists the programs that conflict and the ones that are closed or waitlisted, and every number cites the page it came from.

- Retrieval: Tavily `/search` → `/map` → `/extract` (advanced)
- Reasoning: Claude Haiku 5.5 (URL triage), Claude Sonnet 5.5 (fact extraction with verbatim quotes)
- Stacking math: plain code, never the model. A figure counts only when its quote is found on the source page.

Product requirements: [docs/PRD.md](docs/PRD.md)

> Totals are estimates built from official pages as read at run time. Confirm with each program before you buy. This is not tax or legal advice.
