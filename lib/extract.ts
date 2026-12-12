// Lane C. Read official pages with one Tavily /extract batch, then the Lane C entry point readAndExtract().
// Offline / no key: pages come from the recorded fixture fixtures/raw/core-pages-extract.json (same shape Tavily returns).
import { tavily } from "@tavily/core";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import type { Emit } from "./events";
import type { DiscoveryResult, ExtractedPage, ExtractionResult, FailedPage, RunInput } from "./types";
import { rankUrls } from "./rank";
import { extractFacts } from "./facts";
import { canonUrl, quoteCheck } from "./quoteCheck";

const EXTRACT_TIMEOUT_S = Number(process.env.EXTRACT_TIMEOUT_S ?? 30);
const FIXTURE = path.join(process.cwd(), "fixtures/raw/core-pages-extract.json");

type FixtureFile = { results: { url: string; raw_content: string; favicon?: string }[]; failed_results: { url: string; error: string }[] };

/** Saved real pages keyed by canonical URL. Empty map when the file is missing. */
export function fixturePages(): Map<string, ExtractedPage> {
  const m = new Map<string, ExtractedPage>();
  if (!existsSync(FIXTURE)) return m;
  const f = JSON.parse(readFileSync(FIXTURE, "utf8")) as FixtureFile;
  for (const r of f.results) m.set(canonUrl(r.url), { url: r.url, markdown: r.raw_content ?? "", favicon: r.favicon });
  return m;
}

export const offlineMode = () => process.env.LANE_C_FIXTURES === "1" || !process.env.TAVILY_API_KEY;

/**
 * One /extract batch (max 20 URLs), advanced depth, markdown, full page text (no `query`, so quotes can be checked against the whole page).
 * Never throws: a failed call marks every URL failed. Pages with empty text count as failed.
 * When a live page fails and a saved copy exists, the saved copy is used and the failure is still reported.
 */
export async function extractPages(urls: string[]): Promise<{ pages: ExtractedPage[]; failed: FailedPage[]; credits?: number; fromFixture: boolean }> {
  const batch = [...new Set(urls)].slice(0, 20);
  const saved = fixturePages();
  if (offlineMode()) {
    const pages: ExtractedPage[] = [];
    const failed: FailedPage[] = [];
    for (const u of batch) {
      const p = saved.get(canonUrl(u));
      if (p) pages.push({ ...p, url: u });
      else failed.push({ url: u, error: "not in saved pages (offline mode)" });
    }
    return { pages, failed, fromFixture: true };
  }
  const pages: ExtractedPage[] = [];
  const failed: FailedPage[] = [];
  let credits: number | undefined;
  try {
    const client = tavily({ apiKey: process.env.TAVILY_API_KEY! });
    const res = await client.extract(batch, {
      extractDepth: "advanced",
      format: "markdown",
      includeFavicon: true,
      includeUsage: true,
      timeout: EXTRACT_TIMEOUT_S,
    });
    credits = res.usage?.credits;
    for (const r of res.results ?? []) {
      if ((r.rawContent ?? "").trim().length < 50) failed.push({ url: r.url, error: "empty page" });
      else pages.push({ url: r.url, markdown: r.rawContent, favicon: (r as { favicon?: string }).favicon });
    }
    for (const f of res.failedResults ?? []) failed.push({ url: f.url, error: f.error ?? "failed" });
    // URLs Tavily returned nothing for at all
    const seen = new Set([...pages, ...failed].map((p) => canonUrl(p.url)));
    for (const u of batch) if (!seen.has(canonUrl(u))) failed.push({ url: u, error: "no result" });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    for (const u of batch) failed.push({ url: u, error: msg });
  }
  // Fallback: a blocked official page uses its saved copy (WORKPLAN: "If a .gov page blocks extraction ... use the saved fixture text")
  for (const f of failed) {
    const p = saved.get(canonUrl(f.url));
    if (p && !pages.some((x) => canonUrl(x.url) === canonUrl(f.url))) pages.push({ ...p, url: f.url });
  }
  return { pages, failed, credits, fromFixture: false };
}

/** Lane C entry point (WORKPLAN interface): rank -> extract -> facts -> quote check, emitting trace events at every step. */
export async function readAndExtract(input: RunInput, d: DiscoveryResult, emit: Emit): Promise<ExtractionResult> {
  const t = () => Date.now();
  const err = (message: string) => emit({ type: "error", message, t: t() });

  let t0 = t();
  emit({ type: "stage_start", stage: "rank", label: "Choosing the official pages to read", t: t0 });
  const picked = await rankUrls(d.candidates, input, err);
  emit({ type: "stage_done", stage: "rank", label: `Picked ${picked.length} pages`, count: picked.length, ms: t() - t0, t: t() });

  t0 = t();
  emit({ type: "stage_start", stage: "extract", label: `Reading ${picked.length} official pages`, t: t0 });
  const { pages, failed } = await extractPages(picked.map((c) => c.url));
  const failedSet = new Set(failed.map((f) => canonUrl(f.url)));
  for (const p of pages) if (!failedSet.has(canonUrl(p.url))) emit({ type: "url", stage: "extract", url: p.url, ok: true, t: t() });
  for (const f of failed) emit({ type: "url", stage: "extract", url: f.url, ok: false, t: t() });
  emit({ type: "stage_done", stage: "extract", label: `Read ${pages.length} pages`, count: pages.length, failed: failed.length, ms: t() - t0, t: t() });

  t0 = t();
  emit({ type: "stage_start", stage: "facts", label: "Reading the fine print and quoting each fact", t: t0 });
  const raw = await extractFacts(pages, [input.goal], { onError: err });
  const { programs, stats } = quoteCheck(raw, pages);
  emit({
    type: "stage_done",
    stage: "facts",
    label: `${programs.length} programs, ${stats.verified}/${stats.quotes} quotes verified on their pages`,
    count: programs.length,
    ms: t() - t0,
    t: t(),
  });
  return { pages, failed, programs };
}
