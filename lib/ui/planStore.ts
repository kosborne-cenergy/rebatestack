// My Plan rebate tracker store (Lane E stretch). Pure + storage-agnostic.
// Browser localStorage only via usePlan.ts: no accounts, no network, nothing sent to a server.
import type { Program } from "../types";

export type PlanStatus = "planned" | "contractor_booked" | "pre_approved" | "submitted" | "paid";

export const STATUS_ORDER: PlanStatus[] = ["planned", "contractor_booked", "pre_approved", "submitted", "paid"];

export const STATUS_LABEL: Record<PlanStatus, string> = {
  planned: "Planned",
  contractor_booked: "Contractor booked",
  pre_approved: "Pre-approved",
  submitted: "Submitted",
  paid: "Paid",
};

export interface PlanDoc {
  label: string;
  done: boolean;
}

export interface TrackedRebate {
  program_id: string;
  name: string;
  agency: string;
  value: number;
  zip: string;
  status: PlanStatus;
  contractor: { name: string; phone: string };
  nextDate: string | null; // YYYY-MM-DD
  docs: PlanDoc[];
  sourceUrl: string;
  finderUrl: string | null;
  addedAt: string; // ISO
  updatedAt: string; // ISO
}

export interface Plan {
  version: 1;
  items: TrackedRebate[];
}

export interface PlanStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface PlanTotals {
  targeted: number;
  inProgress: number;
  paid: number;
}

export const STORAGE_KEY = "rebatestack.plan.v1";

export function emptyPlan(): Plan {
  return { version: 1, items: [] };
}

const now = () => new Date().toISOString();
const isStatus = (s: unknown): s is PlanStatus => typeof s === "string" && (STATUS_ORDER as string[]).includes(s);
const isDate = (s: unknown): s is string => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

function sameItem(a: { program_id: string; zip: string }, program_id: string, zip: string) {
  return a.program_id === program_id && a.zip === zip;
}

function validItem(x: unknown): x is TrackedRebate {
  if (!x || typeof x !== "object") return false;
  const i = x as Record<string, unknown>;
  return (
    typeof i.program_id === "string" &&
    typeof i.zip === "string" &&
    typeof i.value === "number" &&
    isStatus(i.status) &&
    Array.isArray(i.docs)
  );
}

/** Read the plan. Missing, malformed or wrong-shape JSON resets to an empty plan. */
export function load(storage: PlanStorage): Plan {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return emptyPlan();
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || !Array.isArray((parsed as Plan).items)) return emptyPlan();
    return { version: 1, items: (parsed as Plan).items.filter(validItem) };
  } catch {
    return emptyPlan();
  }
}

export function save(storage: PlanStorage, plan: Plan): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(plan));
  } catch {
    // quota / private mode: the in-memory plan still works for this session
  }
}

function sourceUrlOf(program: Program): string {
  const amount = program.evidence?.find((e) => e.field === "amount");
  return amount?.url ?? program.evidence?.[0]?.url ?? program.application?.portal_url ?? "";
}

/** Docs seeded from the report checklist + the program's own documents, deduped case-insensitively. */
function seedDocs(program: Program, checklist: string[]): PlanDoc[] {
  const seen = new Set<string>();
  const docs: PlanDoc[] = [];
  for (const label of [...checklist, ...(program.application?.documents ?? [])]) {
    const clean = label.trim();
    const key = clean.toLowerCase();
    if (!clean || seen.has(key)) continue;
    seen.add(key);
    docs.push({ label: clean, done: false });
  }
  return docs;
}

