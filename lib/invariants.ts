// Lane A guardrails. Invariants that must hold on ANY report, however wide the search gets.
// Pure: no network, no clock. Hard violations fail; "warn:" violations are advisory only.
import type { AgencyLevel, Program, Report } from "./types";
import registry from "../data/ca-sources.json";

export interface InvariantResult {
  ok: boolean; // false when any hard (non-"warn:") violation exists
  violations: string[]; // hard ones plain, advisory ones prefixed "warn:"
}

type Bucket = keyof Report["by_level"];
const BUCKETS: Bucket[] = ["federal", "state", "county", "city", "utility_air"];

const LEVEL_TO_BUCKET: Record<AgencyLevel, Bucket> = {
  federal: "federal",
  state: "state",
  regulator: "state",
  county: "county",
  city: "city",
  utility: "utility_air",
  cca: "utility_air",
  air_district: "utility_air",
  program_administrator: "utility_air",
};

// Registry "layer" values -> report bucket (utility_iou/utility_muni are registry-only layers).
const LAYER_TO_BUCKET: Record<string, Bucket> = {
  federal: "federal",
  regulator: "state",
  state: "state",
  county: "county",
  city: "city",
  program_administrator: "utility_air",
  utility_iou: "utility_air",
  utility_muni: "utility_air",
  utility: "utility_air",
  cca: "utility_air",
  air_district: "utility_air",
};

type Source = { id: string; domain?: string; layer?: string };
const SOURCES: Source[] = (registry as unknown as { sources: Source[] }).sources ?? [];
export const REGISTRY_DOMAINS: string[] = [...new Set(SOURCES.map((s) => s.domain).filter((d): d is string => !!d))];

export const HERO_MAX = 50_000;

export function isOfficialUrl(url: string, registryDomains: string[] = REGISTRY_DOMAINS): boolean {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  const host = u.hostname.toLowerCase();
  if (host.endsWith(".gov") || host.endsWith(".ca.gov") || host.endsWith(".ca.us")) return true;
  return registryDomains.some((d) => host === d || host.endsWith(`.${d}`));
}

export function normUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}

export function normName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

const money = (n: number) => Math.round(n * 100) / 100;

function amountEvidence(p: Program) {
  return p.evidence.filter((e) => e.field === "amount");
}

