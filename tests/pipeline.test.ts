import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runHybrid, defaultDeps, type PipelineDeps } from "../lib/pipeline";
import type { Report, RunEvent, RunInput } from "../lib/types";

before(() => {
  // Keep the credit ledger out of the repo and run offline.
  process.env.LEDGER_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "pipeline-")), "ledger.jsonl");
  delete process.env.TAVILY_API_KEY;
});

const base: RunInput = { zip: "92805", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" };

async function run(over: Partial<RunInput>, deps: PipelineDeps = defaultDeps) {
  const events: RunEvent[] = [];
  const report = await runHybrid({ ...base, ...over }, (e) => events.push(e), deps);
  return { report, events };
}

const ids = (xs: { program: { program_id: string } }[]) => xs.map((x) => x.program.program_id).sort();

test("Anaheim 92805 owner/single-family: $2,100 = APU + GO ZERO HVAC + GO ZERO water heater; HEEHRA and §25C excluded", async () => {
  const { report } = await run({});
  assert.equal(report.total, 2100);
  assert.deepEqual(ids(report.stack), ["apu-heat-pump", "aqmd-go-zero-sf", "aqmd-go-zero-single-family-water-heater"]);
  assert.deepEqual(ids(report.excluded), ["heehra-sf", "irs-25c"]);
  assert.equal(report.by_level.utility_air.total, 2100);
  assert.equal(report.needs_address_check, false);
  assert.ok(report.jurisdiction.some((j) => j.name === "Anaheim Public Utilities"));
  assert.ok(report.sources_checked.includes("anaheim-pu"));
  assert.ok(report.new_for_you.some((n) => n.source_id === "scaqmd"));
  assert.ok(report.read_at && report.registry_refreshed_at);
});

test("Irvine 92618: $1,500 GO ZERO HVAC + water heater; TECH/SCE trap excluded", async () => {
  const { report } = await run({ zip: "92618" });
  assert.equal(report.total, 1500);
  assert.deepEqual(ids(report.stack), ["aqmd-go-zero-sf", "aqmd-go-zero-single-family-water-heater"]);
  const trap = report.excluded.find((e) => e.program.program_id === "tech-sce-hvac");
  assert.ok(trap, "tech-sce-hvac should be excluded");
  assert.equal(trap.reason, "closed");
  assert.ok(!report.stack.some((s) => s.program.program_id === "apu-heat-pump"));
});

test("business_owner/commercial 92805: GO ZERO small business $4,000 in stack", async () => {
  const { report } = await run({ applicant: "business_owner", property_type: "commercial" });
  const smb = report.stack.find((s) => s.program.program_id === "aqmd-go-zero-smb");
  assert.ok(smb);
  assert.equal(smb.value, 4000);
  assert.equal(report.total, 4000);
});

test("unknown ZIP 93101 (not in Lane B table): needs_address_check, statewide sources, no crash", async () => {
  const { report, events } = await run({ zip: "93101" });
  assert.equal(report.needs_address_check, true);
  assert.ok(report.address_note);
  assert.equal(report.total, 0);
  assert.ok(!events.some((e) => e.type === "error"));
  assert.ok(!report.sources_checked.includes("anaheim-pu"));
});

test("event order: stages in sequence, report final=false before final=true, meter before final", async () => {
  const { events } = await run({});
  const reports = events.filter((e): e is Extract<RunEvent, { type: "report" }> => e.type === "report");
  assert.deepEqual(reports.map((r) => r.final), [false, true]);
  const idx = (p: (e: RunEvent) => boolean) => events.findIndex(p);
  const order = ["route", "index", "stack", "recheck", "news"].map((s) => idx((e) => e.type === "stage_start" && e.stage === s));
  assert.ok(order.every((i, k) => i >= 0 && (k === 0 || i > order[k - 1])), `stage order ${order}`);
  assert.ok(idx((e) => e.type === "report" && !e.final) < order[3]);
  assert.ok(idx((e) => e.type === "meter") < idx((e) => e.type === "report" && e.final));
  const meter = events.find((e) => e.type === "meter");
  assert.equal(meter?.type === "meter" && meter.meter.stepped_down_reason, "offline");
});

test("deps are injectable: a recheck that changes a program flows into the final report", async () => {
  const deps: PipelineDeps = {
    ...defaultDeps,
    recheck: async (programs, onUrl) => {
      for (const p of programs) onUrl(p.evidence[0].url, true);
      return {
        programs: programs.map((p) => (p.program_id === "apu-heat-pump" ? { ...p, status: "waitlisted" as const } : p)),
        pages_read: programs.length,
        pages_failed: 0,
      };
    },
  };
  const { report, events } = await run({}, deps);
  const first = events.find((e) => e.type === "report" && !e.final) as { report: Report };
  assert.equal(first.report.total, 2100);
  assert.equal(report.total, 1500);
  assert.equal(events.filter((e) => e.type === "url").length, 3);
  assert.ok(report.excluded.some((e) => e.program.program_id === "apu-heat-pump" && e.reason === "waitlisted"));
});
