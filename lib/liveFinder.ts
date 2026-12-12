// Lane C (live finder). One call: Tavily /search -> /extract -> Claude (Haiku, structured output) -> quoteCheck.
// Finds programs that are NOT in the index yet, in real time, from official pages only.
// Never throws: any failure or the deadline returns whatever was gathered so far.
// "server-only" is deliberately not imported so node:test can load this file directly; never import it from a client component.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { FACTS_SYSTEM, factsUserMessage } from "../prompts/facts";
import { toProgram } from "./facts";
import { quoteCheck } from "./quoteCheck";
import { SOURCES, levelOf } from "./registry";
import { withBudget, type Budget } from "./budget";
import * as tavily from "./tavily";
import type { AgencyLevel, ExtractedPage, Goal, Program, RunInput } from "./types";

export const LIVE_MODEL = "claude-haiku-5-5";
const DEFAULT_TIMEOUT_MS = 10_000; // hard overall cap (Kevin guardrail 3)
const EXTRACT_TIMEOUT_MS = 8_000;
const MAX_EXTRACT = 3;
const PAGE_CHARS = 6_000; // per page sent to the model: keeps Haiku inside the budget (4 x 8k chars still timed out live)

export type LiveProgram = Program & { source_id: string };
export interface LiveCandidate {
  title: string;
  url: string;
  snippet: string;
  domain: string;
}
export interface LiveResult {
  programs: LiveProgram[];
  pages: { url: string; markdown: string }[];
  candidates: LiveCandidate[];
}
export interface LiveTrace {
  onUrl(url: string, ok: boolean): void;
  onStage?(label: string): void;
}
/** Injectable for tests; defaults call Tavily (lib/tavily.ts) and Claude. */
export interface LiveDeps {
  search: typeof tavily.search;
  extract: typeof tavily.extract;
  facts: (pages: ExtractedPage[], goal: Goal, signal: AbortSignal) => Promise<Program[]>;
}

/** A program already in the index / registry result: a live hit matching it is not "new". */
export interface KnownProgram {
  program_id: string;
  agency: string;
  name: string;
  urls: string[];
}

export const GOAL_WORDS: Record<Goal, string> = {
  heat_pump: "heat pump",
  ev: "electric vehicle EV charger",
  solar_battery: "solar battery storage",
  smb_efficiency: "home energy efficiency appliance",
};

// Mirrors lib/facts.ts RawProgram (not exported there) so toProgram() accepts the parsed records unchanged.
const LEVELS = ["city", "county", "utility", "cca", "air_district", "program_administrator", "regulator", "state", "federal"] as const;
const GOALS = ["heat_pump", "ev", "smb_efficiency", "solar_battery"] as const;
const RawProgram = z.object({
  program_id: z.string(),
  name: z.string(),
  agency: z.string(),
  level: z.enum(LEVELS),
  administered_by: z.string(),
  goal: z.enum(GOALS),
  amount_type: z.enum(["fixed", "per_unit", "percent_cost", "up_to", "none"]),
  amount_value: z.number(),
  amount_unit: z.string(),
  amount_cap: z.number(),
  applicants: z.array(z.enum(["property_owner", "business_owner"])),
  property_types: z.array(z.enum(["single_family", "multifamily", "commercial"])),
  income_qualified_only: z.boolean(),
  status: z.enum(["open", "waitlisted", "closed", "unknown"]),
  status_as_of: z.string(),
  deadline: z.string(),
  requires_preapproval: z.boolean(),
  contractor_required: z.enum(["approved_list", "licensed_any", "self_install_ok", "unknown"]),
  contractor_training_required: z.boolean(),
  contractor_finder_url: z.string(),
  who_submits: z.enum(["contractor", "customer", "either", "unknown"]),
  portal_url: z.string(),
  documents: z.array(z.string()),
  window: z.string(),
  funding_published: z.boolean(),
  funding_total: z.number(),
  funding_remaining: z.number(),
  cannot_combine_with: z.array(z.string()),
  area_limited: z.boolean(),
  area: z.string(),
  notes: z.string(),
  evidence: z.array(z.object({ field: z.string(), quote: z.string(), url: z.string() })),
});
const Out = z.object({ programs: z.array(RawProgram) });

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ maxRetries: 0 }));

