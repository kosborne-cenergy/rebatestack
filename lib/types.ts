// RebateStack shared contracts. Owner: Lane A (lead).
// Every lane codes against these types. Change them only by PR, and post in team chat when you do.

export type Goal = "heat_pump" | "ev" | "smb_efficiency" | "solar_battery";
export type Applicant = "property_owner" | "business_owner"; // renters out of scope (PRD §0)
export type PropertyType = "single_family" | "multifamily" | "commercial";
export type Tier = "standard" | "income_qualified";

export interface RunInput {
  zip: string; // 5 digits
  goal: Goal;
  applicant: Applicant;
  property_type: PropertyType;
  tier: Tier;
}

// ---- Lane B output: who governs this ZIP, and which pages to read ----
export type AgencyLevel = "city" | "county" | "utility" | "cca" | "air_district" | "program_administrator" | "regulator" | "state" | "federal";

export interface Agency {
  name: string;
  level: AgencyLevel;
  domain: string; // e.g. "sce.com"
}

export interface CandidateUrl {
  url: string;
  agency: string; // Agency.name
  source: "search" | "map";
  title?: string;
}

export interface DiscoveryResult {
  place: { city?: string; county?: string; state: string };
  agencies: Agency[];
  candidates: CandidateUrl[]; // unranked, deduped
}

// ---- Lane C output: pages read and program facts ----
export interface ExtractedPage {
  url: string;
  markdown: string;
  favicon?: string;
}

export interface FailedPage {
  url: string;
  error: string;
}

export interface Evidence {
  field: string; // "amount" | "status" | "eligibility" | "cannot_combine_with" | ...
  quote: string; // verbatim from the page
  url: string;
  verified: boolean; // set by quoteCheck(): quote found in that page's markdown
}

export interface Program {
  program_id: string;
  name: string;
  agency: string;
  level: AgencyLevel;
  administered_by?: string; // e.g. federal HEEHRA money run by the CEC; counted once, under level
  goal: Goal;
  amount: {
    type: "fixed" | "per_unit" | "percent_cost" | "up_to";
    value: number;
    unit?: string;
    cap?: number;
  } | null; // null when no verified amount
  eligibility: { applicant: Applicant[]; property_type: PropertyType[]; income_qualified_only: boolean };
  status: "open" | "waitlisted" | "closed" | "unknown";
  status_as_of: string | null; // YYYY-MM-DD
  deadline: string | null;
  requires_preapproval: boolean;
  // Who does the work and who files (PRD §6 card + §8). Each field backed by Evidence when stated.
  contractor: {
    required: "approved_list" | "licensed_any" | "self_install_ok" | "unknown";
    training_required?: boolean; // program says contractors must complete its training/enrollment
    finder_url?: string; // the program's OWN approved-contractor search/list; we link, never copy or rank
    names?: string[]; // only when the program publishes a short static list on its page
  };
  // Funds remaining: only from the program's own published figure (PRD X7)
  funding?: {
    remaining?: number;
    total?: number;
    scope?: string; // e.g. "SCE region, single-family"
    as_of?: string; // YYYY-MM-DD
    source_url?: string;
    published: boolean; // false => UI says "no remaining amount published"
  };
  application: {
    who_submits: "contractor" | "customer" | "either" | "unknown";
    form_fields?: { label: string; kind: "text" | "date" | "number" | "select" | "upload" | "checkbox"; required: boolean; filled_by: "customer" | "contractor" | "unknown"; options?: string[] }[]; // A2 extracts from the official form (PRD C5)
    portal_url?: string;
    documents: string[]; // e.g. "final permit", "before/after photos", "invoice", "income verification"
    window?: string; // e.g. "within 1 year of purchase", "reserve before install"
  };
  cannot_combine_with: string[]; // program_ids
  evidence: Evidence[];
  indexed_at?: string; // ISO; set by scripts/build-index.ts (Path 1)
  recheck?: { at: string; result: "confirmed" | "changed" | "failed"; note?: string }; // live re-check at query time (Path 2)
}

// data/program-index.json (Path 1 output, Lane C)
export interface ProgramIndex {
  built_at: string;
  sources: number;
  programs: Program[];
}

export interface ExtractionResult {
  pages: ExtractedPage[];
  failed: FailedPage[];
  programs: Program[];
}

