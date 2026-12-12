// Lane D: the stacking engine. Pure functions: no network, no LLM, no clock reads
// except an optional default for read_at. Code does all arithmetic (CLAUDE.md, PRD §9).
import type { AgencyLevel, ChangeItem, CreditMeter, Evidence, Excluded, Program, Report, RunInput } from "./types";
import { buildChecklist } from "./checklist";

// ---- Local types (Lane A: see PR body "type requests") ----
export type LevelBucket = keyof Report["by_level"];

export interface StackContext {
  jurisdiction?: Report["jurisdiction"];
  sources_checked?: string[];
  /** Layers we know were searched even if nothing was found. Overrides the derived set when given. */
  checked_levels?: LevelBucket[];
  tons?: number; // per_unit multiplier; default 3
  assumed_project_cost?: number; // percent_cost base; default 15000
  new_for_you?: ChangeItem[];
  counts?: Report["counts"];
  read_at?: string;
  registry_refreshed_at?: string;
  meter?: CreditMeter;
  needs_address_check?: boolean;
  address_note?: string;
}

/** Report plus Lane D's operational warnings (requested as `Report.warnings?: string[]`). */
export interface StackReport extends Report {
  warnings: string[];
}

export const DEFAULT_TONS = 3;
export const DEFAULT_PROJECT_COST = 15000;
const MAX_BRUTE_FORCE = 16;