/** Default Claude step: Ed's facts prompt + schema, on Haiku for speed, no thinking. */
async function haikuFacts(pages: ExtractedPage[], goal: Goal, signal: AbortSignal): Promise<Program[]> {
  const today = new Date().toISOString().slice(0, 10);
  const res = await anthropic().messages.parse(
    {
      model: LIVE_MODEL,
      max_tokens: 3_000,
      system: [{ type: "text", text: FACTS_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [
        {
          role: "user",
          content:
            factsUserMessage(pages, [goal], today) +
            "\n\nRecord residential programs only (homeowners: single-family or multifamily). Skip business-only programs." +
            "\nTIERS: when a page lists a standard amount and an income-qualified amount (low-income, CARE/FERA, income-eligible) side by side, output TWO records: the standard one with income_qualified_only=false quoting the standard figure, and the income-qualified one with income_qualified_only=true (program_id suffix -income-qualified) quoting the income-qualified figure. Never put an income-qualified figure on a standard record.",
        },
      ],
      output_config: { format: zodOutputFormat(Out) },
    },
    { signal },
  );
  if (!res.parsed_output) return [];
  return res.parsed_output.programs.map((r) => toProgram(r));
}

export const defaultLiveDeps: LiveDeps = { search: tavily.search, extract: tavily.extract, facts: haikuFacts };

const hostOf = (u: string) => tavily.hostOf(u).toLowerCase();
const onDomain = (host: string, d: string) => {
  const dom = d.toLowerCase().replace(/^www\./, "");
  return host === dom || host.endsWith("." + dom);
};

/** Official = .gov / .ca.gov / .ca.us host, or a registry domain (or its subdomain). */
export function isOfficial(url: string, registryDomains: string[]): boolean {
  const host = hostOf(url);
  if (!host) return false;
  if (host.endsWith(".gov") || host.endsWith(".ca.us")) return true; // .ca.gov is a .gov
  return registryDomains.some((d) => onDomain(host, d));
}

const isPdf = (url: string) => {
  try {
    return /\.pdf$/i.test(new URL(url).pathname);
  } catch {
    return true;
  }
};
const canon = (u: string) => u.trim().replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/#.*$/, "").replace(/\/+$/, "").toLowerCase();

/** Search hits -> official, https, non-PDF, deduped candidates (order kept). */
export function filterCandidates(hits: { title?: string; url: string; content?: string }[], registryDomains: string[]): LiveCandidate[] {
  const seen = new Set<string>();
  const out: LiveCandidate[] = [];
  for (const h of hits) {
    if (!h?.url || !/^https:\/\//i.test(h.url) || isPdf(h.url) || !isOfficial(h.url, registryDomains)) continue;
    const key = canon(h.url);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title: h.title ?? "", url: h.url, snippet: (h.content ?? "").slice(0, 300), domain: hostOf(h.url) });
  }
  return out;
}

/** Registry layer for a domain, else a guess from the host name. */
export function levelForDomain(domain: string): { level: AgencyLevel; registry: boolean } {
  const src = SOURCES.find((s) => onDomain(domain, s.domain));
  if (src) return { level: levelOf(src.layer), registry: true };
  if (/(^|\.)ca\.gov$/.test(domain)) return { level: "state", registry: false };
  if (/county|cnty|^co\./.test(domain)) return { level: "county", registry: false };
  if (/cityof|^ci\.|city|\.ca\.us$/.test(domain)) return { level: "city", registry: false };
  if (/\.gov$/.test(domain)) return { level: "federal", registry: false };
  return { level: "utility", registry: false };
}

const IQ_WORDS = /income[- ]qualif|income[- ]eligib|low[- ]income|moderate[- ]income|\bcare\b|\bfera\b|\besa\b|income[- ]based|qualifying income/i;
/** Normalized agency+name key used for dedupe. */
const nameKey = (agency: string, name: string) => `${agency}|${name}`.toLowerCase().replace(/[^a-z0-9|]+/g, " ").replace(/\s+/g, " ").trim();

const residential = (p: Program) => {
  const pt = p.eligibility.property_type;
  const ap = p.eligibility.applicant;
  return (pt.length === 0 || pt.some((t) => t !== "commercial")) && (ap.length === 0 || ap.includes("property_owner"));
};

/** Settles to `undefined` when the deadline fires first; never rejects. */
function race<T>(p: Promise<T>, signal: AbortSignal): Promise<T | undefined> {
  if (signal.aborted) return Promise.resolve(undefined);
  return new Promise((resolve) => {
    const onAbort = () => resolve(undefined);
    signal.addEventListener("abort", onAbort, { once: true });
    p.then(
      (v) => {
        signal.removeEventListener("abort", onAbort);
        resolve(v);
      },
      () => {
        signal.removeEventListener("abort", onAbort);
        resolve(undefined);
      },
    );
  });
}

export async function findLivePrograms(
  input: RunInput,
  place: { city?: string; county?: string },
  registryDomains: string[],
  budget: Budget,
  trace?: LiveTrace,
  opts?: { timeoutMs?: number; deps?: Partial<LiveDeps>; known?: KnownProgram[] },
): Promise<LiveResult> {
  const result: LiveResult = { programs: [], pages: [], candidates: [] };
  const deps: LiveDeps = { ...defaultLiveDeps, ...opts?.deps };
  // No keys -> no network at all (only the default deps need keys; injected test deps do not).
  if (!opts?.deps?.search && !process.env.TAVILY_API_KEY && process.env.TAVILY_FIXTURES !== "replay") return result;
  const claudeReady = !!opts?.deps?.facts || !!process.env.ANTHROPIC_API_KEY;
  if (!claudeReady) return result; // without Claude the pages cannot become programs; do not spend Tavily credits

  const timeoutMs = Math.min(opts?.timeoutMs ?? DEFAULT_TIMEOUT_MS, DEFAULT_TIMEOUT_MS);
  const known = opts?.known ?? [];
  const knownUrls = new Set(known.flatMap((k) => k.urls.map(canon)));
  const knownNames = new Set(known.map((k) => nameKey(k.agency, k.name)));
  const knownIds = new Set(known.map((k) => k.program_id.toLowerCase()));
  const started = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeoutMs);
  const left = () => timeoutMs - (Date.now() - started);
  const stage = (s: string) => {
    try {
      trace?.onStage?.(s);
    } catch {}
  };
  const urlEvt = (u: string, ok: boolean) => {
    try {
      trace?.onUrl(u, ok);
    } catch {}
  };

  try {
    // 1. ONE search
    const where = place.city || (place.county ? `${place.county} County` : "") || input.zip;
    const query = `${where} California residential ${GOAL_WORDS[input.goal]} rebate incentive program`;
    stage(`Searching official sites for ${GOAL_WORDS[input.goal]} programs in ${where}`);
    const include = [...new Set([...registryDomains, "ca.gov", "ca.us"])].slice(0, 300);
    const sp: tavily.SearchParams = { query, search_depth: "basic", max_results: 8, include_domains: include };
    const s = await race(
      withBudget(budget, "search", tavily.estimate.search(sp), () => deps.search(sp, Math.max(1, Math.min(left(), 10_000)))),
      ac.signal,
    );
    if (!s || !s.ok || !s.value.ok) return result;
    // Registry domains first (known program owners), then other official hosts, each in Tavily's order.
    const all = filterCandidates(s.value.results ?? [], registryDomains);
    const reg = (c: LiveCandidate) => registryDomains.some((d) => onDomain(c.domain, d));
    result.candidates = [...all.filter(reg), ...all.filter((c) => !reg(c))];
    if (result.candidates.length === 0 || ac.signal.aborted) return result;

    // 2. ONE extract batch on the top <= 3 candidates not already cited by a known program
    const urls = result.candidates.filter((c) => !knownUrls.has(canon(c.url))).slice(0, MAX_EXTRACT).map((c) => c.url);
    if (urls.length === 0) return result;
    stage(`Reading ${urls.length} official page${urls.length === 1 ? "" : "s"}`);
    const extractMs = Math.min(EXTRACT_TIMEOUT_MS, left() - 2_500); // leave Claude time inside the overall cap
    if (extractMs < 1_000) return result;
    const ep: tavily.ExtractParams = { urls, extract_depth: "basic", format: "markdown" };
    const e = await race(
      withBudget(budget, "extract", tavily.estimate.extract(urls.length, "basic"), () => deps.extract(ep, extractMs)),
      ac.signal,
    );
    if (!e || !e.ok || !e.value.ok) {
      for (const u of urls) urlEvt(u, false);
      return result;
    }
    const got = new Map((e.value.results ?? []).filter((r) => r?.raw_content?.trim()).map((r) => [canon(r.url), r]));
    for (const u of urls) {
      const r = got.get(canon(u));
      urlEvt(u, !!r);
      if (r) result.pages.push({ url: u, markdown: r.raw_content });
    }
    if (result.pages.length === 0 || ac.signal.aborted) return result;

    // 3. Claude reads + quotes
    stage("Reading the program terms");
    const pagesForModel: ExtractedPage[] = result.pages.map((p) => ({ url: p.url, markdown: p.markdown.slice(0, PAGE_CHARS) }));
    const raw = await race(deps.facts(pagesForModel, input.goal, ac.signal), ac.signal);
    if (!raw || raw.length === 0) return result;

    // 4. Quote check against the FULL page text; keep only verified amounts
    stage("Checking every quote against its page");
    const { programs: checked } = quoteCheck(raw, result.pages);
    const now = new Date().toISOString();
    const seen = new Set<string>();
    for (const p of checked) {
      if (p.goal !== input.goal || !residential(p) || !p.amount) continue;
      const amountEv = p.evidence.find((ev) => ev.field === "amount" && ev.verified);
      if (!amountEv) continue;
      // Tiers: an amount quote that names an income-qualified tier is never a standard program.
      const iq = p.eligibility.income_qualified_only || IQ_WORDS.test(amountEv.quote);
      // 5. Dedupe against each other and against known/indexed programs (source URL, agency+name, program_id).
      const key = nameKey(p.agency, p.name) + (iq ? "|iq" : "");
      if (seen.has(key)) continue;
      if (knownNames.has(nameKey(p.agency, p.name)) || knownIds.has(p.program_id) || p.evidence.some((ev) => knownUrls.has(canon(ev.url)))) continue;
      seen.add(key);
      const domain = hostOf(amountEv.url);
      const { level, registry } = levelForDomain(domain);
      const statusOk = p.status !== "unknown" && p.evidence.some((ev) => ev.field === "status" && ev.verified);
      result.programs.push({
        ...p,
        eligibility: { ...p.eligibility, income_qualified_only: iq },
        source_id: `live:${domain}`,
        level,
        ...(registry ? {} : { administered_by: domain }),
        status: statusOk ? p.status : "unknown",
        ...(statusOk ? { recheck: { at: now, result: "confirmed" as const, note: "Found live this run" } } : {}),
      });
    }
    return result;
  } catch {
    return result;
  } finally {
    clearTimeout(timer);
    ac.abort(); // cancels a still-running Claude request once we return
  }
}
