# Tavily skills (vendored)

Copied from https://github.com/tavily-ai/skills at commit 7805c20 2026-12-03, MIT licensed (see TAVILY-LICENSE). Only the `skills/` folder (Markdown) was copied. Plugin installers, session-start scripts and MCP config were left out.

| Skill | Use for in RebateStack |
|---|---|
| `tavily-sdk` | **Lanes B and C:** correct use of `@tavily/core` search / extract / map / crawl in our TypeScript code |
| `tavily-search` | quick lookups while building (checking a program page) |
| `tavily-monitor` | design reference for the what's-new watch (`max_age_hours`, saved baselines) |
| `tavily-research`, `tavily-list`, `tavily-entity` | ad-hoc research during the build; not used by the app |

The search/research skills call the `tvly` CLI (`npm install -g @tavily/cli`, then `tvly login` or set `TAVILY_API_KEY`). These calls spend **your own** Tavily credits, so use your personal key, never the demo key.

To update: re-copy `skills/*/*/` from the upstream repo and bump the commit above.
