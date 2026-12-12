// Lane A. The hybrid run (PRD §7b): route -> index -> stack -> report(final=false) -> recheck -> news -> meter -> report(final=true).
// Every stage is an injectable dep so lanes plug in by swapping ONE function in `defaultDeps`:
//   discover   Lane B  replace zipRoute with lib/discover.ts (place table + registry lookup)
//   matchIndex Lane C  replace seed filter with data/program-index.json from scripts/build-index.ts
//   stack      Lane D  lib/stack.ts buildReport (already wired)
//   recheck    Lane B/C  replace noRecheck with Tavily /extract + lib/quoteCheck.ts (lib/recheck.ts)
//   news       Lane B  replace seedNews with lib/watch.ts (refresh diff + restricted /search)
// Server code only. No network in the defaults: they work offline, with no API keys.
import type { Emit } from "./events";
import type { ChangeItem, CreditMeter, DiscoveredItem, DiscoveryResult, Goal, Program, ProgramIndex, Report, RunInput, TraceStage } from "./types";
import { buildReport, type StackContext } from "./stack";
import { Budget, withBudget } from "./budget";
import { search as tavilySearch, type SearchData, type SearchHit, type SearchParams, type TavilyResult } from "./tavily";
import { domainsFor, isDocument, normUrl, sourceById } from "./registry";
import { discover } from "./discover";
import { news, type NewsTrace } from "./watch";
import { recheckProgramsWithPages } from "./recheck";
import { applyVerdicts, claudeVerify, type ClaudeVerdict, type VerifyPage } from "./claudeVerify";
import { programIndex, upgradeKind, type IndexedProgram } from "./programIndex";
import { findLivePrograms, type KnownProgram } from "./liveFinder";
import { checkReport, normName } from "./invariants";
import registry from "../data/ca-sources.json";

// Which registry sources the index actually holds programs from, and which report level each source belongs to.
// A level (or source) counts as "checked" only if we really have indexed programs from it — never just because it governs the ZIP.
// Keyed by goal: a source that only holds heat-pump programs has not been "checked" for EV (no fake "$0 (checked)").
// Built from the merged index (seed + every data/program-index*.json, deduped: lib/programIndex.ts).
let INDEXED_BY_GOAL: Map<Goal, Set<string>> | null = null;
function indexedByGoal(): Map<Goal, Set<string>> {
  if (INDEXED_BY_GOAL) return INDEXED_BY_GOAL;
  const m = new Map<Goal, Set<string>>();
  for (const p of programIndex().programs) {
    if (!p.source_id) continue;
    if (!m.has(p.goal)) m.set(p.goal, new Set());
    m.get(p.goal)!.add(p.source_id);
  }
  return (INDEXED_BY_GOAL = m);
}
export const indexedSourcesFor = (goal: Goal): Set<string> => indexedByGoal().get(goal) ?? new Set();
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
export type { IndexedProgram };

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
  /** Tavily /search used by the "discover" stage (official sites, not yet verified). Optional; defaults to lib/tavily search. */
  officialSearch?(p: SearchParams): Promise<TavilyResult<SearchData>>;
  /** Live finder (lib/liveFinder.ts) run AFTER the final report, stage "livefind". Absent -> the stage never runs. */
  liveFind?: typeof findLivePrograms;
  /** Stage-level safety cap for liveFind (ms). Defaults to LIVEFIND_STAGE_MS. */
  liveFindTimeoutMs?: number;
}

// ---- Live finder after the answer (stage "livefind") ----

export const LIVEFIND_LABEL = "Reading new official pages live with Tavily + Claude";
export const LIVEFIND_NOTE = "Found live this run";
/** The finder caps itself at 18 s; this outer cap only catches an injected or misbehaving finder. */
export const LIVEFIND_STAGE_MS = 20_000;

/** Every program the report already holds (stack + excluded), as the finder's "known" list. */
export function knownPrograms(report: Report): KnownProgram[] {
  return [...report.stack.map((s) => s.program), ...report.excluded.map((e) => e.program)].map((p) => ({
    program_id: p.program_id,
    agency: p.agency,
    name: p.name,
    urls: [...new Set(p.evidence.map((e) => e.url))],
  }));
}

/** A live-found program may be added only with a verified amount + open status, this goal, this applicant,
 *  property type and tier, and no overlap with a program the report already holds. */
