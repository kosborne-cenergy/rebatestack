// Lane A. The hybrid run (PRD §7b): route -> index -> stack -> report(final=false) -> recheck -> news -> meter -> report(final=true).
// Every stage is an injectable dep so lanes plug in by swapping ONE function in `defaultDeps`:
//   discover   Lane B  replace zipRoute with lib/discover.ts (place table + registry lookup)
//   matchIndex Lane C  replace seed filter with data/program-index.json from scripts/build-index.ts
//   stack      Lane D  lib/stack.ts buildReport (already wired)
//   recheck    Lane B/C  replace noRecheck with Tavily /extract + lib/quoteCheck.ts (lib/recheck.ts)
//   news       Lane B  replace seedNews with lib/watch.ts (refresh diff + restricted /search)
// Server code only. No network in the defaults: they work offline, with no API keys.
import type { Emit } from "./events";
import type { ChangeItem, CreditMeter, DiscoveryResult, Program, ProgramIndex, Report, RunInput, TraceStage } from "./types";
import { buildReport, type StackContext } from "./stack";
import { Budget } from "./budget";
import { discover } from "./discover";
import { news, type NewsTrace } from "./watch";
import { recheckProgramsWithPages } from "./recheck";
import { applyVerdicts, claudeVerify, type ClaudeVerdict, type VerifyPage } from "./claudeVerify";
import seedIndex from "../fixtures/program-index.seed.json";
import registry from "../data/ca-sources.json";

// Which registry sources the index actually holds programs from, and which report level each source belongs to.
// A level (or source) counts as "checked" only if we really have indexed programs from it — never just because it governs the ZIP.
const INDEXED_SOURCES = new Set((seedIndex as unknown as { programs: { source_id?: string }[] }).programs.map((p) => p.source_id).filter(Boolean) as string[]);
const LAYER_BUCKET = (layer: string): "federal" | "state" | "county" | "city" | "utility_air" =>
  layer === "federal" ? "federal" : layer === "state" || layer === "regulator" ? "state" : layer === "county" ? "county" : layer === "city" ? "city" : "utility_air";
const SOURCE_LAYER = new Map((registry as unknown as { sources: { id: string; layer: string }[] }).sources.map((x) => [x.id, x.layer]));
import sampleAnaheim from "../fixtures/sample-report.json";
import sampleIrvine from "../fixtures/sample-report-92618.json";

// ---- Dep contracts ----
/** Who serves this ZIP and which registry sources to read (Lane B). */
export interface RouteResult {
  place: DiscoveryResult["place"];
  jurisdiction: Report["jurisdiction"];
  sources: string[]; // registry ids (data/ca-sources.json)
  needs_address_check: boolean;
  address_note?: string;
}

/** Program as stored in the index: carries the registry id it came from. */
export type IndexedProgram = Program & { source_id?: string };

export interface RecheckResult {
  programs: Program[]; // same programs, with `recheck` (and any changed facts) set
  pages_read: number;
  pages_failed: number;
  pages?: VerifyPage[]; // text of the pages re-read live (for the Claude status step)
}

export interface PipelineDeps {
  discover(input: RunInput): Promise<RouteResult>;
  matchIndex(input: RunInput, sources: string[]): Promise<{ programs: IndexedProgram[]; built_at: string }>;
  stack(input: RunInput, programs: Program[], ctx: StackContext): Report;
  /** Re-read each matched program's pages live. Call onUrl once per page read. */
  recheck(programs: Program[], onUrl: (url: string, ok: boolean) => void, budget: Budget): Promise<RecheckResult>;
  news(input: RunInput, sources: string[], budget: Budget, trace?: NewsTrace): Promise<ChangeItem[]>;
  /** Claude confirms each program's status from the re-read page. Optional; defaults to claudeVerify. */
  verify?(programs: Program[], pages: VerifyPage[]): Promise<ClaudeVerdict[]>;
}

// ---- Default deps (offline; built only from what is on main) ----

const ADDRESS_NOTE =
  "Parts of this ZIP may be unincorporated county land, where different programs apply. Confirm your street address before applying.";

// Statewide + federal sources every California ZIP is checked against.
const STATEWIDE = ["irs-energy-credits", "doe-home-rebates", "cpuc", "cec", "tech-clean-ca"];

