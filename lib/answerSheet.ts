// Lane A. Answer sheet for "Start application" (PRD §0 Step 8, X8, agent C5).
// Turns a program's form-field list + the customer's session answers into rows with copy text.
// Never submits, never creates accounts, never stores or logs answers.
// "server-only" is deliberately not imported so node:test can load this file directly; the SDK is
// imported lazily and only when ANTHROPIC_API_KEY is set, so tests without a key make no network call.
import type { Program } from "./types";

export type FieldKind = "text" | "date" | "number" | "select" | "upload" | "checkbox";

export interface FormField {
  key?: string; // canonical answer key when known (fixtures/forms/*.json)
  label: string;
  kind: FieldKind;
  required: boolean;
  filled_by: "customer" | "contractor" | "unknown";
  options?: string[];
  source?: string;
}

export type RowStatus = "filled" | "needs_upload" | "contractor_fills" | "missing";

export interface AnswerRow {
  label: string;
  value: string | null;
  status: RowStatus;
  copyText: string;
  required: boolean;
  matched_by?: "key" | "label" | "claude";
}

export interface AnswerSheet {
  program_id: string;
  portal_url: string | null;
  who_submits: Program["application"]["who_submits"];
  rows: AnswerRow[];
  missing: string[]; // labels of required fields still needing something from the customer
  handoff: boolean; // true when the contractor files: the sheet is a hand-off sheet
}

// Canonical answer keys and the label words that point at them.
const SYNONYMS: Record<string, string[]> = {
  name: ["name", "owner name", "customer name", "applicant name", "account holder", "full name"],
  service_address: ["service address", "property address", "installation address", "address", "site address"],
  account_number: ["account number", "account no", "account", "utility account"],
  install_date: ["install date", "installation date", "date installed", "purchase date", "date of purchase", "installation"],
  equipment_model: ["model number", "model no", "model", "equipment model"],
  serial_number: ["serial number", "serial no", "serial"],
  contractor_name: ["contractor", "installer", "installing contractor", "contractor name"],
  email: ["email", "e mail"],
  phone: ["phone", "telephone"],
  tons: ["tons", "tonnage", "system size"],
};

