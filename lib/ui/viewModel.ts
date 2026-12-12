// Lane E support: pure view-model helpers. Report in, display strings out.
// No React, no network, no clock reads: every string the page shows comes from the Report it is given.
import type { AgencyLevel, ChangeItem, Evidence, Excluded, Program, Report } from "../types";
import { DEFAULT_TONS, NO_DOLLAR_BENEFIT, perUnitQty } from "../stack";

// ---------- formatting ----------

/** 1600 -> "$1,600"; 12.5 -> "$12.50". */
export function money(n: number): string {
  const whole = Math.abs(n - Math.round(n)) < 0.005;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(n);
}

/** "https://www.aqmd.gov/go-zero" -> "aqmd.gov". Returns the input unchanged when it is not a URL. */
export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

/** ISO timestamp -> "Dec 12, 2026, 10:00 AM PT" (Pacific, fixed so server and client agree). "" stays "". */
export function timeLabel(iso: string | null | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const s = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Los_Angeles",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(d);
  return `${s} PT`;
}

// ---------- hero + level split ----------

export interface HeroLine {
  amount: number;
  text: string;
  sub: string;
}

/** Hero headline. `reportFinal` = the RunEvent "report" had final=true (after the live re-check). */
export function heroLine(report: Report, reportFinal = false): HeroLine {
  const n = report.sources_checked.length;
  return {
    amount: report.total,
    text: `Up to ${money(report.total)} available now`,
    // Say "live" only when a stacked program was actually re-checked in this run (recheck stamped by the pipeline).
    sub: !reportFinal
      ? "From the index · re-checking live…"
      : report.stack.some((x) => x.program.recheck && x.program.recheck.result !== "failed" && !foundLive(x.program))
        ? `${n} official source${n === 1 ? "" : "s"} checked · re-checked live`
        : `${n} official source${n === 1 ? "" : "s"} checked · from the index (no live re-check this run)`,
  };
}

export type LevelKey = keyof Report["by_level"];

export const LEVEL_ORDER: { key: LevelKey; label: string }[] = [
  { key: "federal", label: "Federal" },
  { key: "state", label: "State" },
  { key: "county", label: "County" },
  { key: "city", label: "City" },
  { key: "utility_air", label: "Utility / air district" },
];

export interface LevelRow {
  key: LevelKey;
  label: string;
  total: number;
  checked: boolean;
  display: string; // "$X" | "$0 (checked)" | "not checked yet"
}

export function levelRows(report: Report): LevelRow[] {
  return LEVEL_ORDER.map(({ key, label }) => {
    const b = report.by_level[key] ?? { total: 0, checked: false };
    const display = b.total > 0 ? money(b.total) : b.checked ? "$0 (checked)" : "not checked yet";
    return { key, label, total: b.total, checked: b.checked, display };
  });
}

// ---------- who serves this ZIP ----------

export const AGENCY_LEVEL_LABEL: Record<AgencyLevel, string> = {
  federal: "Federal",
  state: "State",
  regulator: "State regulator",
  county: "County",
  city: "City",
  utility: "Utility",
  cca: "Community choice energy",
  air_district: "Air district",
  program_administrator: "Program administrator",
};

export interface JurisdictionStrip {
  title: string;
  items: { name: string; level: AgencyLevel; role: string | null }[];
}

export function jurisdictionStrip(report: Report): JurisdictionStrip {
  return {
    title: `Who serves ${report.input.zip}`,
    items: report.jurisdiction.map((j) => ({ name: j.name, level: j.level, role: j.role ?? null })),
  };
}

/** One-line notice for ZIPs that may straddle a city and unincorporated county land. null = show nothing. */
export function addressNotice(report: Report): string | null {
  if (!report.needs_address_check) return null;
  return (
    report.address_note?.trim() ||
    `ZIP ${report.input.zip} may include more than one city or unincorporated county land. Confirm which city serves your address.`
  );
}

// ---------- program card ----------

const LEVEL_BUCKET_LABEL: Record<AgencyLevel, string> = {
  federal: "Federal",
  state: "State",
  regulator: "State",
  county: "County",
  city: "City",
  utility: "Utility / air district",
  cca: "Utility / air district",
  air_district: "Utility / air district",
  program_administrator: "Utility / air district",
};

export interface Citation {
  label: string; // host, e.g. "anaheim.net"
  field: string;
  quote: string;
  url: string;
  verified: boolean;
}

export interface ProgramCard {
  id: string;
  title: string;
  agency: string;
  levelLabel: string;
  value: number;
  amountText: string;
  whyQualify: string | null;
  conditions: string[];
  contractor: { text: string; finderUrl: string | null };
  filing: { who: string; portalUrl: string | null };
  funds: string;
  recheck: string | null;
  foundLive: boolean; // added by the live finder after the first answer (badge "Found live this run")
  citations: Citation[];
}