// Demo ZIP table. Lane B's discover replaces this. Jurisdiction + sources come from the verified sample reports.
const ZIP_TABLE: Record<string, Omit<RouteResult, "needs_address_check" | "address_note">> = {
  "92805": { place: { city: "Anaheim", county: "Orange", state: "CA" }, jurisdiction: sampleAnaheim.jurisdiction as Report["jurisdiction"], sources: sampleAnaheim.sources_checked },
  "92618": { place: { city: "Irvine", county: "Orange", state: "CA" }, jurisdiction: sampleIrvine.jurisdiction as Report["jurisdiction"], sources: sampleIrvine.sources_checked },
};

export async function zipRoute(input: RunInput): Promise<RouteResult> {
  const hit = ZIP_TABLE[input.zip];
  if (hit) return { ...hit, needs_address_check: false };
  // Unknown ZIP: we can't name the city/utility yet, so check statewide + federal only and say so.
  return {
    place: { state: "CA" },
    jurisdiction: [
      { name: "California", level: "state" },
      { name: "Federal", level: "federal" },
    ],
    sources: STATEWIDE,
    needs_address_check: true,
    address_note: ADDRESS_NOTE,
  };
}

/** Filter the seed index: this ZIP's sources, this goal, this applicant + property type.
 *  Tier is left to stack(), so an income-qualified program shows as excluded with its reason instead of vanishing. */
export function filterIndex(index: ProgramIndex, input: RunInput, sources: string[]): IndexedProgram[] {
  const src = new Set(sources);
  return (index.programs as IndexedProgram[]).filter(
    (p) =>
      p.source_id !== undefined &&
      src.has(p.source_id) &&
      p.goal === input.goal &&
      p.eligibility.applicant.includes(input.applicant) &&
      p.eligibility.property_type.includes(input.property_type),
  );
}

export async function seedMatch(input: RunInput, sources: string[]) {
  const index = seedIndex as unknown as ProgramIndex;
  // Index entries never carry a live re-check stamp: only this run's re-check may set `recheck`.
  return { programs: filterIndex(index, input, sources).map(({ recheck: _r, ...p }) => p as IndexedProgram), built_at: index.built_at };
}

/** No live re-check without a Tavily key. */
export async function noRecheck(programs: Program[]): Promise<RecheckResult> {
  if (process.env.TAVILY_API_KEY) {
    // TODO(Lane B/C): Tavily /extract on each program's evidence URLs + lib/quoteCheck.ts, through withBudget().
  }
  return { programs, pages_read: 0, pages_failed: 0 };
}

/** Lane C live re-check (lib/recheck.ts), adapted to the pipeline's recheck dep.
 *  Only with a real TAVILY_API_KEY: without one, Lane C reads saved fixture pages, and the trace must not call that "live". */
export async function laneCRecheck(programs: Program[], onUrl: (url: string, ok: boolean) => void, budget: Budget): Promise<RecheckResult> {
  if (!process.env.TAVILY_API_KEY) return noRecheck(programs);
  let read = 0;
  let failed = 0;
  const { programs: out, pages } = await recheckProgramsWithPages(programs, (e) => {
    if (e.type !== "url") return;
    if (e.ok) read++;
    else failed++;
    onUrl(e.url, e.ok);
  });
  // Lane C's /extract runs outside withBudget, so record its cost here at Tavily's published rate:
  // advanced extract = 2 credits per 5 successful URLs (failed URLs are free). TODO(Lane C): use withBudget + include_usage.
  if (read > 0) budget.record("extract(advanced, lane C recheck)", Math.ceil(read / 5) * 2);
  return { programs: out, pages_read: read, pages_failed: failed, pages };
}

const SEED_NEWS: ChangeItem[] = [...sampleAnaheim.new_for_you, ...sampleIrvine.new_for_you].filter(
  (n, i, a) => a.findIndex((m) => m.url === n.url) === i,
) as ChangeItem[];

/** Recorded news items for this ZIP's sources and goal. Lane B's lib/watch.ts replaces this. */
export async function seedNews(input: RunInput, sources: string[]): Promise<ChangeItem[]> {
  const src = new Set(sources);
  return SEED_NEWS.filter((n) => src.has(n.source_id) && n.goals.includes(input.goal));
}

export const defaultDeps: PipelineDeps = {
  discover, // Lane B (lib/discover.ts): ZIP -> place -> registry sources
  matchIndex: seedMatch,
  stack: buildReport,
  recheck: laneCRecheck, // Lane C (lib/recheck.ts): live /extract + quote check; skipped without a key
  news, // Lane B (lib/watch.ts): stored changes + live restricted /search when TAVILY_API_KEY is set
};

// ---- The run ----

/** Distinct evidence pages behind a set of programs (read when the index was built). */
const pagesOf = (programs: Program[]) => new Set(programs.flatMap((p) => p.evidence.map((e) => e.url))).size;

