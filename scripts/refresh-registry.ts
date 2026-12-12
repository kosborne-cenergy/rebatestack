// Lane B. Registry refresh (PRD §7a): Tavily /map each source's program + announcement + contractor pages,
// save data/registry-pages/<id>.json, keep the previous snapshot as <id>.prev.json, and diff the two.
// Run at the start of the day and again before the demo.
//
//   npx tsx --env-file=.env scripts/refresh-registry.ts                    all sources
//   npx tsx --env-file=.env scripts/refresh-registry.ts --zip=92805        only the sources that serve a ZIP
//   npx tsx --env-file=.env scripts/refresh-registry.ts --only=sce,scaqmd  named sources
//   ... --dry-run   list what would be mapped + the credit estimate, no calls
//   ... --limit=20  pages per source (default 20)   --concurrency=5
//
// Credits: /map without instructions = 1 credit per 10 pages, so ~2 per source at limit 20. Every call goes
// through a Budget of kind "build" (TAVILY_BUILD_CAP, default 200) and lands in data/credit-ledger.jsonl.
// A source whose map fails or is refused keeps its last snapshot untouched. Never throws per source.
import fs from "node:fs";
import path from "node:path";
import { Budget, withBudget } from "../lib/budget";
import { map, estimate } from "../lib/tavily";
import {
  SOURCES,
  REGISTRY_PAGES_DIR,
  diffSnapshots,
  loadSnapshot,
  mergeSnapshots,
  placeFor,
  sourcesFor,
  toPages,
  type PageDiff,
  type PageSnapshot,
  type Source,
} from "../lib/registry";

const arg = (name: string): string | undefined => {
  const a = process.argv.find((x) => x === `--${name}` || x.startsWith(`--${name}=`));
  if (!a) return undefined;
  return a.includes("=") ? a.slice(a.indexOf("=") + 1) : "true";
};

const LIMIT = Number(arg("limit") ?? 20);
const CONCURRENCY = Number(arg("concurrency") ?? 5);
const MAP_TIMEOUT_MS = 45_000;
const dir = path.resolve(process.cwd(), REGISTRY_PAGES_DIR);

function pickSources(): Source[] {
  const only = arg("only");
  const zip = arg("zip");
  if (only) {
    const ids = only.split(",").map((x) => x.trim());
    const unknown = ids.filter((id) => !SOURCES.some((s) => s.id === id));
    if (unknown.length) throw new Error(`unknown source id(s): ${unknown.join(", ")}`);
    return SOURCES.filter((s) => ids.includes(s.id));
  }
  if (zip) {
    const ids = sourcesFor(placeFor(zip));
    return SOURCES.filter((s) => ids.includes(s.id));
  }
  return SOURCES;
}

/** Where /map starts: the first seed URL's origin if we have one (it's a known-good host), else https://<domain>. */
function rootOf(s: Source): string {
  for (const u of s.seed_urls) {
    try {
      return new URL(u).origin;
    } catch {
      /* next */
    }
  }
  return `https://${s.domain}`;
}

type Outcome =
  | { id: string; ok: true; pages: number; mapped: number; seeds: number; credits: number; ms: number; diff: PageDiff }
  | { id: string; ok: false; error: string; ms: number };