export function liveAddable(p: Program, input: RunInput, known: KnownProgram[]): boolean {
  const amountOk = !!p.amount && p.evidence.some((e) => e.field === "amount" && e.verified && !!e.url && !!e.quote?.trim());
  const statusOk = p.status === "open" && p.evidence.some((e) => e.field === "status" && e.verified);
  const fits =
    p.goal === input.goal &&
    p.eligibility.applicant.includes(input.applicant) &&
    p.eligibility.property_type.includes(input.property_type) &&
    !(input.tier === "standard" && p.eligibility.income_qualified_only);
  const urls = new Set(known.flatMap((k) => k.urls.map(normUrl)));
  const dup = known.some(
    (k) => k.program_id === p.program_id || (normName(k.agency) === normName(p.agency) && normName(k.name) === normName(p.name)),
  ) || p.evidence.some((e) => e.field === "amount" && urls.has(normUrl(e.url)));
  return amountOk && statusOk && fits && !dup && !liveRestricted(p);
}

/** Words on a live-found page that narrow who can apply (a disaster rebuild, new construction, a pilot area,
 *  "limited to"). A live find with any of them is never added to the total: the user may not qualify, and a
 *  live read can't settle that. It stays in "Found on official sites — not yet verified". (2026-12-12: LADWP
 *  HOME LA, "$10,000", is limited to owners rebuilding after the Palisades fire.) */
export const LIVE_RESTRICTED =
  /\blimited to\b|\bonly (?:for|to|available|open)\b|\brebuild|\bdamaged\b|\bdestroyed\b|\bpilot\b|\bwildfire\b|new construction|\bT-?24\b|\bby invitation\b|\bselected\b/i;

export function liveRestricted(p: Program): boolean {
  const text = [p.name, String((p as { notes?: string }).notes ?? ""), ...p.evidence.map((e) => e.quote ?? "")].join(" \n ");
  return LIVE_RESTRICTED.test(text);
}

/** Second final report: the first one's programs plus addable live finds, re-stacked by `restack`.
 *  null (emit nothing) unless at least one live program lands in the stack, every earlier stacked program
 *  is still there, and the result passes checkReport. */
export function withLivePrograms(
  input: RunInput,
  first: Report,
  programs: Program[],
  live: Program[],
  restack: (programs: Program[]) => Report,
  at = new Date().toISOString(),
): Report | null {
  const known = knownPrograms(first);
  const seen = new Set<string>();
  const add: Program[] = [];
  // One home has one water heater and one HVAC system: a live find may not add a second program of the same
  // kind from the same agency (2026-12-12: SMUD gas-to-electric AND electric-to-electric water heater both landed).
  const slot = (q: Program) => `${normName(q.agency)}|${upgradeKind(q)}`;
  const taken = new Set(first.stack.map((s) => slot(s.program)));
  for (const p of live) {
    const key = `${normName(p.agency)}|${normName(p.name)}`;
    if (seen.has(key) || seen.has(p.program_id) || taken.has(slot(p)) || !liveAddable(p, input, known)) continue;
    seen.add(key);
    seen.add(p.program_id);
    taken.add(slot(p));
    add.push({ ...p, recheck: { at, result: "confirmed", note: LIVEFIND_NOTE } });
  }
  if (add.length === 0) return null;
  const next = restack([...programs, ...add]);
  const ids = new Set(next.stack.map((s) => s.program.program_id));
  if (!add.some((p) => ids.has(p.program_id))) return null;
  if (!first.stack.every((s) => ids.has(s.program.program_id))) return null; // only ever ADD money, never displace
  const stackedUrls = new Set(next.stack.flatMap((s) => s.program.evidence.map((e) => normUrl(e.url))));
  const report: Report = { ...next, discovered: (first.discovered ?? []).filter((d) => !stackedUrls.has(normUrl(d.url))) };
  return checkReport(report).ok ? report : null;
}

/** Settles to undefined after ms. */
function within<T>(p: Promise<T>, ms: number): Promise<T | undefined> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(undefined), ms);
    p.then(
      (v) => (clearTimeout(timer), resolve(v)),
      () => (clearTimeout(timer), resolve(undefined)),
    );
  });
}

// ---- Live "found on official sites, not yet verified" (never counted, never stacked) ----

