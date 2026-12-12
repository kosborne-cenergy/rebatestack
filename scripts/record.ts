// Lane B. Fixture recorder: saves the real Tavily responses a ZIP's run needs into fixtures/<zip>/,
// so every lane can develop offline (CLAUDE.md) and the demo has saved page text if a .gov site blocks us.
//
//   npx tsx --env-file=.env scripts/record.ts 92805 92618        record ZIPs (heat_pump news by default)
//   ... --goals=heat_pump,ev    news search per goal (1 credit each)
//   ... --max=20                pages per ZIP (one /extract batch, max 20; advanced = 2 credits / 5 pages)
//   ... --dry-run               print the URL plan, no calls
//   ... --merge-raw             also ADD new pages to fixtures/raw/core-pages-extract.json (Lane C's offline
//                               pages + blocked-page fallback). Add-only: an existing URL's text is never replaced.
//
// Writes, per ZIP:
//   fixtures/<zip>/pages.json        { recorded_at, source, credits, results[], failed_results[] }  (same shape as
//                                    fixtures/raw/core-pages-extract.json, i.e. Tavily's /extract response)
//   fixtures/<zip>/extract-*.json    raw /extract response   } replayable through lib/tavily.ts with
//   fixtures/<zip>/search-*.json     raw news /search        } TAVILY_FIXTURES=replay TAVILY_FIXTURE_DIR=fixtures/<zip>
//   fixtures/<zip>/manifest.json     what was recorded, from where, ok/failed per URL, credits
//
// Page plan (most important first, deduped, capped at --max):
//   1. evidence / contractor-finder / portal URLs of the index programs for this ZIP's sources (what re-check reads)
//   2. registry seed_urls for those sources
//   3. mapped program pages, then contractor pages (data/registry-pages/, scripts/refresh-registry.ts)
// Every call goes through a "build" Budget, so credits land in data/credit-ledger.jsonl.
import fs from "node:fs";
import path from "node:path";
import { Budget, withBudget } from "../lib/budget";
import { discover } from "../lib/discover";
import { liveChanges } from "../lib/watch";
import { extract, estimate } from "../lib/tavily";
import { isCaliforniaZip, loadSnapshot, normUrl, sourceById } from "../lib/registry";
import type { ChangeItem, Goal, Program, ProgramIndex, RunInput } from "../lib/types";
import seedIndex from "../fixtures/program-index.seed.json";

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const a = args.find((x) => x === `--${name}` || x.startsWith(`--${name}=`));
  if (!a) return undefined;
  return a.includes("=") ? a.slice(a.indexOf("=") + 1) : "true";
};
const ZIPS = args.filter((a) => !a.startsWith("--"));
const MAX = Math.min(20, Number(flag("max") ?? 20));
const GOALS = (flag("goals") ?? "heat_pump").split(",") as Goal[];
const DRY = !!flag("dry-run");
const MERGE_RAW = !!flag("merge-raw");
const RAW_FILE = path.resolve(process.cwd(), "fixtures/raw/core-pages-extract.json");
const MIN_CHARS = 50; // same rule as lib/extract.ts: a near-empty page counts as failed

type From = "evidence" | "seed" | "mapped";
interface PlannedUrl {
  url: string;
  from: From;
  source_id?: string;
}

type IndexedProgram = Program & { source_id?: string };

export function planUrls(sources: string[], max = MAX): PlannedUrl[] {
  const out: PlannedUrl[] = [];
  const seen = new Set<string>();
  const add = (url: string | undefined, from: From, source_id?: string) => {
    if (!url) return;
    const key = normUrl(url);
    if (seen.has(key)) return;
    seen.add(key);
    out.push({ url, from, source_id });
  };
  const src = new Set(sources);
  const programs = ((seedIndex as unknown as ProgramIndex).programs as IndexedProgram[]).filter((p) => p.source_id && src.has(p.source_id));
  for (const p of programs) {
    for (const e of p.evidence) add(e.url, "evidence", p.source_id);
    add(p.contractor.finder_url, "evidence", p.source_id);
    add(p.application.portal_url, "evidence", p.source_id);
  }
  for (const id of sources) for (const u of sourceById(id)?.seed_urls ?? []) add(u, "seed", id);
  for (const kind of ["program", "contractor"] as const) {
    for (const id of sources) {
      for (const p of loadSnapshot(id)?.pages ?? []) if (p.kinds.includes(kind)) add(p.url, "mapped", id);
    }
  }
  return out.slice(0, max);
}

interface RawPage {
  url: string;
  raw_content: string;
  favicon?: string;
}