async function refreshOne(s: Source, budget: Budget): Promise<Outcome> {
  const start = Date.now();
  let root = rootOf(s);
  const select_paths = [...new Set([...s.program_paths, ...s.announcement_paths, ...(s.contractor_paths ?? [])])];
  // Credits per source come from each call's own usage (sources run in parallel, so budget deltas would mix).
  let credits = 0;
  const mapFrom = async (url: string) => {
    const res = await withBudget(budget, "map", estimate.map(LIMIT), () =>
      map({ url, select_paths, max_depth: 2, max_breadth: 30, limit: LIMIT, allow_external: false }, MAP_TIMEOUT_MS),
    );
    if (res.ok) credits += res.value.usage?.credits ?? 0;
    return res;
  };
  let r = await mapFrom(root);
  // A bare domain that redirects to www. maps nothing under allow_external:false (seen on aqmd.gov). Retry once on www.
  if (r.ok && r.value.ok && r.value.results.length === 0 && !new URL(root).hostname.startsWith("www.")) {
    const www = root.replace("://", "://www.");
    const retry = await mapFrom(www);
    if (retry.ok && retry.value.ok && retry.value.results.length > 0) {
      r = retry;
      root = www;
    }
  }
  const ms = Date.now() - start;
  if (!r.ok) return { id: s.id, ok: false, error: `budget refused (${r.reason})`, ms };
  if (!r.value.ok) return { id: s.id, ok: false, error: r.value.error, ms };

  const now = new Date().toISOString();
  const fresh: PageSnapshot = {
    id: s.id,
    domain: s.domain,
    root,
    mapped_at: now,
    credits,
    mapped: r.value.results.length,
    limit: LIMIT,
    pages: toPages(s, r.value.results, now),
  };
  const prev = loadSnapshot(s.id);
  const snap = mergeSnapshots(prev, fresh); // cumulative: a capped map is a sample, not a full listing
  const diff = diffSnapshots(prev, snap);
  fs.mkdirSync(dir, { recursive: true });
  if (prev) fs.writeFileSync(path.join(dir, `${s.id}.prev.json`), JSON.stringify(prev, null, 2) + "\n", "utf8");
  fs.writeFileSync(path.join(dir, `${s.id}.json`), JSON.stringify(snap, null, 2) + "\n", "utf8");
  return { id: s.id, ok: true, pages: snap.pages.length, mapped: snap.mapped, seeds: s.seed_urls.length, credits: snap.credits, ms, diff };
}

async function pool<T, R>(items: T[], n: number, fn: (t: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(n, items.length) }, async () => {
      while (next < items.length) {
        const i = next++;
        out[i] = await fn(items[i]);
      }
    }),
  );
  return out;
}

async function main() {
  const sources = pickSources();
  const est = sources.length * estimate.map(LIMIT);
  console.log(`Refreshing ${sources.length} source(s), limit ${LIMIT} pages each, est. ≤${est} credits`);
  if (arg("dry-run")) {
    for (const s of sources) console.log(`  ${s.id.padEnd(22)} ${rootOf(s)}`);
    return;
  }
  if (!process.env.TAVILY_API_KEY && process.env.TAVILY_FIXTURES !== "replay") {
    console.error("TAVILY_API_KEY not set (run with --env-file=.env)");
    process.exitCode = 1;
    return;
  }

  const budget = new Budget({ runId: `refresh-${Date.now()}`, kind: "build" });
  const outcomes = await pool(sources, CONCURRENCY, async (s) => {
    const o = await refreshOne(s, budget).catch((e): Outcome => ({ id: s.id, ok: false, error: String(e), ms: 0 }));
    console.log(
      o.ok
        ? `  ✓ ${o.id.padEnd(22)} ${String(o.pages).padStart(3)} pages  ${o.credits} cr  ${o.ms} ms` +
            (o.mapped === 0 ? (o.pages > o.seeds ? "  (map returned 0 this run: kept earlier pages)" : "  (map returned 0: seeds only)") : "") +
            (o.diff.previous_at ? `  +${o.diff.added.length} −${o.diff.removed.length}` : "  (first snapshot)")
        : `  ✗ ${o.id.padEnd(22)} ${o.error}  (kept last snapshot)`,
    );
    return o;
  });

  const ok = outcomes.filter((o): o is Extract<Outcome, { ok: true }> => o.ok);
  const failed = outcomes.filter((o): o is Extract<Outcome, { ok: false }> => !o.ok);
  const summary = {
    refreshed_at: new Date().toISOString(),
    credits: budget.runCredits,
    limit: LIMIT,
    ok: ok.map((o) => ({ id: o.id, pages: o.pages, mapped: o.mapped, credits: o.credits })),
    failed: failed.map((o) => ({ id: o.id, error: o.error })),
    // New since the last refresh: the what's-new watch reads these (announcement pages first).
    changes: ok
      .filter((o) => o.diff.previous_at && (o.diff.added.length || o.diff.removed.length))
      .map((o) => o.diff),
  };
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "_refresh.json"), JSON.stringify(summary, null, 2) + "\n", "utf8");
  console.log(
    `Done: ${ok.length} ok, ${failed.length} failed, ${budget.runCredits} credits, ` +
      `${summary.changes.length} source(s) changed since last refresh → ${REGISTRY_PAGES_DIR}/_refresh.json`,
  );
  if (budget.runCredits > 50) console.log("NOTE: this run cost over 50 credits; log it in the team channel (WORKPLAN).");
}

main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