const DISCOVER_GOAL_WORDS: Record<Goal, { label: string; query: string }> = {
  heat_pump: { label: "heat pump", query: "heat pump" },
  ev: { label: "EV and charger", query: "electric vehicle EV charger" },
  smb_efficiency: { label: "energy efficiency", query: "energy efficiency" },
  solar_battery: { label: "solar and battery", query: "solar battery storage" },
};

export const discoverLabel = (input: RunInput, place: RouteResult["place"]): string =>
  `Searching official sites for more ${DISCOVER_GOAL_WORDS[input.goal].label} programs near ${place.city ?? input.zip}`;

export function discoverQuery(input: RunInput, place: RouteResult["place"]): string {
  const where = place.city ?? (place.county ? `${place.county} County` : input.zip);
  return `${where} California residential ${DISCOVER_GOAL_WORDS[input.goal].query} rebate incentive`;
}

const hostname = (url: string): string => {
  try {
    return new URL(url).hostname.toLowerCase().replace(/^www\./, "");
  } catch {
    return "";
  }
};

/** Official = a government domain (.gov, .ca.gov, .ca.us) or one of this ZIP's registry domains (or a subdomain of one). */
export function isOfficialHost(host: string, registryDomains: string[]): boolean {
  if (!host) return false;
  if (host.endsWith(".gov") || host.endsWith(".ca.us")) return true;
  return registryDomains.some((d) => host === d || host.endsWith(`.${d}`));
}

