// Lane B. "What's new" watch (PRD §1a, §7a): registry-refresh diff (data/changes.json) + ONE restricted /search
// over this ZIP's official source domains for the last month. Output: ChangeItem[] for Report.new_for_you.
// Drop-in for lib/pipeline.ts `defaultDeps.news` (replaces seedNews). Never throws.
// Note: Tavily topic "news" returns nothing for .gov domains (checked 2026-12-12), so we use topic "general" + time_range "month".
import changesJson from "../data/changes.json";
import type { Budget } from "./budget";
import { withBudget } from "./budget";
import type { ChangeItem, Goal, RunInput } from "./types";
import { domainsFor, isDocument, isLocaleCopy, placeFor, sourceById } from "./registry";
import { hostOf, search, type SearchHit } from "./tavily";

type StoredChange = ChangeItem & { only_zip3?: string[]; only_property_type?: RunInput["property_type"][] };
const STORED = (changesJson as unknown as { refreshed_at: string; items: StoredChange[] }).items;
export const changesRefreshedAt = (changesJson as unknown as { refreshed_at: string }).refreshed_at;

// Always watched, whatever the ZIP: where statewide programs announce openings, closures and Phase 2s.
const ALWAYS_WATCH = ["energy.ca.gov", "cpuc.ca.gov", "techcleanca.com"];
const MAX_ITEMS = 6;

const GOAL_WORDS: Record<Goal, { query: string; re: RegExp }> = {
  heat_pump: { query: "heat pump", re: /heat pump|electrif|hvac|water heater|furnace|go zero/i },
  ev: { query: "electric vehicle charger", re: /electric vehicle|\bEVs?\b|charger|charging|clean cars?/i },
  smb_efficiency: { query: "home energy efficiency appliance rebate", re: /efficien|induction|insulat|water heater|panel|appliance/i },
  solar_battery: { query: "solar battery storage", re: /solar|batter(y|ies)|storage|\bSGIP\b/i },
};

// First match wins. Each kind needs a real change signal in the text, or the hit is dropped.
const KINDS: { kind: ChangeItem["kind"]; re: RegExp }[] = [
  { kind: "closed", re: /fully (reserved|subscribed|allocated)|no longer (accepting|available)|(program|portal|applications?) (is |are |has |have )?(now )?closed|funds? (are |have been )?exhausted/i },
  { kind: "waitlisted", re: /wait ?-?list/i },
  { kind: "upcoming", re: /coming soon|announced at a later date|will (open|launch|begin|be available)|request for proposals|\bRFP\b|pre-bid/i },
  { kind: "reopened", re: /re-?open(ed|s|ing)?|phase (2|ii)\b[^.]{0,80}\bopen|now (open|accepting)/i },
  { kind: "new_program", re: /new [^.]{0,40}(incentives?|rebates?|programs?)|(are|is) now available|now available|launch(ed|es)/i },
  { kind: "amount_changed", re: /(increase[sd]?|additional|more) [^.]{0,40}(incentives?|funding|rebates?|\$)/i },
];

// Regional programs named in a title: a hit for another region is not "new for you".
const REGIONS: { re: RegExp; counties: string[] }[] = [
  { re: /san fernando valley|aliso canyon|los angeles|\bLADWP\b/i, counties: ["Los Angeles"] },
  { re: /bay area|san francisco|silicon valley/i, counties: ["Alameda", "Contra Costa", "Marin", "Napa", "San Francisco", "San Mateo", "Santa Clara", "Solano", "Sonoma"] },
  { re: /sacramento|\bSMUD\b/i, counties: ["Sacramento"] },
  { re: /san diego|\bSDG&E\b/i, counties: ["San Diego"] },
  { re: /orange county|anaheim|irvine/i, counties: ["Orange"] },
  { re: /inland empire|riverside|san bernardino/i, counties: ["Riverside", "San Bernardino"] },
  { re: /central valley|san joaquin|fresno/i, counties: ["San Joaquin", "Stanislaus", "Merced", "Madera", "Fresno", "Kings", "Tulare", "Kern"] },
];

const MONTHS = "January|February|March|April|May|June|July|August|September|October|November|December";
const DATE_RE = new RegExp(`\\b(${MONTHS}) (\\d{1,2}), (20\\d\\d)\\b`);

function isoDate(d: string | undefined): string | null {
  if (!d) return null;
  const t = Date.parse(d);
  return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : null;
}

function dateFrom(text: string): string | null {
  const m = text.match(DATE_RE);
  return m ? isoDate(`${m[1]} ${m[2]}, ${m[3]} 12:00 UTC`) : null;
}

