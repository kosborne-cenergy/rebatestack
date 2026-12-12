# Tavily API notes for RebateStack (checked 2026-12-12)

Sources: https://docs.tavily.com/documentation/api-reference/endpoint/{search,map,extract,crawl,research} · OpenAPI spec https://docs.tavily.com/documentation/api-reference/openapi.json · credits https://docs.tavily.com/documentation/api-credits · JS SDK https://docs.tavily.com/sdk/javascript/reference

REST fields are snake_case. The JS SDK (`npm i @tavily/core`, `tavily({ apiKey })`) takes camelCase options and returns camelCase fields (`rawContent`, `failedResults`, `baseUrl`). The SDK docs show parameter tables but no formal TS signatures. For any REST field the SDK lacks, use `createTransport({ apiKey }).post("search", { ...snake_case })`.

## Gotchas that bite this app
1. **`/map` default `allow_external: true`.** Set it `false`, or the map walks off the utility's domain.
2. **`/map` with `instructions` costs 2 credits per 10 pages**, double the 1-credit default. That's still cheap at `limit: 20`.
3. **`/map` `results` is an array of URL strings**, not objects. No favicon, no content.
4. **`/extract` max 20 URLs per call.** `chunks_per_source` (1–5) **only works with `query`**. With `query` set, `raw_content` holds the top chunks joined by `[...]`.
5. **`/extract` can return HTTP 200 with every URL failed.** Always read both `results` and `failed_results` (`{url, error}`). Output order isn't guaranteed, so match on `url`.
6. `/extract` default timeouts are 10 s basic and 30 s advanced; `timeout` accepts 1–60 s. `/map` and `/crawl` accept 10–150 s and default to 150, so **set it lower**.
7. SDK `searchDepth` docs list only basic/advanced. The REST API also has `fast` / `ultra-fast`.
8. **Snapshot: not found** in Tavily's docs, so don't build on it. `/research` exists (async; poll `GET /research/{id}`) but isn't in the JS SDK, and it costs 4–250 credits. Not in our pipeline.

## Parameters we use
| Endpoint | Params |
|---|---|
| /search | `query`, `search_depth: "advanced"`, `max_results` (0–20), `include_domains` (≤300), `include_favicon`, `chunks_per_source` (1–3) |
| /map | `url`, `instructions`, `max_depth` (1–5, default 1), `max_breadth` (default 20), `limit` (default 50), `select_paths` / `exclude_paths` (regex), `allow_external: false`, `timeout` |
| /extract | `urls` (1–20), `extract_depth: "advanced"`, `format: "markdown"`, `query`, `chunks_per_source` (1–5), `include_favicon`, `timeout` |

## Credits (per run budget ≈ 25–30)
| Call | Cost |
|---|---|
| search basic / advanced | 1 / 2 per request |
| extract basic / advanced | 1 / 2 per 5 **successful** URLs (failures free) |
| map | 1 per 10 pages; 2 per 10 with `instructions` |
| crawl | map cost + extract cost |

A typical run: 3 advanced searches (6) + 3 maps × 20 pages with instructions (12) + advanced extract of 14 URLs (~6) + 2 gap searches (4) ≈ **28 credits**. With 5 people × 8,000 credits, budget is not the constraint. Latency is.