export function norm(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

// Normalize the customer's answer keys onto canonical keys (e.g. "Install Date" -> install_date).
function canonicalAnswers(answers: Record<string, string>): Map<string, string> {
  const out = new Map<string, string>();
  for (const [k, v] of Object.entries(answers ?? {})) {
    if (typeof v !== "string" || !v.trim()) continue;
    const nk = norm(k).replace(/ /g, "_");
    let key = nk;
    if (!(nk in SYNONYMS)) {
      for (const [canon, words] of Object.entries(SYNONYMS)) {
        if (words.includes(norm(k))) { key = canon; break; }
      }
    }
    if (!out.has(key)) out.set(key, v.trim());
  }
  return out;
}

// Which canonical key does a form label point at? Longest matching phrase wins, so
// "New heat pump serial number" maps to serial_number, not equipment_model.
export function keyForLabel(label: string): string | null {
  const l = ` ${norm(label)} `;
  let best: { key: string; len: number } | null = null;
  for (const [canon, words] of Object.entries(SYNONYMS)) {
    for (const w of words) {
      if (l.includes(` ${w} `) && (!best || w.length > best.len)) best = { key: canon, len: w.length };
    }
  }
  return best?.key ?? null;
}

// Optional Claude pass: map leftover answers to leftover fields. Never invents values.
export type ClaudeMapper = (fields: FormField[], answers: Record<string, string>) => Promise<Record<string, string | null>>;

async function claudeMap(fields: FormField[], answers: Record<string, string>): Promise<Record<string, string | null>> {
  const [{ default: Anthropic }, { z }, { zodOutputFormat }] = await Promise.all([
    import("@anthropic-ai/sdk"),
    import("zod"),
    import("@anthropic-ai/sdk/helpers/zod"),
  ]);
  const Out = z.object({
    mappings: z.array(z.object({ field_label: z.string(), answer_key: z.string().nullable() })),
  });
  const client = new Anthropic();
  const res = await client.messages.parse({
    model: "claude-haiku-5-5",
    max_tokens: 2000,
    system:
      "You match application form fields to answers a customer already gave. For each field label, return the key of the answer that is clearly the same information, or null. Never create, guess or rewrite a value; only pick an existing answer key. Each answer key may be used at most once.",
    messages: [
      {
        role: "user",
        content: JSON.stringify({ fields: fields.map((f) => f.label), answer_keys: Object.keys(answers) }),
      },
    ],
    output_config: { format: zodOutputFormat(Out) },
  });
  if (res.stop_reason === "max_tokens" || !res.parsed_output) return {};
  const out: Record<string, string | null> = {};
  const used = new Set<string>();
  for (const m of res.parsed_output.mappings) {
    const k = m.answer_key;
    // Value always comes from the customer's own answers, never from the model.
    if (k && k in answers && !used.has(k) && fields.some((f) => f.label === m.field_label)) {
      out[m.field_label] = answers[k];
      used.add(k);
    }
  }
  return out;
}

export async function buildAnswerSheet(
  program: Program,
  fields: FormField[],
  answers: Record<string, string>,
  opts: { mapper?: ClaudeMapper } = {},
): Promise<AnswerSheet> {
  const canon = canonicalAnswers(answers);
  const usedKeys = new Set<string>();
  const values = new Map<FormField, { value: string; by: AnswerRow["matched_by"] }>();

  // 1) Deterministic: fixture key, then label words.
  for (const f of fields) {
    if (f.kind === "upload") continue;
    const k = (f.key && canon.has(f.key) ? f.key : null) ?? keyForLabel(f.label);
    if (k && canon.has(k)) {
      values.set(f, { value: canon.get(k)!, by: f.key === k ? "key" : "label" });
      usedKeys.add(k);
    }
  }

  // 2) Optional Claude pass, only with a key, only for leftovers.
  const leftoverFields = fields.filter((f) => f.kind !== "upload" && !values.has(f) && f.filled_by !== "contractor");
  const leftoverAnswers: Record<string, string> = {};
  for (const [k, v] of canon) if (!usedKeys.has(k)) leftoverAnswers[k] = v;
  const mapper = opts.mapper ?? (process.env.ANTHROPIC_API_KEY ? claudeMap : null);
  if (mapper && leftoverFields.length && Object.keys(leftoverAnswers).length) {
    try {
      const mapped = await mapper(leftoverFields, leftoverAnswers);
      const allowed = new Set(Object.values(leftoverAnswers));
      for (const f of leftoverFields) {
        const v = mapped[f.label];
        if (typeof v === "string" && allowed.has(v)) values.set(f, { value: v, by: "claude" });
      }
    } catch {
      // Claude pass is optional; the deterministic sheet stands on its own. Answers are not logged.
    }
  }

  const rows: AnswerRow[] = fields.map((f) => {
    const hit = values.get(f);
    let status: RowStatus;
    if (f.kind === "upload") status = "needs_upload";
    else if (hit) status = "filled";
    else if (f.filled_by === "contractor") status = "contractor_fills";
    else status = "missing";
    const value = hit?.value ?? null;
    return { label: f.label, value, status, copyText: value ?? "", required: f.required, ...(hit ? { matched_by: hit.by } : {}) };
  });

  const missing = rows.filter((r) => r.required && (r.status === "missing" || r.status === "needs_upload")).map((r) => r.label);

  return {
    program_id: program.program_id,
    portal_url: program.application.portal_url ?? null,
    who_submits: program.application.who_submits,
    rows,
    missing,
    handoff: program.application.who_submits === "contractor",
  };
}

// Fallback when no form fixture exists: use the program's own form_fields, else its documents as uploads.
export function fieldsFromProgram(program: Program): FormField[] {
  const app = program.application;
  if (app.form_fields?.length) return app.form_fields.map((f) => ({ ...f }));
  return (app.documents ?? []).map((d) => ({ label: d, kind: "upload" as const, required: true, filled_by: "unknown" as const, source: "program.application.documents" }));
}
