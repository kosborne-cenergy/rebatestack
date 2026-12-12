// Lane A: the merged program index (seed + every data/program-index*.json), its dedupe, and the demo totals it produces.
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DUPLICATE_OF, indexFiles, loadLayers, mergeIndex, programIndex, type IndexLayer } from "../lib/programIndex";
import { runHybrid } from "../lib/pipeline";
import { checkReport, hardViolations } from "../lib/invariants";
import { programValue } from "../lib/stack";
import type { Program, ProgramIndex, RunInput } from "../lib/types";

before(() => {
  process.env.LEDGER_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "wide-")), "ledger.jsonl");
  delete process.env.TAVILY_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
});

const HP: Omit<RunInput, "zip"> = { goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" };
const ids = (xs: { program: { program_id: string } }[]) => xs.map((x) => x.program.program_id).sort();

// ---- The real merged index: each documented duplicate pair collapses to ONE record ----

const merged = programIndex();
const kept = new Map(merged.programs.map((p) => [p.program_id, p]));
const mergedInto = (dup: string) => Object.entries(merged.merged).find(([, ds]) => ds.includes(dup))?.[0];

for (const [dup, of] of [
  ["apu-heat-pump-hvac", "apu-heat-pump"],
  ["apu-heat-pump-mini-split", "apu-heat-pump"],
  ["smud-heat-pump-hvac-gas-to-electric", "smud-heat-pump-hvac"],
  ["tech-heehra-single-family", "heehra-sf"],
  ["cec-heehra-single-family", "heehra-sf"],
  ["sce-tech-heat-pump-hvac-single-family", "tech-sce-hvac"],
  ["aqmd-go-zero-single-family-hvac", "aqmd-go-zero-sf"],
  ["cec-heehra-multifamily", "tech-heehra-multifamily"],
] as const)
  test(`dedupe: ${dup} merges into ${of}`, () => {
    assert.ok(kept.has(of), `${of} kept`);
    assert.ok(!kept.has(dup), `${dup} not kept separately`);
    assert.equal(mergedInto(dup), of);
  });

test("dedupe: APU $200/ton appears once (hvac + mini-split + seed = one record)", () => {
  assert.equal(merged.programs.filter((p) => p.source_id === "anaheim-pu").length, 1);
});

test("dedupe: seed wins — tech-sce-hvac stays closed, GO ZERO keeps the seed's $1,000", () => {
  assert.equal(kept.get("tech-sce-hvac")!.status, "closed");
  assert.equal(kept.get("aqmd-go-zero-sf")!.amount?.value, 1000);
  assert.equal(kept.get("heehra-sf")!.status, "closed");
  assert.equal(merged.origin["aqmd-go-zero-sf"], "seed");
});

test("dedupe: HEEHRA multifamily CEC (open) vs TECH (closed) resolves to the conservative closed record", () => {
  assert.equal(kept.get("tech-heehra-multifamily")!.status, "closed");
});

test("water heaters stay separate from HVAC and say so in the name", () => {
  for (const id of ["aqmd-go-zero-single-family-water-heater", "aqmd-go-zero-multifamily-water-heater", "smud-heat-pump-water-heater"]) {
    const p = kept.get(id);
    assert.ok(p, `${id} kept`);
    assert.match(p.name, /water heater/i);
    assert.equal(p.goal, "heat_pump");
  }
  assert.ok(kept.has("aqmd-go-zero-sf") && kept.has("aqmd-go-zero-single-family-water-heater"));
});

test("every merged program carries a source_id and ids are unique", () => {
  assert.ok(merged.programs.every((p) => typeof p.source_id === "string" && p.source_id.length > 0));
  assert.equal(new Set(merged.programs.map((p) => p.program_id)).size, merged.programs.length);
});

test("index entries never carry a recheck stamp", () => {
  assert.ok(merged.programs.every((p) => p.recheck === undefined));
});

// ---- mergeIndex rules on synthetic data ----

const prog = (id: string, over: Partial<Program & { source_id?: string }> = {}): Program & { source_id?: string } => ({
  program_id: id,
  name: id,
  agency: "Agency",
  level: "utility",
  goal: "heat_pump",
  amount: { type: "fixed", value: 100 },
  eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: false },
  status: "open",
  status_as_of: null,
  deadline: null,
  requires_preapproval: false,
  contractor: { required: "unknown" },
  application: { who_submits: "unknown", documents: [] },
  cannot_combine_with: [],
  evidence: [{ field: "amount", quote: "q", url: `https://x.gov/${id}`, verified: true }],
  source_id: "src",
  ...over,
});
const layer = (name: string, programs: unknown[], seed = false): IndexLayer => ({ name, seed, built_at: "2026-01-01T00:00:00Z", programs });