async function recordZip(zip: string, budget: Budget) {
  const dir = path.resolve(process.cwd(), "fixtures", zip);
  const input: RunInput = { zip, goal: GOALS[0], applicant: "property_owner", property_type: "single_family", tier: "standard" };
  const route = await discover(input);
  const plan = planUrls(route.sources);
  console.log(`\n${zip} ${route.place.city ?? "?"}, ${route.place.county ?? "?"} County: ${route.sources.length} sources, ${plan.length} pages planned`);
  for (const p of plan) console.log(`  ${p.from.padEnd(8)} ${(p.source_id ?? "").padEnd(18)} ${p.url}`);
  if (DRY) return;

  // Record every Tavily response this ZIP makes into fixtures/<zip>/ (lib/tavily.ts fixture mode).
  process.env.TAVILY_FIXTURES = "record";
  process.env.TAVILY_FIXTURE_DIR = path.join("fixtures", zip);
  fs.mkdirSync(dir, { recursive: true });

  // 1. One /extract batch, same settings as Lane C (advanced, markdown, full page: no `query`).
  const t0 = Date.now();
  const r = await withBudget(budget, "extract", estimate.extract(plan.length), () =>
    extract({ urls: plan.map((p) => p.url), extract_depth: "advanced", format: "markdown", include_favicon: true }, 45_000),
  );
  const results: RawPage[] = [];
  const failed: { url: string; error: string }[] = [];
  let credits = 0;
  if (!r.ok) {
    for (const p of plan) failed.push({ url: p.url, error: `budget refused (${r.reason})` });
  } else if (!r.value.ok) {
    for (const p of plan) failed.push({ url: p.url, error: r.value.error });
  } else {
    credits += r.value.usage?.credits ?? 0;
    for (const x of r.value.results) {
      if ((x.raw_content ?? "").trim().length < MIN_CHARS) failed.push({ url: x.url, error: "empty page" });
      else results.push({ url: x.url, raw_content: x.raw_content, ...(x.favicon ? { favicon: x.favicon } : {}) });
    }
    for (const f of r.value.failed_results) failed.push({ url: f.url, error: f.error || "failed" });
    const seen = new Set([...results, ...failed].map((x) => normUrl(x.url)));
    for (const p of plan) if (!seen.has(normUrl(p.url))) failed.push({ url: p.url, error: "no result" });
  }
  const recorded_at = new Date().toISOString();
  fs.writeFileSync(
    path.join(dir, "pages.json"),
    JSON.stringify({ recorded_at, source: `scripts/record.ts ${zip} (Tavily /extract advanced, markdown)`, credits, results, failed_results: failed }, null, 2) + "\n",
    "utf8",
  );
  console.log(`  extract: ${results.length} ok, ${failed.length} failed, ${credits} credits, ${Date.now() - t0} ms`);
  for (const f of failed) console.log(`    ✗ ${f.url}  ${f.error}`);

  // 2. The what's-new search, per goal (1 credit each).
  const news: Record<string, ChangeItem[]> = {};
  for (const goal of GOALS) {
    const n = await liveChanges({ ...input, goal }, route.sources, budget);
    news[goal] = n.items;
    console.log(`  news ${goal}: ${n.items.length} live item(s)${n.error ? ` (${n.error})` : ""}`);
  }

  // 3. Manifest.
  const byKey = new Map(results.map((x) => [normUrl(x.url), x]));
  const errKey = new Map(failed.map((x) => [normUrl(x.url), x.error]));
  const manifest = {
    zip,
    recorded_at,
    place: route.place,
    sources: route.sources,
    pages: plan.map((p) => {
      const ok = byKey.get(normUrl(p.url));
      return { ...p, ok: !!ok, ...(ok ? { chars: ok.raw_content.length } : { error: errKey.get(normUrl(p.url)) ?? "unknown" }) };
    }),
    news,
    replay: `TAVILY_FIXTURES=replay TAVILY_FIXTURE_DIR=fixtures/${zip}`,
  };
  fs.writeFileSync(path.join(dir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n", "utf8");

  delete process.env.TAVILY_FIXTURES;
  delete process.env.TAVILY_FIXTURE_DIR;
  return results;
}

/** Add-only merge into Lane C's saved-pages file: new URLs appended, existing URLs untouched. */
function mergeRaw(pages: RawPage[]) {
  const raw = JSON.parse(fs.readFileSync(RAW_FILE, "utf8")) as { results: RawPage[]; [k: string]: unknown };
  const have = new Set(raw.results.map((r) => normUrl(r.url)));
  const added = pages.filter((p) => !have.has(normUrl(p.url)));
  if (!added.length) return console.log(`\n--merge-raw: nothing new for ${path.relative(process.cwd(), RAW_FILE)}`);
  raw.results.push(...added);
  fs.writeFileSync(RAW_FILE, JSON.stringify(raw, null, 2) + "\n", "utf8");
  console.log(`\n--merge-raw: added ${added.length} page(s) to ${path.relative(process.cwd(), RAW_FILE)} (existing pages untouched)`);
}

async function main() {
  if (!ZIPS.length || ZIPS.some((z) => !isCaliforniaZip(z))) {
    console.error("usage: npx tsx --env-file=.env scripts/record.ts <CA zip> [more zips] [--goals=heat_pump,ev] [--max=20] [--dry-run] [--merge-raw]");
    process.exitCode = 1;
    return;
  }
  if (!DRY && !process.env.TAVILY_API_KEY) {
    console.error("TAVILY_API_KEY not set (run with --env-file=.env)");
    process.exitCode = 1;
    return;
  }
  const budget = new Budget({ runId: `record-${Date.now()}`, kind: "build" });
  const all: RawPage[] = [];
  for (const zip of ZIPS) all.push(...((await recordZip(zip, budget)) ?? []));
  if (!DRY) console.log(`\nDone: ${ZIPS.length} ZIP(s), ${budget.runCredits} credits.`);
  if (MERGE_RAW && !DRY) mergeRaw(all);
}

// Run only as a script (tests import planUrls).
if (process.argv[1] && /record\.ts$/.test(process.argv[1])) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
