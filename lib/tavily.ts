// Lane B. Typed Tavily REST wrappers. SERVER-ONLY (reads TAVILY_API_KEY).
// Every call: has a timeout, sends include_usage, NEVER throws. A failure comes back as { ok: false, error }.
// Wrap calls in withBudget() (lib/budget.ts) so credits land in the ledger: the returned object carries `usage`.
//
// Fixtures (develop without burning credits, CLAUDE.md):
//   TAVILY_FIXTURE_DIR=fixtures/92805   directory for recorded raw responses
//   TAVILY_FIXTURES=record              live call, then save the raw response there
//   TAVILY_FIXTURES=replay              serve the saved response; no network, 0 credits (miss => ok:false)
// Files are named <endpoint>-<hash of request body>.json, so the same request replays the same answer.
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const BASE = "https://api.tavily.com";

export type Endpoint = "search" | "extract" | "map";
export interface Usage {
  credits?: number;
}

export type TavilyResult<T> = ({ ok: true } & T & { usage?: Usage; ms: number; replayed?: boolean }) | { ok: false; error: string; usage?: Usage; ms: number };

// ---- /search ----
export interface SearchParams {
  query: string;
  search_depth?: "basic" | "advanced" | "fast" | "ultra-fast";
  topic?: "general" | "news" | "finance";
  time_range?: "day" | "week" | "month" | "year";
  max_results?: number; // 0-20
  include_domains?: string[];
  exclude_domains?: string[];
  chunks_per_source?: number; // 1-3, advanced only
  include_favicon?: boolean;
  country?: string;
}
export interface SearchHit {
  title: string;
  url: string;
  content: string;
  score: number;
  published_date?: string;
  favicon?: string;
}
export interface SearchData {
  query: string;
  results: SearchHit[];
}

// ---- /extract ----
export interface ExtractParams {
  urls: string[]; // 1-20
  extract_depth?: "basic" | "advanced";
  format?: "markdown" | "text";
  query?: string;
  chunks_per_source?: number; // 1-5, only with query
  include_favicon?: boolean;
}
export interface ExtractData {
  results: { url: string; raw_content: string; favicon?: string }[];
  failed_results: { url: string; error: string }[];
}

// ---- /map ----
export interface MapParams {
  url: string;
  instructions?: string;
  max_depth?: number;
  max_breadth?: number;
  limit?: number;
  select_paths?: string[];
  exclude_paths?: string[];
  allow_external?: boolean; // we always send false unless told otherwise
}
export interface MapData {
  base_url: string;
  results: string[]; // URL strings, not objects
}

// Default timeouts (ms). Our own abort fires a little after Tavily's server-side `timeout`, so Tavily can answer first.
const DEFAULT_TIMEOUT: Record<Endpoint, number> = { search: 12_000, extract: 20_000, map: 30_000 };

function fixtureFile(endpoint: Endpoint, body: unknown): string | null {
  const dir = process.env.TAVILY_FIXTURE_DIR;
  if (!dir) return null;
  const hash = crypto.createHash("sha1").update(JSON.stringify(body)).digest("hex").slice(0, 12);
  return path.resolve(process.cwd(), dir, `${endpoint}-${hash}.json`);
}

async function post<T>(endpoint: Endpoint, body: Record<string, unknown>, timeoutMs: number): Promise<TavilyResult<T>> {
  const start = Date.now();
  const ms = () => Date.now() - start;
  const file = fixtureFile(endpoint, body);
  const fx = process.env.TAVILY_FIXTURES;

  if (fx === "replay") {
    if (file && fs.existsSync(file)) {
      try {
        const saved = JSON.parse(fs.readFileSync(file, "utf8")) as { response: T };
        return { ok: true, ...saved.response, usage: { credits: 0 }, ms: ms(), replayed: true };
      } catch (e) {
        return { ok: false, error: `fixture unreadable: ${String(e)}`, ms: ms() };
      }
    }
    return { ok: false, error: `no recorded ${endpoint} fixture for this request`, ms: ms() };
  }

  const key = process.env.TAVILY_API_KEY;
  if (!key) return { ok: false, error: "TAVILY_API_KEY not set", ms: ms() };

  const payload = { ...body, include_usage: true };
  try {
    const res = await fetch(`${BASE}/${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });
    const text = await res.text();
    if (!res.ok) return { ok: false, error: `HTTP ${res.status}: ${text.slice(0, 200)}`, ms: ms() };
    const json = JSON.parse(text) as T & { usage?: Usage };
    if (fx === "record" && file) {
      // A failed fixture write (read-only filesystem) must not turn a good response into a failure.
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true });
        fs.writeFileSync(file, JSON.stringify({ endpoint, request: body, recorded_at: new Date().toISOString(), response: json }, null, 2) + "\n", "utf8");
      } catch (err) {
        console.warn(`[tavily] could not record fixture ${file}: ${String(err)}`);
      }
    }
    return { ok: true, ...json, ms: ms() };
  } catch (e) {
    const err = e as Error;
    const msg = err?.name === "TimeoutError" || err?.name === "AbortError" ? `timed out after ${timeoutMs} ms` : err?.message || String(e);
    return { ok: false, error: msg, ms: ms() };
  }
}

export function search(p: SearchParams, timeoutMs = DEFAULT_TIMEOUT.search): Promise<TavilyResult<SearchData>> {
  return post<SearchData>("search", { ...p }, timeoutMs);
}

/** /extract can return HTTP 200 with every URL failed: always read both `results` and `failed_results`, matched on url. */
export async function extract(p: ExtractParams, timeoutMs = DEFAULT_TIMEOUT.extract): Promise<TavilyResult<ExtractData>> {
  const urls = [...new Set(p.urls)].slice(0, 20);
  if (urls.length === 0) return { ok: true, results: [], failed_results: [], usage: { credits: 0 }, ms: 0 };
  const serverTimeout = Math.max(1, Math.min(60, Math.floor(timeoutMs / 1000) - 1));
  const r = await post<ExtractData>("extract", { ...p, urls, timeout: serverTimeout }, timeoutMs);
  if (!r.ok) return r;
  return { ...r, results: r.results ?? [], failed_results: r.failed_results ?? [] };
}

export async function map(p: MapParams, timeoutMs = DEFAULT_TIMEOUT.map): Promise<TavilyResult<MapData>> {
  const serverTimeout = Math.max(10, Math.min(150, Math.floor(timeoutMs / 1000) - 1));
  const r = await post<MapData>("map", { allow_external: false, ...p, timeout: serverTimeout }, timeoutMs);
  if (!r.ok) return r;
  return { ...r, results: r.results ?? [] };
}

/** Rough credit estimates for withBudget() before a call (actual credits come back in `usage`). */
export const estimate = {
  search: (p: Pick<SearchParams, "search_depth">) => (p.search_depth === "advanced" ? 2 : 1),
  extract: (n: number, depth: "basic" | "advanced" = "advanced") => Math.ceil(n / 5) * (depth === "advanced" ? 2 : 1),
  map: (limit = 20, withInstructions = false) => Math.ceil(limit / 10) * (withInstructions ? 2 : 1),
};

export const hostOf = (url: string): string => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
};