/** Add a program to the plan. Idempotent by program_id + zip (returns the same plan object). */
export function track(plan: Plan, program: Program, value: number, zip: string, checklist: string[] = []): Plan {
  if (plan.items.some((i) => sameItem(i, program.program_id, zip))) return plan;
  const t = now();
  const item: TrackedRebate = {
    program_id: program.program_id,
    name: program.name,
    agency: program.agency,
    value,
    zip,
    status: "planned",
    contractor: { name: "", phone: "" },
    nextDate: null,
    docs: seedDocs(program, checklist),
    sourceUrl: sourceUrlOf(program),
    finderUrl: program.contractor?.finder_url ?? null,
    addedAt: t,
    updatedAt: t,
  };
  return { ...plan, items: [...plan.items, item] };
}

export function untrack(plan: Plan, program_id: string, zip: string): Plan {
  return { ...plan, items: plan.items.filter((i) => !sameItem(i, program_id, zip)) };
}

function update(plan: Plan, program_id: string, zip: string, fn: (i: TrackedRebate) => TrackedRebate): Plan {
  let changed = false;
  const items = plan.items.map((i) => {
    if (!sameItem(i, program_id, zip)) return i;
    changed = true;
    return { ...fn(i), updatedAt: now() };
  });
  return changed ? { ...plan, items } : plan;
}

export function setStatus(plan: Plan, program_id: string, zip: string, status: PlanStatus): Plan {
  if (!isStatus(status)) return plan;
  return update(plan, program_id, zip, (i) => ({ ...i, status }));
}

export function setContractor(plan: Plan, program_id: string, zip: string, contractor: { name: string; phone: string }): Plan {
  return update(plan, program_id, zip, (i) => ({
    ...i,
    contractor: { name: contractor.name.trim(), phone: contractor.phone.trim() },
  }));
}

/** nextDate must be YYYY-MM-DD or null; anything else is ignored. */
export function setNextDate(plan: Plan, program_id: string, zip: string, nextDate: string | null): Plan {
  if (nextDate !== null && !isDate(nextDate)) return plan;
  return update(plan, program_id, zip, (i) => ({ ...i, nextDate }));
}

export function toggleDoc(plan: Plan, program_id: string, zip: string, label: string): Plan {
  return update(plan, program_id, zip, (i) => ({
    ...i,
    docs: i.docs.map((d) => (d.label === label ? { ...d, done: !d.done } : d)),
  }));
}

/** targeted = everything tracked; inProgress = contractor_booked/pre_approved/submitted; paid = paid. */
export function totals(plan: Plan): PlanTotals {
  const out: PlanTotals = { targeted: 0, inProgress: 0, paid: 0 };
  for (const i of plan.items) {
    out.targeted += i.value;
    if (i.status === "contractor_booked" || i.status === "pre_approved" || i.status === "submitted") out.inProgress += i.value;
    if (i.status === "paid") out.paid += i.value;
  }
  return out;
}

/** Documents still not checked off. */
export function blockingDocs(item: TrackedRebate): PlanDoc[] {
  return item.docs.filter((d) => !d.done);
}

function icsEscape(s: string): string {
  return s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

/** Minimal all-day VCALENDAR for item.nextDate. No nextDate → a calendar with no event. */
export function toIcs(item: TrackedRebate): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//RebateStack//My Plan//EN", "CALSCALE:GREGORIAN"];
  if (item.nextDate && isDate(item.nextDate)) {
    const day = item.nextDate.replace(/-/g, "");
    const [y, m, d] = item.nextDate.split("-").map(Number);
    const next = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10).replace(/-/g, "");
    const stamp = now().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const desc = [`Status: ${STATUS_LABEL[item.status]}`, item.contractor.name && `Contractor: ${item.contractor.name}`, item.sourceUrl && `Source: ${item.sourceUrl}`]
      .filter(Boolean)
      .join("\n");
    lines.push(
      "BEGIN:VEVENT",
      `UID:${icsEscape(`${item.program_id}-${item.zip}-${day}`)}@rebatestack`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${day}`,
      `DTEND;VALUE=DATE:${next}`,
      `SUMMARY:${icsEscape(`${item.name}: next step`)}`,
      `DESCRIPTION:${icsEscape(desc)}`,
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.join("\r\n") + "\r\n";
}
