// Lane C. Fact extraction: official page markdown -> Program[] with verbatim quotes (claude-sonnet-5-5, structured output).
// The model only reads and quotes. quoteCheck() then verifies every quote against the page text.
// "server-only" is deliberately not imported so scripts/build-index.ts can load this file directly; never import it from a client component.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { FACTS_SYSTEM, factsUserMessage } from "../prompts/facts";
import type { AgencyLevel, Applicant, Evidence, ExtractedPage, Goal, Program, PropertyType } from "./types";

export const FACTS_MODEL = "claude-sonnet-5-5";
const TIMEOUT_MS = Number(process.env.FACTS_TIMEOUT_MS ?? 90_000);

// Flat schema with sentinels ("", 0, "none", "unknown") instead of nullable unions: stays inside the grammar limits.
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
type Raw = z.infer<typeof RawProgram>;

let client: Anthropic | null = null;
const anthropic = () => (client ??= new Anthropic({ timeout: TIMEOUT_MS, maxRetries: 1 }));

const isoDate = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() : null);
const opt = (s: string) => (s.trim() ? s.trim() : undefined);

/** Maps the model's flat record onto the shared Program contract (lib/types.ts). */
export function toProgram(r: Raw, indexedAt?: string): Program {
  const evidence: Evidence[] = r.evidence.map((e) => ({ field: e.field.trim().toLowerCase(), quote: e.quote, url: e.url.trim(), verified: false }));
  // Ruling RS-4 (Ed, 2026-12-12): "until funding is expended" with no closure notice counts as open, but only on the
  // agency's OWN page. A page describing another agency's program (e.g. SCE's undated TECH factsheet) stays unknown.
  let status = r.status;
  const fundingOnly = (q: string) => /funding (is )?expended|funding lasts|first[- ]come/i.test(q) && !/accepting|now available|portal|apply now|open/i.test(q);
  const statusQuotes = evidence.filter((e) => e.field === "status");
  if (status === "open" && r.administered_by.trim() && statusQuotes.length > 0 && statusQuotes.every((e) => fundingOnly(e.quote))) status = "unknown";
  return {
    program_id: r.program_id.trim().toLowerCase(),
    name: r.name.trim(),
    agency: r.agency.trim(),
    level: r.level as AgencyLevel,
    administered_by: opt(r.administered_by),
    goal: r.goal as Goal,
    amount:
      r.amount_type === "none" || !(r.amount_value > 0)
        ? null
        : { type: r.amount_type, value: r.amount_value, unit: opt(r.amount_unit), cap: r.amount_cap > 0 ? r.amount_cap : undefined },
    eligibility: {
      applicant: (r.applicants.length ? r.applicants : ["property_owner"]) as Applicant[],
      property_type: r.property_types as PropertyType[],
      income_qualified_only: r.income_qualified_only,
    },
    status,
    status_as_of: isoDate(r.status_as_of),
    deadline: isoDate(r.deadline),
    requires_preapproval: r.requires_preapproval,
    contractor: {
      required: r.contractor_required,
      training_required: r.contractor_training_required || undefined,
      finder_url: opt(r.contractor_finder_url),
    },
    funding: r.funding_published
      ? { published: true, total: r.funding_total || undefined, remaining: r.funding_remaining || undefined }
      : { published: false },
    application: { who_submits: r.who_submits, portal_url: opt(r.portal_url), documents: r.documents, window: opt(r.window) },
    cannot_combine_with: r.cannot_combine_with,
    evidence,
    ...(r.notes.trim() ? { notes: r.notes.trim() } : {}),
    ...(r.area_limited && !/service (area|territory)|all customers|city-wide|citywide/i.test(r.area) ? { area: r.area.trim() || "part of this agency's area only" } : {}),
    ...(indexedAt ? { indexed_at: indexedAt } : {}),
  } as Program;
}