function plural(unit: string, n: number): string {
  return n === 1 || unit.endsWith("s") ? unit : `${unit}s`;
}

/** How the card's dollar figure was computed, e.g. "$200 per ton × 3 tons = $600". */
export function amountText(program: Program, value: number, opts: { tons?: number; assumed_project_cost?: number } = {}): string {
  const a = program.amount;
  if (!a) return "Amount not verified";
  const capNote = a.cap !== undefined && value >= a.cap ? ` (capped at ${money(a.cap)})` : "";
  switch (a.type) {
    case "fixed":
      return `${money(a.value)}${a.unit ? ` per ${a.unit}` : ""}${capNote}`;
    case "up_to":
      return `Up to ${money(a.value)}${a.unit ? ` per ${a.unit}` : ""}${capNote}`;
    case "per_unit": {
      const unit = a.unit ?? "unit";
      const qty = perUnitQty(a.unit, opts.tons ?? DEFAULT_TONS);
      if (qty === 0) return `${money(a.value)} per ${unit} — depends on your project size, so it is not counted in the total${capNote}`;
      if (qty === 1 && a.unit) return `${money(a.value)} per ${unit} × 1 = ${money(value)}${capNote}`;
      return `${money(a.value)} per ${unit} × ${qty} ${plural(unit, qty)} = ${money(value)}${capNote}`;
    }
    case "percent_cost": {
      const pct = a.value <= 1 ? a.value * 100 : a.value;
      const cost = opts.assumed_project_cost;
      const base = cost !== undefined ? `${money(cost)} assumed project cost` : "assumed project cost";
      return `${pct}% of ${base} = ${money(value)}${capNote}`;
    }
  }
}

function firstEvidence(p: Program, field: string): Evidence | undefined {
  return p.evidence.find((e) => e.field === field && e.verified) ?? p.evidence.find((e) => e.field === field);
}

function contractorText(c: Program["contractor"]): string {
  switch (c.required) {
    case "approved_list":
      return c.training_required ? "Approved contractor required (program-trained)" : "Approved contractor required";
    case "licensed_any":
      return c.training_required ? "Any licensed contractor (program-trained)" : "Any licensed contractor";
    case "self_install_ok":
      return "Self-install OK";
    default:
      return "Contractor rule not stated";
  }
}

const WHO_FILES: Record<Program["application"]["who_submits"], string> = {
  customer: "You file",
  contractor: "Your contractor files",
  either: "Either",
  unknown: "Not stated",
};

export const NO_FUNDS_LINE = "Open while funds last; no remaining amount published";

export function fundsText(p: Program): string {
  const f = p.funding;
  if (!f || !f.published || f.remaining === undefined) return NO_FUNDS_LINE;
  const of = f.total !== undefined ? ` of ${money(f.total)}` : "";
  const scope = f.scope ? ` in ${f.scope}` : "";
  const asOf = f.as_of ? ` (as of ${f.as_of})` : "";
  return `${money(f.remaining)}${of} left${scope}${asOf}`;
}

/** Note the pipeline stamps on programs the live finder (stage "livefind") added after the first answer. */
export const FOUND_LIVE_NOTE = "Found live this run";
export const foundLive = (p: Program): boolean => p.recheck?.note === FOUND_LIVE_NOTE;

export function recheckText(p: Program): string | null {
  const r = p.recheck;
  if (!r) return null;
  if (foundLive(p)) return null; // not a re-check of an indexed program: the card shows the "Found live this run" badge instead
  if (r.result === "confirmed") return `Re-checked live ✓ ${timeLabel(r.at)}`;
  if (r.result === "changed") return `Changed since index: ${r.note ?? "see the official page"}`;
  return null; // "failed": the card keeps its index facts; no badge
}

