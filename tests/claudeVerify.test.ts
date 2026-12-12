import { test, before, beforeEach, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { claudeVerify, applyVerdicts, type ParseFn } from "../lib/claudeVerify";
import { runHybrid, zipRoute, seedMatch, type PipelineDeps } from "../lib/pipeline";
import { buildReport } from "../lib/stack";
import type { Program, RunEvent, RunInput } from "../lib/types";

const KEYS = { a: process.env.ANTHROPIC_API_KEY, t: process.env.TAVILY_API_KEY };
before(() => {
  process.env.LEDGER_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "claudeverify-")), "ledger.jsonl");
});
beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.TAVILY_API_KEY = "test-key";
});
after(() => {
  for (const [k, v] of [["ANTHROPIC_API_KEY", KEYS.a], ["TAVILY_API_KEY", KEYS.t]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

const URL_A = "https://www.example.gov/heat-pump";
const prog = (id: string, url: string): Program => ({
  program_id: id,
  name: `Program ${id}`,
  agency: "Example Utility",
  level: "utility",
  goal: "heat_pump",
  amount: { type: "fixed", value: 1000 },
  eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: false },
  status: "open",
  status_as_of: "2026-12-01",
  deadline: null,
  requires_preapproval: false,
  contractor: { required: "unknown" },
  application: { who_submits: "customer", documents: [] },
  cannot_combine_with: [],
  evidence: [{ field: "amount", quote: "Rebate of $1,000 per heat pump.", url, verified: true }],
});
const PAGE = { url: URL_A, markdown: "# Heat pumps\n\nRebate of $1,000 per heat pump.\n\nApplications are being accepted now through 2027.\n" };
const fake = (programs: { program_id: string; status: "open" | "closed" | "waitlisted" | "unknown"; quote: string }[]): ParseFn => async () => ({ programs });

test("verified open quote adds a verified status evidence", async () => {
  const p = prog("a", URL_A);
  const v = await claudeVerify([p], [PAGE], { parse: fake([{ program_id: "a", status: "open", quote: "Applications are being accepted now through 2027." }]) });
  assert.deepEqual(v, [{ program_id: "a", status: "open", quote: "Applications are being accepted now through 2027.", url: URL_A }]);
  const [out] = applyVerdicts([{ ...p, recheck: { at: "x", result: "confirmed" } }], v);
  const ev = out.evidence.find((e) => e.field === "status");
  assert.ok(ev && ev.verified && ev.url === URL_A);
  assert.equal(out.recheck?.result, "confirmed");
  assert.equal(out.status, "open");
});

test("invented quote (not on the page) is ignored -> unknown, no change", async () => {
  const p = prog("a", URL_A);
  const v = await claudeVerify([p], [PAGE], { parse: fake([{ program_id: "a", status: "closed", quote: "This program is closed to new applications." }]) });
  assert.deepEqual(v, [{ program_id: "a", status: "unknown", quote: null, url: null }]);
  assert.deepEqual(applyVerdicts([p], v), [p]);
});

test("no ANTHROPIC_API_KEY -> [] without calling the model", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  let called = false;
  const v = await claudeVerify([prog("a", URL_A)], [PAGE], { parse: async () => ((called = true), null) });
  assert.deepEqual(v, []);
  assert.equal(called, false);
});

test("timeout -> [] and the call is aborted", async () => {
  let aborted = false;
  const slow: ParseFn = (_b, signal) =>
    new Promise((resolve) => {
      signal.addEventListener("abort", () => (aborted = true));
      setTimeout(() => resolve({ programs: [] }), 500);
    });
  const v = await claudeVerify([prog("a", URL_A)], [PAGE], { parse: slow, timeoutMs: 30 });
  assert.deepEqual(v, []);
  assert.equal(aborted, true);
});

test("thrown error -> []", async () => {
  const v = await claudeVerify([prog("a", URL_A)], [PAGE], { parse: async () => { throw new Error("429"); } });
  assert.deepEqual(v, []);
});

// ---- Pipeline wiring ----
const input: RunInput = { zip: "92805", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" };

function deps(verify: PipelineDeps["verify"], pageText = (url: string) => `page ${url}`): PipelineDeps {
  return {
    discover: zipRoute,
    matchIndex: seedMatch,
    stack: buildReport,
    news: async () => [],
    recheck: async (programs, onUrl) => {
      const urls = [...new Set(programs.map((p) => p.evidence[0].url))];
      urls.forEach((u) => onUrl(u, true));
      return {
        programs: programs.map((p) => ({ ...p, recheck: { at: "now", result: "confirmed" as const } })),
        pages_read: urls.length,
        pages_failed: 0,
        pages: urls.map((u) => ({ url: u, markdown: pageText(u) })),
      };
    },
    verify,
  };
}

test("pipeline: a closed read is advisory — program stays stacked with a visible check note", async () => {
  const events: RunEvent[] = [];
  let seen: string[] = [];
  const report = await runHybrid(input, (e) => events.push(e), deps(async (programs, pages) => {
    seen = programs.map((p) => p.program_id);
    const target = programs.find((p) => p.program_id === "apu-heat-pump")!;
    return [{ program_id: target.program_id, status: "closed", quote: "Funding has been exhausted.", url: pages[0].url }];
  }));
  assert.ok(seen.includes("apu-heat-pump"));
  const st = report.stack.find((s) => s.program.program_id === "apu-heat-pump");
  assert.ok(st, "program stays in the stack");
  assert.match(st!.program.recheck?.note ?? "", /^Check: Claude read this line on the page as closed/);
  const done = events.find((e) => e.type === "stage_done" && e.stage === "claude");
  assert.ok(done && done.type === "stage_done" && done.count === 1);
});

test("pipeline: no ANTHROPIC_API_KEY -> no claude stage, stack unchanged", async () => {
  delete process.env.ANTHROPIC_API_KEY;
  const events: RunEvent[] = [];
  let called = false;
  const report = await runHybrid(input, (e) => events.push(e), deps(async () => ((called = true), [])));
  assert.equal(called, false);
  assert.ok(!events.some((e) => (e.type === "stage_start" || e.type === "stage_done") && e.stage === "claude"));
  assert.equal(report.total, 2100); // APU 600 + GO ZERO HVAC 1000 + GO ZERO water heater 500
});

test("pipeline: verify throws -> run continues, stack unchanged", async () => {
  const report = await runHybrid(input, () => {}, deps(async () => { throw new Error("boom"); }));
  assert.equal(report.total, 2100); // APU 600 + GO ZERO HVAC 1000 + GO ZERO water heater 500
});