export const LEVEL_BUCKET: Record<AgencyLevel, LevelBucket> = {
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

// Registry ids carry no level, so map the known prefixes; anything else counts only via jurisdiction.
const SOURCE_BUCKET: [RegExp, LevelBucket][] = [
  [/^(irs|doe|epa|federal)/i, "federal"],
  [/^(cec|cpuc|tech|state|ca-)/i, "state"],
  [/county/i, "county"],
  [/^city-/i, "city"],
];

export function checkedLevels(ctx: StackContext): Set<LevelBucket> {
  if (ctx.checked_levels) return new Set(ctx.checked_levels);
  const out = new Set<LevelBucket>();
  for (const j of ctx.jurisdiction ?? []) out.add(LEVEL_BUCKET[j.level]);
  for (const id of ctx.sources_checked ?? []) {
    const hit = SOURCE_BUCKET.find(([re]) => re.test(id));
    if (hit) out.add(hit[1]);
  }
  return out;
}

function evidenceFor(p: Program, field: string): Evidence | undefined {
  return p.evidence.find((e) => e.field === field && e.verified) ?? p.evidence.find((e) => e.field === field);
}

export function hasVerifiedAmount(p: Program): boolean {
  return p.amount !== null && p.evidence.some((e) => e.field === "amount" && e.verified);
}

/** Units whose quantity depends on the project's size (area, battery capacity, solar watts): we don't know it, so we don't guess. */
export const SIZE_UNIT = /sq\.?\s*f|square|\bft\b|kwh|\bwatt|\bkw\b|\bw\b/i;

/** Quantity a per_unit rate is multiplied by: the tons assumption for a per-ton rate (or no unit),
 *  0 for a size-dependent unit (shown on the card, not counted in the total), else 1. */
export function perUnitQty(unit: string | undefined, tons: number = DEFAULT_TONS): number {
  if (!unit || /\bton/i.test(unit)) return tons;
  return SIZE_UNIT.test(unit) ? 0 : 1;
}

/** Dollar value of one program under the run's assumptions. 0 when the amount is null. */
export function programValue(p: Program, opts: { tons?: number; assumed_project_cost?: number } = {}): number {
  const a = p.amount;
  if (!a) return 0;
  const tons = opts.tons ?? DEFAULT_TONS;
  const cost = opts.assumed_project_cost ?? DEFAULT_PROJECT_COST;
  let v: number;
  switch (a.type) {
    case "fixed":
    case "up_to":
      v = a.value;
      break;
    case "per_unit":
      // Tons multiply only a per-ton rate; "$500 per unit/heat pump/apartment" is one unit for one home.
      v = a.value * perUnitQty(a.unit, tons);
      break;
    case "percent_cost":
      // value is a percent (30 = 30%); a value <= 1 is read as a fraction (0.3 = 30%).
      v = (a.value <= 1 ? a.value : a.value / 100) * cost;
      break;
  }
  if (a.cap !== undefined) v = Math.min(v, a.cap);
  return Math.round(v * 100) / 100;
}

function statusExclusion(p: Program): Excluded | null {
  const clause = evidenceFor(p, "status");
  const as = p.status_as_of ? ` (as of ${p.status_as_of})` : "";
  if (p.status === "closed") return { program: p, reason: "closed", detail: `${p.name} is closed${as}. Not counted.`, clause };
  if (p.status === "waitlisted") return { program: p, reason: "waitlisted", detail: `${p.name} is waitlisted${as}. Listed, not counted.`, clause };
  if (p.status === "unknown") return { program: p, reason: "unknown_status", detail: `We could not confirm ${p.name} is open. Not counted.`, clause };
  return null;
}

function eligibilityExclusion(p: Program, input: RunInput): Excluded | null {
  const clause = evidenceFor(p, "eligibility");
  const e = p.eligibility;
  if (!e.applicant.includes(input.applicant))
    return { program: p, reason: "ineligible", detail: `${p.name} is for ${e.applicant.join(" / ").replace(/_/g, " ")}s, not ${input.applicant.replace(/_/g, " ")}s.`, clause };
  if (!e.property_type.includes(input.property_type))
    return { program: p, reason: "ineligible", detail: `${p.name} covers ${e.property_type.join(" / ").replace(/_/g, " ")} properties, not ${input.property_type.replace(/_/g, " ")}.`, clause };
  if (e.income_qualified_only && input.tier !== "income_qualified")
    return { program: p, reason: "ineligible", detail: `${p.name} is for income-qualified households only.`, clause };
  return null;
}

export function conflicts(a: Program, b: Program): boolean {
  return a.cannot_combine_with.includes(b.program_id) || b.cannot_combine_with.includes(a.program_id);
}

/** Highest-total subset with no conflicting pair. Ties keep more programs, then earlier input order. */
export function bestCombination(items: { program: Program; value: number }[]): { program: Program; value: number }[] {
  const n = items.length;
  const conflicted = items.some((x, i) => items.some((y, j) => i < j && conflicts(x.program, y.program)));
  if (!conflicted) return items;
  if (n > MAX_BRUTE_FORCE) {
    // Greedy fallback: highest value first. Not expected below ~10 programs (PRD §9).
    const chosen: typeof items = [];
    for (const it of [...items].sort((a, b) => b.value - a.value))
      if (!chosen.some((c) => conflicts(c.program, it.program))) chosen.push(it);
    return items.filter((it) => chosen.includes(it));
  }
  let best = 0;
  let bestTotal = -1;
  let bestCount = -1;
  for (let mask = 0; mask < 1 << n; mask++) {
    let ok = true;
    let total = 0;
    let count = 0;
    for (let i = 0; i < n && ok; i++) {
      if (!(mask & (1 << i))) continue;
      for (let j = i + 1; j < n; j++)
        if (mask & (1 << j) && conflicts(items[i].program, items[j].program)) {
          ok = false;
          break;
        }
      total += items[i].value;
      count++;
    }
    if (!ok) continue;
    if (total > bestTotal || (total === bestTotal && count > bestCount)) {
      best = mask;
      bestTotal = total;
      bestCount = count;
    }
  }
  return items.filter((_, i) => best & (1 << i));
}

/** Operational warnings for a stack: different filers, different contractor rules, leased business space. */
export function stackWarnings(stack: { program: Program }[], input: RunInput): string[] {
  const w: string[] = [];
  if (stack.length > 1) {
    const filers = new Set(stack.map((s) => s.program.application.who_submits));
    if (filers.size > 1)
      w.push(
        "Different filers: " +
          stack.map((s) => `${s.program.name}: ${s.program.application.who_submits}`).join("; ") +
          ". Agree with your contractor who submits each one.",
      );
    const rules = new Set(stack.map((s) => s.program.contractor.required));
    if (rules.size > 1)
      w.push(
        "Different contractor rules: " +
          stack.map((s) => `${s.program.name}: ${s.program.contractor.required.replace(/_/g, " ")}`).join("; ") +
          ". Pick one contractor who meets every rule.",
      );
  }
  // Tiered amounts are taken at the fixture's 3+ ton value; say so instead of modeling tiers.
  for (const s of stack)
    if (s.program.amount?.unit?.includes("3+ tons"))
      w.push(`${s.program.name}: assumes a 3+ ton replacement; different rates apply under 3 tons or in overburdened communities.`);
  if (landlordSignoff(input)) w.push(LANDLORD_LINE);
  return w;
}

export const LANDLORD_LINE =
  "If you lease this space, get your landlord's written sign-off before any work starts: the equipment is attached to their building.";

export function landlordSignoff(input: RunInput): boolean {
  return input.applicant === "business_owner" && input.property_type === "commercial";
}

/** Notes prefix the data lanes use for a benefit that is real but has no dollar figure (free upgrade, loan, tax break). */
export const NO_DOLLAR_BENEFIT = /^(No cost|Financing, not a rebate|Tax benefit, not a rebate)/i;

export function buildReport(input: RunInput, programs: Program[], ctx: StackContext = {}): StackReport {
  const assumed_project_cost = ctx.assumed_project_cost ?? DEFAULT_PROJECT_COST;
  const opts = { tons: ctx.tons, assumed_project_cost };
  const excluded: Excluded[] = [];
  const candidates: { program: Program; value: number }[] = [];

  for (const p of programs) {
    if (p.goal !== input.goal) continue; // other goals are not part of this answer
    const ex = statusExclusion(p) ?? eligibilityExclusion(p, input);
    if (ex) {
      excluded.push(ex);
      continue;
    }
    if (!hasVerifiedAmount(p)) {
      excluded.push({
        program: p,
        reason: "no_verified_amount",
        // No-cost upgrades and financing carry a verified benefit line instead of a dollar figure: say so, quote it.
        detail: NO_DOLLAR_BENEFIT.test(String((p as { notes?: string }).notes ?? "")) && evidenceFor(p, "benefit")
          ? `${String((p as { notes?: string }).notes)} Not added to your dollar total.`
          : `${p.name} is open, but no dollar amount was verified on its own page. Not counted.`,
        clause: evidenceFor(p, "amount") ?? evidenceFor(p, "benefit"),
      });
      continue;
    }
    candidates.push({ program: p, value: programValue(p, opts) });
  }

  const stack = bestCombination(candidates);
  for (const c of candidates) {
    if (stack.includes(c)) continue;
    const winners = stack.filter((s) => conflicts(s.program, c.program)).map((s) => s.program.name);
    excluded.push({
      program: c.program,
      reason: "conflict",
      detail: `${c.program.name} can't be combined with ${winners.join(" or ")}; the combination without it pays more.`,
      clause: evidenceFor(c.program, "cannot_combine_with") ?? stack.map((s) => evidenceFor(s.program, "cannot_combine_with")).find(Boolean),
    });
  }

  const checked = checkedLevels(ctx);
  const by_level = Object.fromEntries(
    (["federal", "state", "county", "city", "utility_air"] as LevelBucket[]).map((b) => [b, { total: 0, checked: checked.has(b) }]),
  ) as Report["by_level"];
  for (const s of stack) {
    const b = LEVEL_BUCKET[s.program.level];
    by_level[b].total += s.value;
    by_level[b].checked = true;
  }

  const warnings = stackWarnings(stack, input);
  return {
    input,
    assumed_project_cost,
    total: stack.reduce((t, s) => t + s.value, 0),
    by_level,
    stack,
    excluded,
    checklist: buildChecklist(stack.map((s) => s.program), input, warnings),
    new_for_you: ctx.new_for_you ?? [],
    sources_checked: ctx.sources_checked ?? [],
    counts: ctx.counts ?? { agencies: ctx.jurisdiction?.length ?? 0, pages_read: 0, pages_failed: 0 },
    read_at: ctx.read_at ?? new Date().toISOString(),
    registry_refreshed_at: ctx.registry_refreshed_at ?? "",
    jurisdiction: ctx.jurisdiction ?? [],
    ...(ctx.meter ? { meter: ctx.meter } : {}),
    ...(ctx.needs_address_check !== undefined ? { needs_address_check: ctx.needs_address_check } : {}),
    ...(ctx.address_note ? { address_note: ctx.address_note } : {}),
    warnings,
  };
}