export function citations(p: Program): Citation[] {
  const seen = new Set<string>();
  const out: Citation[] = [];
  for (const e of p.evidence) {
    const k = `${e.url}\n${e.quote}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ label: hostOf(e.url), field: e.field, quote: e.quote, url: e.url, verified: e.verified });
  }
  return out;
}

export function programCard(
  program: Program,
  value: number,
  opts: { tons?: number; assumed_project_cost?: number } = {},
): ProgramCard {
  const app = program.application;
  const conditions: string[] = [];
  if (program.requires_preapproval) conditions.push("Reserve / get pre-approval before installing");
  if (app.documents.length) conditions.push(`Documents: ${app.documents.join(", ")}`);
  if (app.window) conditions.push(`Window: ${app.window}`);
  if (program.deadline) conditions.push(`Deadline: ${program.deadline}`);
  return {
    id: program.program_id,
    title: program.name,
    agency: program.agency,
    levelLabel: LEVEL_BUCKET_LABEL[program.level],
    value,
    amountText: amountText(program, value, opts),
    whyQualify: firstEvidence(program, "eligibility")?.quote ?? null,
    conditions,
    contractor: { text: contractorText(program.contractor), finderUrl: program.contractor.finder_url ?? null },
    filing: { who: WHO_FILES[app.who_submits], portalUrl: app.portal_url ?? null },
    funds: fundsText(program),
    recheck: recheckText(program),
    foundLive: foundLive(program),
    citations: citations(program),
  };
}

/** Every card in the stack, using the report's own assumptions for the math line. */
export function programCards(report: Report): ProgramCard[] {
  return report.stack.map((s) => programCard(s.program, s.value, { assumed_project_cost: report.assumed_project_cost }));
}

// ---------- traps we caught ----------

export type TrapLabel = "No cost / financing" | "Closed / ended" | "Conflict" | "Not eligible" | "Status unknown" | "Amount not verified";

export const TRAP_ORDER: TrapLabel[] = ["No cost / financing", "Closed / ended", "Conflict", "Not eligible", "Status unknown", "Amount not verified"];

const REASON_LABEL: Record<Excluded["reason"], TrapLabel> = {
  closed: "Closed / ended",
  waitlisted: "Closed / ended",
  conflict: "Conflict",
  ineligible: "Not eligible",
  unknown_status: "Status unknown",
  no_verified_amount: "Amount not verified",
};

export interface TrapCard {
  id: string;
  title: string;
  reasonLabel: TrapLabel;
  detail: string;
  clause: { quote: string; url: string } | null;
}

export interface TrapGroup {
  label: TrapLabel;
  items: TrapCard[];
}

/** Excluded programs grouped in a fixed order; empty groups are dropped. */
export function trapCards(report: Report): TrapGroup[] {
  const groups = new Map<TrapLabel, TrapCard[]>(TRAP_ORDER.map((l) => [l, []]));
  for (const e of report.excluded) {
    const noDollar = (e.reason === "no_verified_amount" || e.reason === "unknown_status") && NO_DOLLAR_BENEFIT.test(String((e.program as { notes?: string }).notes ?? ""));
    const label: TrapLabel = noDollar ? "No cost / financing" : REASON_LABEL[e.reason];
    groups.get(label)!.push({
      id: e.program.program_id,
      title: e.program.name,
      reasonLabel: label,
      detail: e.detail,
      clause: e.clause ? { quote: e.clause.quote, url: e.clause.url } : null,
    });
  }
  return TRAP_ORDER.map((label) => ({ label, items: groups.get(label)! })).filter((g) => g.items.length > 0);
}

// ---------- new for you ----------

export interface NewItem {
  title: string;
  date: string | null;
  url: string;
  quote: string | null;
  discovered: boolean;
}

export interface NewForYouGroups {
  justOpened: NewItem[];
  comingSoon: NewItem[];
  closed: NewItem[];
  other: NewItem[];
}

const KIND_GROUP: Record<ChangeItem["kind"], keyof NewForYouGroups> = {
  new_program: "justOpened",
  reopened: "justOpened",
  upcoming: "comingSoon",
  closed: "closed",
  waitlisted: "closed",
  announcement: "other",
  amount_changed: "other",
};

export function newForYouGroups(report: Report): NewForYouGroups {
  const out: NewForYouGroups = { justOpened: [], comingSoon: [], closed: [], other: [] };
  for (const c of report.new_for_you)
    out[KIND_GROUP[c.kind] ?? "other"].push({
      title: c.title,
      date: c.date,
      url: c.url,
      quote: c.quote ?? null,
      discovered: c.discovered ?? false,
    });
  return out;
}

// ---------- found on official sites (not yet verified) ----------

export interface DiscoveredCard {
  title: string;
  url: string;
  domain: string;
  snippet: string;
}

/** Live finds from the "discover" stage. Links only: no amount, never part of the total. */
export function discoveredCards(report: Report): DiscoveredCard[] {
  return (report.discovered ?? []).map((d) => ({ title: d.title, url: d.url, domain: d.domain || hostOf(d.url), snippet: d.snippet }));
}

// ---------- footer ----------

export function footerLine(report: Report): string {
  const refreshed = timeLabel(report.registry_refreshed_at) || "unknown";
  return (
    `Estimates from official pages read at ${timeLabel(report.read_at)}. ` +
    `Sources refreshed ${refreshed}. Confirm with each program before buying. Not tax or legal advice.`
  );
}