/** Keep https, non-document pages on official domains that no program in the report already cites. Snippet <= 220 chars. */
export function filterDiscovered(hits: SearchHit[], registryDomains: string[], cited: Set<string>, max = 8): DiscoveredItem[] {
  const out: DiscoveredItem[] = [];
  const seen = new Set(cited);
  for (const h of hits) {
    if (!h?.url || !h.url.startsWith("https://")) continue;
    if (isDocument(h.url) || /\.pdf(\?|#|$)/i.test(h.url)) continue;
    const host = hostname(h.url);
    if (!isOfficialHost(host, registryDomains)) continue;
    // Catalog/listing pages (e.g. a single car model's taxonomy page) aren't programs.
    if (/\/(taxonomy|tag|tags|category|search)\//i.test(h.url)) continue;
    const key = normUrl(h.url);
    // CivicPlus-style city sites serve one page at several slugs (/593/Personal-EV-Charger-Rebate, /593/Private-EV-...): key on host + numeric page id.
    const civic = new URL(h.url).pathname.match(/^\/(\d+)\//);
    const pageKey = civic ? `${host.replace(/^www\./, "")}/${civic[1]}` : key;
    if (seen.has(key) || seen.has(pageKey)) continue;
    seen.add(key);
    seen.add(pageKey);
    const text = (h.content ?? "").replace(/\s+/g, " ").trim();
    const snippet = text.length > 220 ? `${text.slice(0, 219).trimEnd()}…` : text;
    const domain = host;
    const source_id = registrySourceFor(host);
    out.push({ title: (h.title ?? "").trim() || domain, url: h.url, snippet, domain, ...(source_id ? { source_id } : {}) });
    if (out.length >= max) break;
  }
  return out;
}

const REGISTRY_IDS = (registry as unknown as { sources: { id: string }[] }).sources.map((x) => x.id);
function registrySourceFor(host: string): string | undefined {
  return REGISTRY_IDS.find((id) => {
    const d = sourceById(id)?.domain;
    return !!d && (host === d || host.endsWith(`.${d}`));
  });
}

/** Every URL the report already points at (evidence, portals, finders, news), normalized. */
export function citedUrls(report: Report): Set<string> {
  const urls: string[] = [];
  for (const p of [...report.stack.map((s) => s.program), ...report.excluded.map((e) => e.program)]) {
    urls.push(...p.evidence.map((e) => e.url));
    if (p.application?.portal_url) urls.push(p.application.portal_url);
    if (p.contractor?.finder_url) urls.push(p.contractor.finder_url);
    if (p.funding?.source_url) urls.push(p.funding.source_url);
  }
  urls.push(...report.new_for_you.map((n) => n.url));
  return new Set(urls.map(normUrl));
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

/** Match against the merged index: seed + every data/program-index*.json, deduped (lib/programIndex.ts). */
export async function seedMatch(input: RunInput, sources: string[]) {
  const merged = programIndex();
  const index: ProgramIndex = { built_at: merged.built_at, sources: 0, programs: merged.programs };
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
  liveFind: findLivePrograms, // Lane C (lib/liveFinder.ts): runs after the final report; both keys required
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

  const indexed = indexedSourcesFor(input.goal);
  const ctx = (programs: Program[], extra: Partial<StackContext>): StackContext => ({
    jurisdiction: route.jurisdiction,
    sources_checked: route.sources.filter((id) => indexed.has(id)),
    checked_levels: [...new Set(route.sources.filter((id) => indexed.has(id)).map((id) => LAYER_BUCKET(SOURCE_LAYER.get(id) ?? "")))],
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

  // Live discovery: ONE restricted /search for official pages we have not indexed yet. Only with a key; never fatal.
  let discovered: DiscoveredItem[] = [];
  if (process.env.TAVILY_API_KEY) {
    const label = discoverLabel(input, route.place);
    const start = now();
    emit({ type: "stage_start", stage: "discover", label, t: start });
    try {
      const registryDomains = domainsFor(route.sources);
      const params: SearchParams = {
        query: discoverQuery(input, route.place),
        topic: "general",
        search_depth: "basic",
        max_results: 8,
        include_domains: [...new Set([...registryDomains, "ca.gov"])],
      };
      const r = await withBudget(budget, "search(discover)", 1, () => (deps.officialSearch ?? tavilySearch)(params));
      if (!r.ok) emit({ type: "error", message: `official-site search skipped: ${r.reason === "run_cap" ? "run credit cap reached" : "daily credit cap reached"}`, t: now() });
      else if (!r.value.ok) emit({ type: "error", message: `official-site search failed: ${r.value.error}`, t: now() });
      else {
        const cited = citedUrls(first);
        for (const n of news) cited.add(normUrl(n.url));
        discovered = filterDiscovered(r.value.results ?? [], registryDomains, cited);
        for (const d of discovered) emit({ type: "url", stage: "discover", url: d.url, ok: true, t: now() });
      }
    } catch (e) {
      emit({ type: "error", message: `official-site search failed: ${e instanceof Error ? e.message : String(e)}`, t: now() });
      discovered = [];
    }
    emit({ type: "stage_done", stage: "discover", label, count: discovered.length, ms: now() - start, t: now() });
  }

  const m = meter();
  emit({ type: "meter", meter: m, t: now() });
  const stacked2 = deps.stack(
    input,
    programs,
    ctx(programs, {
      new_for_you: news,
      meter: m,
      counts: { agencies: route.sources.length, pages_read: pagesOf(programs) + rc.pages_read, pages_failed: rc.pages_failed },
    }),
  );
  // Discovered pages are links only: never in the stack, never in any total.
  const final: Report = { ...stacked2, discovered };
  emit({ type: "report", report: final, final: true, t: now() });

  // Live finder, AFTER the answer is on screen: Tavily search + extract + Claude on official pages the index lacks.
  // Only with both keys. Adds verified programs in a SECOND final report; any failure or timeout adds nothing.
  if (!deps.liveFind || !process.env.TAVILY_API_KEY || !process.env.ANTHROPIC_API_KEY) return final;
  const start = now();
  let open = true;
  emit({ type: "stage_start", stage: "livefind", label: LIVEFIND_LABEL, t: start });
  let second: Report | null = null;
  try {
    const res = await within(
      deps.liveFind(input, { city: route.place.city, county: route.place.county }, domainsFor(route.sources), budget, {
        onUrl: (url, ok) => {
          if (open) emit({ type: "url", stage: "livefind", url, ok, t: now() });
        },
      }, { known: knownPrograms(final) }),
      deps.liveFindTimeoutMs ?? LIVEFIND_STAGE_MS,
    );
    if (res) {
      const m2 = meter();
      second = withLivePrograms(input, final, programs, res.programs, (all) =>
        deps.stack(
          input,
          all,
          ctx(all, {
            new_for_you: news,
            meter: m2,
            counts: { agencies: route.sources.length, pages_read: pagesOf(all) + rc.pages_read, pages_failed: rc.pages_failed },
          }),
        ),
      );
    }
  } catch {
    second = null;
  }
  open = false;
  const added = second ? second.stack.filter((s) => s.program.recheck?.note === LIVEFIND_NOTE).length : 0;
  emit({ type: "stage_done", stage: "livefind", label: LIVEFIND_LABEL, count: added, ms: now() - start, t: now() });
  if (!second) return final;
  emit({ type: "report", report: second, final: true, t: now() });
  return second;
}
