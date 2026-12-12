// Lane A. POST /api/answer-sheet  { program_id, answers } -> AnswerSheet JSON (PRD §0 Step 8, X8).
// Prepares an answer sheet only: never submits, never creates accounts, never stores or logs answers.
// Next 16: no `runtime` / `dynamic` exports. Route handlers that read the request are dynamic, on Node, by default.
import seedIndex from "@/fixtures/program-index.seed.json";
import goZeroSf from "@/fixtures/forms/go-zero-sf.json";
import apuHeatPump from "@/fixtures/forms/apu-heat-pump.json";
import { buildAnswerSheet, fieldsFromProgram, type FormField } from "@/lib/answerSheet";
import type { Program } from "@/lib/types";

const FORMS: Record<string, FormField[]> = {
  [goZeroSf.program_id]: goZeroSf.fields as FormField[],
  [apuHeatPump.program_id]: apuHeatPump.fields as FormField[],
};

const NO_STORE = { "cache-control": "no-store" };

export async function POST(req: Request) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: "Send JSON: { program_id, answers }." }, { status: 400, headers: NO_STORE });
  }
  const { program_id, answers } = (body ?? {}) as { program_id?: unknown; answers?: unknown };
  if (typeof program_id !== "string" || !program_id) {
    return Response.json({ error: "program_id is required." }, { status: 400, headers: NO_STORE });
  }
  const program = (seedIndex.programs as unknown as Program[]).find((p) => p.program_id === program_id);
  if (!program) {
    return Response.json({ error: `Unknown program: ${program_id}` }, { status: 400, headers: NO_STORE });
  }
  // Keep only string answers. Nothing here is logged or written to disk.
  const clean: Record<string, string> = {};
  if (answers && typeof answers === "object") {
    for (const [k, v] of Object.entries(answers as Record<string, unknown>)) if (typeof v === "string") clean[k] = v;
  }
  const fields = FORMS[program_id] ?? fieldsFromProgram(program);
  const sheet = await buildAnswerSheet(program, fields, clean);
  return Response.json(sheet, { headers: NO_STORE });
}