// ---- Lane D output: the verdict ----
export interface Excluded {
  program: Program;
  reason: "conflict" | "ineligible" | "closed" | "waitlisted" | "unknown_status" | "no_verified_amount";
  detail: string; // plain sentence
  clause?: Evidence; // the quote that caused it
}

// ---- Lane B: the "what's new" watch (registry refresh diff + restricted news search) ----
export interface ChangeItem {
  source_id: string; // data/ca-sources.json id
  kind: "new_program" | "reopened" | "upcoming" | "waitlisted" | "closed" | "amount_changed" | "announcement"; // UI groups: Just opened (new_program, reopened) · Coming soon (upcoming) · Closed (closed, waitlisted)
  title: string;
  url: string;
  date: string | null; // YYYY-MM-DD from the page, or first-seen date
  first_seen: string; // ISO timestamp of the refresh that found it
  goals: Goal[]; // which presets it touches; used to filter "New for you"
  discovered?: boolean; // true when found by the live gap-fill search, not the registry (a candidate source to add)
  quote?: string; // verbatim line that shows the change
}

// Live "found on official sites, not yet verified" (pipeline stage "discover"). Links only: never counted, never stacked.
export interface DiscoveredItem {
  title: string;
  url: string;
  snippet: string; // <= 220 chars, from the search result
  domain: string;
  source_id?: string; // registry id when the domain belongs to a registry source
}

export interface Report {
  input: RunInput;
  assumed_project_cost: number; // shown on screen for percent-based rebates
  total: number; // sum of stack only
  by_level: Record<"federal" | "state" | "county" | "city" | "utility_air", { total: number; checked: boolean }>; // hero split; checked=true with total 0 shows "$0 (checked)"
  stack: { program: Program; value: number }[];
  excluded: Excluded[];
  checklist: string[];
  warnings?: string[]; // operational conflicts, landlord sign-off, etc. (Lane D buildReport)
  new_for_you: ChangeItem[]; // only this ZIP's sources, filtered to goal + profile
  sources_checked: string[]; // registry ids used for this ZIP (shown as "what we checked")
  counts: { agencies: number; pages_read: number; pages_failed: number };
  read_at: string; // ISO timestamp
  registry_refreshed_at: string; // ISO timestamp of the last scripts/refresh-registry.ts run
  jurisdiction: { name: string; level: AgencyLevel; role?: string }[]; // "Who serves 92805" strip (PRD §0 step 2)
  meter?: CreditMeter;
  // ZIPs that may straddle a city and unincorporated county land (mentor note). No geocoding today: UI shows a one-line notice.
  needs_address_check?: boolean;
  address_note?: string;
  sample?: boolean; // true only in fixtures/sample-report.json
  discovered?: DiscoveredItem[]; // official pages found live this run, not yet verified (never in total or stack)
}

// ---- Lane A: run modes + credit budget (PRD §11a) ----
export type RunMode = "hybrid" | "index" | "live";

export interface CreditMeter {
  mode: RunMode; // mode actually used for this run (may be stepped down)
  stepped_down_reason?: "run_cap" | "daily_cap" | "offline";
  run_credits: number; // Tavily credits charged this run (from include_usage)
  today_credits: number;
  daily_cap: number;
}

// ---- Lane A: SSE events the UI (Lane E) renders ----
// hybrid flow: route -> index -> stack -> (report) -> recheck + news -> (updated report)
export type TraceStage = "route" | "index" | "discover" | "map" | "rank" | "extract" | "facts" | "recheck" | "news" | "gapfill" | "stack" | "claude" | "livefind";

export type RunEvent =
  | { type: "stage_start"; stage: TraceStage; label: string; t: number }
  | { type: "stage_done"; stage: TraceStage; label: string; count?: number; failed?: number; ms: number; t: number }
  | { type: "url"; stage: TraceStage; url: string; ok: boolean; t: number }
  | { type: "report"; report: Report; final: boolean; t: number } // first from the index (final=false), then after the live re-check (final=true); a SECOND final=true may follow when the live finder adds verified programs
  | { type: "meter"; meter: CreditMeter; t: number }
  | { type: "error"; message: string; t: number }; // non-fatal; the run keeps going where it can