test("mergeIndex: same agency + normalized name merges; seed record wins even when it is open", () => {
  const m = mergeIndex([
    layer("seed", [prog("s1", { name: "Heat Pump Rebate!", status: "open" })], true),
    layer("wide", [prog("w1", { name: "heat pump  rebate", status: "unknown" })]),
  ]);
  assert.deepEqual(m.programs.map((p) => p.program_id), ["s1"]);
  assert.equal(m.programs[0].status, "open");
  assert.deepEqual(m.merged, { s1: ["w1"] });
});

test("mergeIndex: same amount URL + same amount merges; without a seed the more conservative status wins", () => {
  const ev = [{ field: "amount", quote: "q", url: "https://www.x.gov/page/", verified: true }];
  const m = mergeIndex([layer("a", [prog("a1", { name: "A", evidence: ev, status: "open" })]), layer("b", [prog("b1", { name: "B", evidence: ev, status: "closed" })])]);
  assert.equal(m.programs.length, 1);
  assert.equal(m.programs[0].program_id, "b1");
  assert.equal(m.programs[0].status, "closed");
});

test("mergeIndex: water heater and HVAC on the same page with the same $500 are NOT merged", () => {
  const ev = [{ field: "amount", quote: "q", url: "https://x.gov/faq", verified: true }];
  const amount = { type: "per_unit" as const, value: 500, unit: "unit" };
  const m = mergeIndex([layer("w", [prog("go-zero-hvac", { name: "GO ZERO HVAC", evidence: ev, amount }), prog("go-zero-water-heater", { name: "GO ZERO Water Heater", evidence: ev, amount })])]);
  assert.equal(m.programs.length, 2);
});

test("mergeIndex: a water-heater record whose name hides it gets '(water heater)'", () => {
  const m = mergeIndex([layer("w", [prog("x-hpwh", { name: "X upgrade" })])]);
  assert.equal(m.programs[0].name, "X upgrade (water heater)");
});

test("mergeIndex: records without source_id or malformed are dropped and reported", () => {
  const m = mergeIndex([layer("w", [prog("ok"), prog("nosrc", { source_id: undefined }), { program_id: "junk" }])]);
  assert.deepEqual(m.programs.map((p) => p.program_id), ["ok"]);
  assert.equal(m.skipped.length, 2);
});

test("mergeIndex: same program_id across files is one record (earlier file wins when statuses tie)", () => {
  const m = mergeIndex([layer("a", [prog("p", { name: "from a" })]), layer("b", [prog("p", { name: "from b" })])]);
  assert.equal(m.programs.length, 1);
  assert.equal(m.programs[0].name, "from a");
});

test("DUPLICATE_OF covers every pair in the wide report", () => {
  for (const id of ["apu-heat-pump-hvac", "apu-heat-pump-mini-split", "smud-heat-pump-hvac-gas-to-electric", "tech-heehra-single-family", "cec-heehra-single-family", "sce-tech-heat-pump-hvac-single-family", "aqmd-go-zero-single-family-hvac", "cec-heehra-multifamily"])
    assert.ok(DUPLICATE_OF[id], id);
});

// ---- Generic loader: any data/program-index.*.json, broken files skipped ----