/** The sentence (verbatim from the snippet) that carries the change signal. */
function quoteFor(text: string, re: RegExp): string | undefined {
  const flat = text.replace(/\s+/g, " ").replace(/#+ /g, "").replace(/^Title: /, "");
  const sentences = flat.split(/(?<=[.!?])\s+/);
  const s = sentences.find((x) => re.test(x));
  if (!s) return undefined;
  const q = s.trim();
  return q.length > 240 ? q.slice(0, 237).replace(/\s+\S*$/, "") + "…" : q;
}

/** Turn one search hit into a ChangeItem, or null when it isn't a real, relevant, recent change. */
export function classifyHit(hit: SearchHit, input: Pick<RunInput, "goal" | "zip">, sources: string[], now = new Date()): ChangeItem | null {
  const text = `${hit.title}. ${hit.content}`;
  if (!GOAL_WORDS[input.goal].re.test(text)) return null;
  const county = placeFor(input.zip).county;
  const region = REGIONS.find((r) => r.re.test(hit.title));
  if (region && !(county && region.counties.includes(county))) return null;
  const k = KINDS.find((x) => x.re.test(text));
  if (!k) return null;
  const date = isoDate(hit.published_date) ?? dateFrom(text);
  // Recent and dated only: an undated hit may be an old press release recrawled this month, so it never shows as "new".
  if (!date || now.getTime() - Date.parse(date) > 120 * 86_400_000) return null;
  const host = hostOf(hit.url);
  const sid =
    sources.find((id) => {
      const d = sourceById(id)?.domain;
      return d && (host === d || host.endsWith("." + d));
    }) ?? "";
  return {
    source_id: sid,
    kind: k.kind,
    title: hit.title.replace(/^TECH Public Reporting\s+/, "").trim(),
    url: hit.url,
    date,
    first_seen: now.toISOString(),
    goals: [input.goal],
    ...(quoteFor(hit.content, k.re) ? { quote: quoteFor(hit.content, k.re) } : {}),
  };
}

/** Registry-diff items for this ZIP's sources, goal and profile. 0 credits. */
export function storedChanges(input: RunInput, sources: string[]): ChangeItem[] {
  const src = new Set(sources);
  return STORED.filter(
    (c) =>
      src.has(c.source_id) &&
      c.goals.includes(input.goal) &&
      (!c.only_zip3 || c.only_zip3.includes(input.zip.slice(0, 3))) &&
      (!c.only_property_type || c.only_property_type.includes(input.property_type)),
  ).map(({ only_zip3: _z, only_property_type: _p, ...c }) => c);
}

export function watchQuery(goal: Goal): string {
  return `${GOAL_WORDS[goal].query} rebate incentive program now open, reopened, new, coming soon, waitlist or fully reserved`;
}

export function watchDomains(sources: string[]): string[] {
  // Federal domains (irs.gov, energy.gov) are national news, not this ZIP's: leave them out.
  const local = domainsFor(sources).filter((d) => !["irs.gov", "energy.gov", "rd.usda.gov"].includes(d));
  return [...new Set([...ALWAYS_WATCH, ...local])];
}

/** Trace rail shows web pages only: translated copies (/es/, /zh-hant/...) and PDFs / Office files are left out
 *  of the trace. They are still classified, so a real announcement in a PDF can still reach "New for you". */
export const showInTrace = (url: string): boolean => !isLocaleCopy(url) && !isDocument(url);

/** What the live news search did, for the trace rail (PRD must-have: the trace streams the restricted /search). */
export interface NewsTrace {
  /** Called once per page the search returned (ok=true), in result order. */
  onUrl?(url: string, ok: boolean): void;
  /** Called when the search was skipped (budget) or failed. The run continues with stored items. */
  onError?(message: string): void;
}

/** Live restricted search: 1 basic /search (1 credit) through the run's budget. */
export async function liveChanges(
  input: RunInput,
  sources: string[],
  budget: Budget,
  trace?: NewsTrace,
): Promise<{ items: ChangeItem[]; hits: string[]; domains: string[]; error?: string }> {
  const domains = watchDomains(sources);
  const replaying = process.env.TAVILY_FIXTURES === "replay";
  if (!process.env.TAVILY_API_KEY && !replaying) return { items: [], hits: [], domains };
  const params = {
    query: watchQuery(input.goal),
    topic: "general" as const,
    time_range: "month" as const,
    include_domains: domains,
    max_results: 10,
    search_depth: "basic" as const,
  };
  const fail = (error: string) => {
    trace?.onError?.(error);
    return { items: [], hits: [], domains, error };
  };
  const r = await withBudget(budget, "search", 1, () => search(params));
  if (!r.ok) return fail(`news search skipped: ${r.reason === "run_cap" ? "run credit cap reached" : "daily credit cap reached"}`);
  const res = r.value;
  if (!res.ok) return fail(`news search failed: ${res.error}`);
  const hits = res.results.map((h) => h.url);
  for (const u of hits.filter(showInTrace)) trace?.onUrl?.(u, true);
  const items = res.results.map((h) => classifyHit(h, input, sources)).filter((x): x is ChangeItem => x !== null);
  return { items, hits, domains };
}

/** Pipeline dep: stored registry changes first, then live finds not already known.
 *  Optional `trace` reports the live search to the trace rail; without it the behaviour is unchanged. */
export async function news(input: RunInput, sources: string[], budget: Budget, trace?: NewsTrace): Promise<ChangeItem[]> {
  const stored = storedChanges(input, sources);
  let live: ChangeItem[] = [];
  try {
    live = (await liveChanges(input, sources, budget, trace)).items;
  } catch (e) {
    trace?.onError?.(`news search failed: ${e instanceof Error ? e.message : String(e)}`);
    live = []; // never kill the run
  }
  const seen = new Set(stored.map((c) => c.url));
  const out = [...stored];
  for (const c of live) {
    if (seen.has(c.url)) continue;
    seen.add(c.url);
    out.push(c);
  }
  return out.slice(0, MAX_ITEMS);
}