export async function runHybrid(input: RunInput, emit: Emit, deps: PipelineDeps = defaultDeps): Promise<Report> {
  const now = () => Date.now();
  const stage = async <T>(s: TraceStage, label: string, fn: () => Promise<T>, count: (r: T) => number): Promise<T> => {
    const start = now();
    emit({ type: "stage_start", stage: s, label, t: start });
    const r = await fn();
    emit({ type: "stage_done", stage: s, label, count: count(r), ms: now() - start, t: now() });
    return r;
  };
  const budget = new Budget({ runId: `${input.zip}-${now()}`, kind: "query" });
  const meter = (): CreditMeter => {
    const m = budget.meter();
    return process.env.TAVILY_API_KEY ? m : { ...m, mode: "index", stepped_down_reason: "offline" };
  };

  const route = await stage("route", `Finding who serves ${input.zip}`, () => deps.discover(input), (r) => r.jurisdiction.length);
  const matched = await stage(
    "index",
    "Matching programs in the California index",
    () => deps.matchIndex(input, route.sources),
    (r) => r.programs.length,
  );

  const ctx = (programs: Program[], extra: Partial<StackContext>): StackContext => ({
    jurisdiction: route.jurisdiction,
    sources_checked: route.sources.filter((id) => INDEXED_SOURCES.has(id)),
    checked_levels: [...new Set(route.sources.filter((id) => INDEXED_SOURCES.has(id)).map((id) => LAYER_BUCKET(SOURCE_LAYER.get(id) ?? "")))],
    registry_refreshed_at: matched.built_at,
    needs_address_check: route.needs_address_check,
    ...(route.address_note ? { address_note: route.address_note } : {}),
    counts: { agencies: route.sources.length, pages_read: pagesOf(programs), pages_failed: 0 },
    read_at: new Date().toISOString(),
    ...extra,
  });

  const first = await stage(
    "stack",
    "Stacking open programs",
    async () => deps.stack(input, matched.programs, ctx(matched.programs, {})),
    (r) => r.stack.length,
  );
  emit({ type: "report", report: first, final: false, t: now() });

  // Live re-check: only the programs that count (stack) are re-read; exclusions keep their index record.
  const stacked = new Set(first.stack.map((s) => s.program.program_id));
  const rc = await stage(
    "recheck",
    "Re-checking matched programs live on their official pages",
    async () => {
      const r = await deps.recheck(
        matched.programs.filter((p) => stacked.has(p.program_id)),
        (url, ok) => emit({ type: "url", stage: "recheck", url, ok, t: now() }),
        budget,
      );
      return r;
    },
    (r) => r.pages_read,
  );
  // Live Claude step: Haiku confirms each re-read program's current status, quote verified in code.
  // Runs only with both keys and at least one page re-read; any failure leaves the re-check result as it was.
  let checked = rc.programs;
  if (process.env.TAVILY_API_KEY && process.env.ANTHROPIC_API_KEY && rc.pages_read > 0 && rc.pages?.length) {
    const label = "Claude confirms each program's status from the live page";
    const start = now();
    emit({ type: "stage_start", stage: "claude", label, t: start });
    let count = 0;
    try {
      const toCheck = rc.programs.filter((p) => p.recheck?.result !== "failed").slice(0, 3);
      const verdicts = toCheck.length ? await (deps.verify ?? claudeVerify)(toCheck, rc.pages) : [];
      count = verdicts.length;
      checked = applyVerdicts(rc.programs, verdicts);
    } catch {
      checked = rc.programs;
    }
    emit({ type: "stage_done", stage: "claude", label, count, ms: now() - start, t: now() });
  }
  const fresh = new Map(checked.map((p) => [p.program_id, p]));
  const programs = matched.programs.map((p) => fresh.get(p.program_id) ?? p);

  const news = await stage("news", "Searching announcements from your sources", () =>
    deps.news(input, route.sources, budget, {
      onUrl: (url, ok) => emit({ type: "url", stage: "news", url, ok, t: now() }),
      onError: (message) => emit({ type: "error", message, t: now() }),
    }), (r) => r.length);

  const m = meter();
  emit({ type: "meter", meter: m, t: now() });
  const final = deps.stack(
    input,
    programs,
    ctx(programs, {
      new_for_you: news,
      meter: m,
      counts: { agencies: route.sources.length, pages_read: pagesOf(programs) + rc.pages_read, pages_failed: rc.pages_failed },
    }),
  );
  emit({ type: "report", report: final, final: true, t: now() });
  return final;
}