test("loader: unions every program-index.*.json, skips .report.md and unparseable files, wide first, Ed's last", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "idx-"));
  fs.writeFileSync(path.join(dir, "program-index.wide.json"), JSON.stringify({ built_at: "2026-02-01T00:00:00Z", programs: [prog("w1", { name: "W" })] }));
  fs.writeFileSync(path.join(dir, "program-index.ev-solar.json"), JSON.stringify({ built_at: "2026-03-01T00:00:00Z", programs: [prog("e1", { name: "E", goal: "ev" })] }));
  fs.writeFileSync(path.join(dir, "program-index.regional.json"), "{ not json");
  fs.writeFileSync(path.join(dir, "program-index.wide.report.md"), "# report");
  fs.writeFileSync(path.join(dir, "program-index.json"), JSON.stringify({ programs: [prog("ed1", { name: "Ed" })] }));
  assert.deepEqual(indexFiles(dir), ["program-index.wide.json", "program-index.ev-solar.json", "program-index.regional.json", "program-index.json"]);
  const seed: ProgramIndex = { built_at: "2026-01-01T00:00:00Z", sources: 1, programs: [prog("s1", { name: "S" })] };
  const { layers, skipped } = loadLayers(dir, seed);
  assert.deepEqual(layers.map((l) => l.name), ["seed", "program-index.wide.json", "program-index.ev-solar.json", "program-index.json"]);
  assert.ok(skipped.some((s) => s.startsWith("program-index.regional.json")));
  const m = mergeIndex(layers);
  assert.deepEqual(m.programs.map((p) => p.program_id), ["s1", "w1", "e1", "ed1"]);
  assert.equal(m.built_at, "2026-03-01T00:00:00Z");
});

test("loader: program-index.json holding only seed ids is skipped; a missing data dir is fine", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "idx-"));
  fs.writeFileSync(path.join(dir, "program-index.json"), JSON.stringify({ programs: [prog("s1")] }));
  const seed: ProgramIndex = { built_at: "", sources: 1, programs: [prog("s1")] };
  const { layers, skipped } = loadLayers(dir, seed);
  assert.equal(layers.length, 1);
  assert.ok(skipped[0].includes("only seed ids"));
  assert.equal(loadLayers(path.join(dir, "nope"), seed).layers.length, 1);
});

// ---- Valuation: a per-unit (not per-ton) rate is one unit for one home ----

test("per_unit: $200/ton x 3 tons = $600, but $500/unit (water heater) = $500", () => {
  assert.equal(programValue(prog("t", { amount: { type: "per_unit", value: 200, unit: "ton" } })), 600);
  assert.equal(programValue(prog("u", { amount: { type: "per_unit", value: 500, unit: "unit" } })), 500);
  assert.equal(programValue(prog("h", { amount: { type: "per_unit", value: 500, unit: "heat pump" } })), 500);
});

// ---- Demo totals (owner, single-family, heat_pump, standard) and invariants ----

test("demo totals: 92805 $2,100 · 92618 $1,500 · 95814 $3,000", async () => {
  const a = await runHybrid({ zip: "92805", ...HP }, () => {});
  assert.equal(a.total, 2100);
  assert.deepEqual(ids(a.stack), ["apu-heat-pump", "aqmd-go-zero-sf", "aqmd-go-zero-single-family-water-heater"]);
  assert.equal(a.stack.find((s) => s.program.program_id === "aqmd-go-zero-single-family-water-heater")!.value, 500);

  const i = await runHybrid({ zip: "92618", ...HP }, () => {});
  assert.equal(i.total, 1500);
  assert.deepEqual(ids(i.stack), ["aqmd-go-zero-sf", "aqmd-go-zero-single-family-water-heater"]);
  assert.equal(i.excluded.find((e) => e.program.program_id === "tech-sce-hvac")?.reason, "closed");

  const s = await runHybrid({ zip: "95814", ...HP }, () => {});
  assert.equal(s.total, 3000);
  assert.deepEqual(ids(s.stack), ["smud-heat-pump-hvac"]);
  for (const id of ["smud-heat-pump-water-heater", "smud-heat-pump-hvac-electric-to-electric"])
    assert.equal(s.excluded.find((e) => e.program.program_id === id)?.reason, "unknown_status", id);
  // The merged-away duplicates never show up, stacked or excluded.
  for (const r of [a, i, s])
    for (const dup of Object.keys(DUPLICATE_OF)) assert.ok(![...r.stack, ...r.excluded].some((x) => x.program.program_id === dup), dup);
});

test("business 92805: GO ZERO small business counted once ($4,000), not twice", async () => {
  const r = await runHybrid({ zip: "92805", goal: "heat_pump", applicant: "business_owner", property_type: "commercial", tier: "standard" }, () => {});
  assert.equal(r.total, 4000);
});

for (const [zip, goal] of [["92805", "heat_pump"], ["92618", "heat_pump"], ["95814", "heat_pump"], ["92805", "ev"], ["95814", "ev"]] as const)
  test(`invariants: checkReport passes on ${zip} ${goal}`, async () => {
    const r = await runHybrid({ ...HP, zip, goal }, () => {});
    assert.deepEqual(hardViolations(checkReport(r)), []);
  });