/** Groups pages by site so one call sees all of one agency's pages (facts for one program are often split across pages). */
export function groupBySite(pages: ExtractedPage[], maxChars = 120_000): ExtractedPage[][] {
  const groups = new Map<string, ExtractedPage[]>();
  for (const p of pages) {
    let host = p.url;
    try {
      host = new URL(p.url).hostname.replace(/^www\./, "");
    } catch {}
    const g = groups.get(host) ?? [];
    g.push(p);
    groups.set(host, g);
  }
  // split any group that is too big for one call
  const out: ExtractedPage[][] = [];
  for (const g of groups.values()) {
    let cur: ExtractedPage[] = [];
    let size = 0;
    for (const p of g) {
      if (cur.length && size + p.markdown.length > maxChars) {
        out.push(cur);
        cur = [];
        size = 0;
      }
      cur.push(p);
      size += p.markdown.length;
    }
    if (cur.length) out.push(cur);
  }
  return out;
}

/** One Sonnet call over a group of pages. Throws on API failure; the caller turns that into an error event. */
export async function factsForGroup(pages: ExtractedPage[], goals: Goal[], opts: { today?: string; indexedAt?: string } = {}): Promise<Program[]> {
  const today = opts.today ?? new Date().toISOString().slice(0, 10);
  const pagesForModel = pages.map((p) => ({ url: p.url, markdown: p.markdown.slice(0, 60_000) }));
  let maxTokens = 16_000;
  for (let attempt = 0; attempt < 2; attempt++) {
    const res = await anthropic().messages.parse({
      model: FACTS_MODEL,
      max_tokens: maxTokens,
      system: [{ type: "text", text: FACTS_SYSTEM, cache_control: { type: "ephemeral" } }],
      messages: [{ role: "user", content: factsUserMessage(pagesForModel, goals, today) }],
      output_config: { format: zodOutputFormat(Out) },
    });
    if (res.stop_reason === "max_tokens") {
      maxTokens = 48_000;
      continue;
    }
    const parsed = res.parsed_output;
    if (!parsed) throw new Error("facts: no structured output");
    return parsed.programs.map((r) => toProgram(r, opts.indexedAt));
  }
  throw new Error("facts: output truncated twice");
}

/** Merges records that share a program_id: first non-empty value wins, evidence is unioned. */
export function mergePrograms(programs: Program[]): Program[] {
  const byId = new Map<string, Program>();
  for (const p of programs) {
    const prev = byId.get(p.program_id);
    if (!prev) {
      byId.set(p.program_id, p);
      continue;
    }
    const seen = new Set(prev.evidence.map((e) => `${e.field}|${e.url}|${e.quote}`));
    byId.set(p.program_id, {
      ...prev,
      amount: prev.amount ?? p.amount,
      status: prev.status !== "unknown" ? prev.status : p.status,
      status_as_of: prev.status_as_of ?? p.status_as_of,
      deadline: prev.deadline ?? p.deadline,
      contractor: prev.contractor.required !== "unknown" ? prev.contractor : p.contractor,
      application: prev.application.who_submits !== "unknown" ? prev.application : p.application,
      funding: prev.funding?.published ? prev.funding : p.funding,
      cannot_combine_with: [...new Set([...prev.cannot_combine_with, ...p.cannot_combine_with])],
      evidence: [...prev.evidence, ...p.evidence.filter((e) => !seen.has(`${e.field}|${e.url}|${e.quote}`))],
    });
  }
  return [...byId.values()];
}

/**
 * All pages -> Program[] (unchecked; run quoteCheck() next). One parallel call per site.
 * A failed call is reported through onError and the other sites still return.
 */
export async function extractFacts(
  pages: ExtractedPage[],
  goals: Goal[],
  opts: { today?: string; indexedAt?: string; onError?: (msg: string) => void } = {},
): Promise<Program[]> {
  const groups = groupBySite(pages.filter((p) => p.markdown.trim().length > 0));
  const settled = await Promise.allSettled(groups.map((g) => factsForGroup(g, goals, opts)));
  const all: Program[] = [];
  settled.forEach((s, i) => {
    if (s.status === "fulfilled") all.push(...s.value);
    else opts.onError?.(`Could not read facts from ${groups[i].map((p) => p.url).join(", ")}: ${s.reason instanceof Error ? s.reason.message : String(s.reason)}`);
  });
  return mergePrograms(all);
}