export function checkReport(report: Report): InvariantResult {
  const v: string[] = [];
  const warn = (s: string) => v.push(`warn: ${s}`);
  const input = report.input;
  const stack = report.stack ?? [];
  const excluded = report.excluded ?? [];

  // 1. Total is the sum of the stack; no negatives.
  const sum = money(stack.reduce((a, s) => a + s.value, 0));
  if (money(report.total) !== sum) v.push(`total ${report.total} != sum of stack values ${sum}`);
  if (report.total < 0) v.push(`total is negative (${report.total})`);
  for (const s of stack) if (!(s.value >= 0)) v.push(`stack value for ${s.program.program_id} is negative or not a number (${s.value})`);
  for (const b of BUCKETS) {
    const lv = report.by_level?.[b];
    if (lv && lv.total < 0) v.push(`by_level.${b}.total is negative (${lv.total})`);
  }
  // by_level totals must add up to the hero total (no level can carry money the stack does not).
  if (report.by_level) {
    const levelSum = money(BUCKETS.reduce((a, b) => a + (report.by_level[b]?.total ?? 0), 0));
    if (levelSum !== money(report.total)) v.push(`by_level totals sum to ${levelSum}, hero total is ${report.total}`);
  }

  // 2. Every stacked program fits this run and is backed by a verified amount quote.
  for (const { program: p } of stack) {
    const id = p.program_id;
    if (p.goal !== input.goal) v.push(`stacked ${id}: goal ${p.goal} != input goal ${input.goal}`);
    if (!p.eligibility?.applicant?.includes(input.applicant)) v.push(`stacked ${id}: applicant ${input.applicant} not eligible`);
    if (!p.eligibility?.property_type?.includes(input.property_type)) v.push(`stacked ${id}: property_type ${input.property_type} not eligible`);
    if (p.status !== "open") v.push(`stacked ${id}: status is ${p.status}, not open`);
    const ok = amountEvidence(p).some((e) => e.verified === true && !!e.url && !!e.quote && e.quote.trim().length > 0);
    if (!ok) v.push(`stacked ${id}: no verified amount evidence with url + quote`);
    if (p.amount === null) v.push(`stacked ${id}: amount is null`);
    // 3. Tier.
    if (input.tier === "standard" && p.eligibility?.income_qualified_only) v.push(`stacked ${id}: income-qualified-only program counted for a standard-tier run`);
  }

  // 4. No duplicates in the stack.
  for (let i = 0; i < stack.length; i++)
    for (let j = i + 1; j < stack.length; j++) {
      const a = stack[i].program;
      const b = stack[j].program;
      if (a.program_id === b.program_id) {
        v.push(`duplicate in stack: program_id ${a.program_id} appears twice`);
        continue;
      }
      if (normName(a.agency) === normName(b.agency) && normName(a.name) === normName(b.name)) {
        v.push(`duplicate in stack: ${a.program_id} and ${b.program_id} share agency + name "${a.name}"`);
        continue;
      }
      const sameUrl = amountEvidence(a).some((ea) =>
        amountEvidence(b).some((eb) => !!ea.url && normUrl(ea.url) === normUrl(eb.url)),
      );
      if (sameUrl && stack[i].value === stack[j].value)
        v.push(`duplicate in stack: ${a.program_id} and ${b.program_id} cite the same amount page with the same value ${stack[i].value}`);
    }

  // 5. Discovered pages: official https links only, never counted.
  const discovered = (report as Report & { discovered?: { url: string }[] }).discovered;
  if (discovered !== undefined) {
    if (!Array.isArray(discovered)) v.push("discovered is present but not an array");
    else {
      const stackedUrls = new Set(stack.flatMap((s) => s.program.evidence.map((e) => normUrl(e.url))));
      const stackedIds = new Set(stack.map((s) => s.program.program_id));
      for (const d of discovered) {
        const url = d?.url ?? "";
        if (!isOfficialUrl(url)) v.push(`discovered ${url || "(no url)"}: not an https URL on an official domain`);
        if (stackedUrls.has(normUrl(url))) v.push(`discovered ${url}: same page as a stacked program (counted twice)`);
        const did = (d as { program_id?: string }).program_id;
        if (did && stackedIds.has(did)) v.push(`discovered ${url}: program ${did} is also stacked`);
      }
    }
  }

  // 6. Levels marked checked need a reason (warn only).
  const reasons = new Set<Bucket>();
  for (const s of stack) if (s.program.goal === input.goal) reasons.add(LEVEL_TO_BUCKET[s.program.level]);
  for (const e of excluded) if (e.program.goal === input.goal) reasons.add(LEVEL_TO_BUCKET[e.program.level]);
  for (const id of report.sources_checked ?? []) {
    const src = SOURCES.find((s) => s.id === id);
    const b = src?.layer ? LAYER_TO_BUCKET[src.layer] : undefined;
    if (b) reasons.add(b);
  }
  for (const b of BUCKETS)
    if (report.by_level?.[b]?.checked && !reasons.has(b))
      warn(`level ${b} marked checked but no ${input.goal} program and no sources_checked entry in that level`);

  // 7. Hero sanity (warn only).
  if (report.total > HERO_MAX) warn(`total ${report.total} exceeds ${HERO_MAX} for a single upgrade`);

  return { ok: !v.some((x) => !x.startsWith("warn:")), violations: v };
}

export function hardViolations(r: InvariantResult): string[] {
  return r.violations.filter((x) => !x.startsWith("warn:"));
}
