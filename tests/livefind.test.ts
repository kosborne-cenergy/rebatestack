// Live finder after the answer (pipeline stage "livefind"): a SECOND final report adds only verified,
// tier-matching, non-duplicate live programs; timeout / failure / no keys add nothing. Offline: the finder is mocked.
import { test, before, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runHybrid, defaultDeps, liveAddable, withLivePrograms, LIVEFIND_LABEL, LIVEFIND_NOTE, type PipelineDeps } from "../lib/pipeline";
import { checkReport } from "../lib/invariants";
import { reduceEvents } from "../lib/ui/analysisReducer";
import { heroLine, programCards } from "../lib/ui/viewModel";
import type { LiveResult } from "../lib/liveFinder";
import type { Program, Report, RunEvent, RunInput } from "../lib/types";

const KEYS = { a: process.env.ANTHROPIC_API_KEY, t: process.env.TAVILY_API_KEY };
before(() => {
  process.env.LEDGER_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "livefind-")), "ledger.jsonl");
});
beforeEach(() => {
  process.env.ANTHROPIC_API_KEY = "test-key";
  process.env.TAVILY_API_KEY = "test-key";
});
afterEach(() => {
  for (const [k, v] of [["ANTHROPIC_API_KEY", KEYS.a], ["TAVILY_API_KEY", KEYS.t]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

const input: RunInput = { zip: "92805", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" };
const NEW_URL = "https://www.anaheim.net/new-heat-pump-bonus";

function live(over: Partial<Program> & { amountQuote?: string; amountVerified?: boolean; statusVerified?: boolean } = {}): Program {
  const url = over.evidence?.[0]?.url ?? NEW_URL;
  const { amountQuote = "Residents can receive a $500 bonus for a new heat pump", amountVerified = true, statusVerified = true, ...rest } = over;
  return {
    program_id: "apu-heat-pump-bonus",
    name: "Heat Pump Bonus",
    agency: "Anaheim Public Utilities (live)",
    level: "utility",
    goal: "heat_pump",
    amount: { type: "fixed", value: 500 },
    eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: false },
    status: "open",
    status_as_of: null,
    deadline: null,
    requires_preapproval: false,
    contractor: { required: "unknown" },
    application: { who_submits: "unknown", documents: [] },
    cannot_combine_with: [],
    evidence: [
      { field: "amount", quote: amountQuote, url, verified: amountVerified },
      { field: "status", quote: "Applications are being accepted now", url, verified: statusVerified },
    ],
    ...rest,
  };
}

const quiet: Partial<PipelineDeps> = {
  recheck: async (programs) => ({ programs, pages_read: 0, pages_failed: 0 }),
  news: async () => [],
  officialSearch: async (p) => ({ ok: true, query: p.query, ms: 1, results: [] }),
};

function finder(programs: Program[] | (() => Promise<LiveResult>), calls?: { n: number; known?: unknown }): PipelineDeps["liveFind"] {
  return async (_input, _place, _domains, _budget, trace, opts) => {
    if (calls) {
      calls.n++;
      calls.known = opts?.known;
    }
    if (typeof programs === "function") return programs();
    trace?.onUrl(NEW_URL, true);
    return { programs: programs.map((p) => ({ ...p, source_id: "live:anaheim.net" })), pages: [{ url: NEW_URL, markdown: "page" }], candidates: [] };
  };
}

async function run(deps: PipelineDeps) {
  const events: RunEvent[] = [];
  const report = await runHybrid(input, (e) => events.push(e), deps);
  const finals = events.filter((e): e is Extract<RunEvent, { type: "report" }> => e.type === "report" && e.final).map((e) => e.report);
  return { report, events, finals };
}

test("second final report adds only verified, tier-matching, non-duplicate live programs; totals stay consistent", async () => {
  // Baseline: what the first final report holds (for the duplicate case).
  const { report: baseline } = await run({ ...defaultDeps, ...quiet, liveFind: undefined });
  const indexed = baseline.stack[0].program;
  const calls = { n: 0, known: undefined as unknown };
  const candidates = [
    live(), // the one that should land
    live({ program_id: "unverified", name: "Unverified Bonus", amountVerified: false }),
    live({ program_id: "iq", name: "Income Bonus", eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: true } }),
    live({ program_id: "dup", name: indexed.name, agency: indexed.agency }),
    live({ program_id: "unknown-status", name: "Maybe Bonus", status: "unknown", statusVerified: false }),
    live({ program_id: "wrong-goal", name: "EV Bonus", goal: "ev" }),
    live({ program_id: "commercial", name: "Biz Bonus", eligibility: { applicant: ["business_owner"], property_type: ["commercial"], income_qualified_only: false } }),
  ];
  const { report, events, finals } = await run({ ...defaultDeps, ...quiet, liveFind: finder(candidates, calls) });

  assert.equal(calls.n, 1);
  assert.ok(Array.isArray(calls.known) && (calls.known as unknown[]).length >= baseline.stack.length, "known = the report's programs");
  assert.equal(finals.length, 2, "two final reports");
  const [first, second] = finals;
  assert.equal(first.total, baseline.total, "first answer unchanged by the finder");
  assert.equal(second.total, first.total + 500);
  const liveIds = second.stack.filter((s) => s.program.recheck?.note === LIVEFIND_NOTE).map((s) => s.program.program_id);
  assert.deepEqual(liveIds, ["apu-heat-pump-bonus"]);
  for (const s of first.stack) assert.ok(second.stack.some((x) => x.program.program_id === s.program.program_id), "never displaces a first-answer program");
  const inv = checkReport(second);
  assert.ok(inv.ok, inv.violations.join("; "));
  assert.equal(report, second, "runHybrid returns the last report");

  // Trace: livefind row, after the first final report, with its url event and count.
  const iFinal = events.findIndex((e) => e.type === "report" && e.final);
  const iStart = events.findIndex((e) => e.type === "stage_start" && e.stage === "livefind");
  assert.ok(iStart > iFinal, "livefind starts only after the first answer");
  const start = events[iStart];
  assert.ok(start.type === "stage_start" && start.label === LIVEFIND_LABEL);
  assert.ok(events.some((e) => e.type === "url" && e.stage === "livefind" && e.url === NEW_URL));
  const done = events.find((e) => e.type === "stage_done" && e.stage === "livefind");
  assert.ok(done && done.type === "stage_done" && done.count === 1);

  // UI: the reducer swaps in the second report; the card carries the badge; the hero does not call a live find a "re-check".
  const state = reduceEvents(events);
  assert.equal(state.report, second);
  assert.equal(state.status, "done");
  assert.equal(state.firstReportMs, reduceEvents(events.slice(0, events.findIndex((e) => e.type === "report") + 1)).firstReportMs);
  assert.equal(state.stages.find((s) => s.stage === "livefind")?.urls.length, 1);
  const card = programCards(second).find((c) => c.id === "apu-heat-pump-bonus")!;
  assert.equal(card.foundLive, true);
  assert.equal(card.recheck, null);
  assert.ok(programCards(second).filter((c) => c.id !== card.id).every((c) => !c.foundLive));
  assert.match(heroLine(second, true).sub, /no live re-check/);
});

test("a live find on a page listed under 'discovered' moves it out of discovered (never counted twice)", async () => {
  const deps: PipelineDeps = {
    ...defaultDeps,
    ...quiet,
    officialSearch: async (p) => ({ ok: true, query: p.query, ms: 1, results: [{ title: "New", url: NEW_URL, content: "bonus", score: 1 }] }),
    liveFind: finder([live()]),
  };
  const { finals } = await run(deps);
  assert.equal(finals.length, 2);
  assert.deepEqual((finals[0].discovered ?? []).map((d) => d.url), [NEW_URL]);
  assert.deepEqual(finals[1].discovered, []);
  assert.ok(checkReport(finals[1]).ok);
});

test("nothing addable -> no second report", async () => {
  const { finals, events } = await run({ ...defaultDeps, ...quiet, liveFind: finder([live({ amountVerified: false })]) });
  assert.equal(finals.length, 1);
  const done = events.find((e) => e.type === "stage_done" && e.stage === "livefind");
  assert.ok(done && done.type === "stage_done" && done.count === 0);
});

test("finder timeout -> no second report, stage closes, late url events dropped", async () => {
  let lateTrace: ((u: string, ok: boolean) => void) | undefined;
  const hang: PipelineDeps["liveFind"] = async (_i, _p, _d, _b, trace) => {
    lateTrace = trace?.onUrl;
    return new Promise<LiveResult>(() => {});
  };
  const t0 = Date.now();
  const { finals, events } = await run({ ...defaultDeps, ...quiet, liveFind: hang, liveFindTimeoutMs: 200 });
  assert.ok(Date.now() - t0 < 3_000);
  assert.equal(finals.length, 1);
  const n = events.length;
  lateTrace?.(NEW_URL, true);
  assert.equal(events.length, n, "no events after the stage closed");
  assert.ok(events.some((e) => e.type === "stage_done" && e.stage === "livefind"));
});

test("finder throws -> no second report", async () => {
  const { finals } = await run({ ...defaultDeps, ...quiet, liveFind: finder(async () => { throw new Error("boom"); }) });
  assert.equal(finals.length, 1);
});

test("no keys -> no livefind stage and the finder is never called", async () => {
  for (const drop of ["ANTHROPIC_API_KEY", "TAVILY_API_KEY"] as const) {
    process.env.ANTHROPIC_API_KEY = "test-key";
    process.env.TAVILY_API_KEY = "test-key";
    delete process.env[drop];
    const calls = { n: 0 };
    const { finals, events } = await run({ ...defaultDeps, ...quiet, liveFind: finder([live()], calls) });
    assert.equal(calls.n, 0, `finder not called without ${drop}`);
    assert.equal(finals.length, 1);
    assert.ok(!events.some((e) => (e.type === "stage_start" || e.type === "stage_done" || e.type === "url") && e.stage === "livefind"));
  }
});

test("income-qualified run may add an income-qualified live program", async () => {
  const iqInput: RunInput = { ...input, tier: "income_qualified" };
  const events: RunEvent[] = [];
  const iqProg = live({ eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: true } });
  const report: Report = await runHybrid(iqInput, (e) => events.push(e), { ...defaultDeps, ...quiet, liveFind: finder([iqProg]) });
  assert.ok(report.stack.some((s) => s.program.program_id === iqProg.program_id));
  assert.ok(checkReport(report).ok);
});

test("liveAddable gates each rule on its own (tier, verified amount, verified open status, fit, duplicate)", () => {
  const known = [{ program_id: "apu-x", agency: "APU", name: "Existing", urls: ["https://www.anaheim.net/existing"] }];
  assert.equal(liveAddable(live(), input, known), true);
  const iq = live({ eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: true } });
  assert.equal(liveAddable(iq, input, known), false, "income-qualified on a standard run");
  assert.equal(liveAddable(iq, { ...input, tier: "income_qualified" }, known), true);
  assert.equal(liveAddable(live({ amountVerified: false }), input, known), false);
  assert.equal(liveAddable(live({ statusVerified: false }), input, known), false);
  assert.equal(liveAddable(live({ goal: "ev" }), input, known), false);
  assert.equal(liveAddable(live({ program_id: "apu-x" }), input, known), false, "same program_id");
  assert.equal(liveAddable(live({ agency: "APU", name: "existing" }), input, known), false, "same agency + name");
  const sameUrl = live();
  sameUrl.evidence = sameUrl.evidence.map((e) => ({ ...e, url: "https://anaheim.net/existing/" }));
  assert.equal(liveAddable(sameUrl, input, known), false, "same amount page");
});

test("withLivePrograms: a re-stack that breaks checkReport is never emitted", async () => {
  const { report: first } = await run({ ...defaultDeps, ...quiet, liveFind: undefined });
  const good = withLivePrograms(input, first, [], [live()], (all) => ({
    ...first,
    stack: [...first.stack, { program: all[all.length - 1], value: 500 }],
    total: first.total + 500,
    by_level: { ...first.by_level, utility_air: { total: first.by_level.utility_air.total + 500, checked: true } },
  }));
  assert.ok(good, "consistent re-stack is accepted");
  const bad = withLivePrograms(input, first, [], [live()], (all) => ({
    ...first,
    stack: [...first.stack, { program: all[all.length - 1], value: 500 }],
    total: first.total, // forgot the new money: total != sum of stack
  }));
  assert.equal(bad, null);
});
