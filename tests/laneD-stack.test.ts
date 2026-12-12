import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Program, Report, RunInput } from "../lib/types";
import { bestCombination, buildReport, programValue, LANDLORD_LINE, type StackContext } from "../lib/stack";
import { buildChecklist } from "../lib/checklist";
import { gapfill } from "../lib/gapfill";

const root = path.join(__dirname, "..");
const load = (p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));

const anaheim: Report = load("fixtures/sample-report.json");
const irvine: Report = load("fixtures/sample-report-92618.json");
const programsOf = (r: Report): Program[] => [...r.stack.map((s) => s.program), ...r.excluded.map((e) => e.program)];
const ctxOf = (r: Report): StackContext => ({ jurisdiction: r.jurisdiction, sources_checked: r.sources_checked });

function checkKey(report: Report, keyPath: string) {
  const key = load(keyPath).expected;
  assert.equal(report.total, key.total);
  assert.deepEqual(
    report.stack.map((s) => [s.program.program_id, s.value]),
    key.stack.map((s: { program_id: string; value: number }) => [s.program_id, s.value]),
  );
  assert.deepEqual(
    report.excluded.map((e) => [e.program.program_id, e.reason]).sort(),
    key.excluded.map((e: { program_id: string; reason: string }) => [e.program_id, e.reason]).sort(),
  );
  for (const [b, total] of Object.entries(key.by_level)) assert.equal(report.by_level[b as keyof Report["by_level"]].total, total, b);
}

test("Anaheim 92805: APU 3 tons x $200 + GO ZERO $1,000 = $1,600, matches answer key", () => {
  const r = buildReport(anaheim.input, programsOf(anaheim), ctxOf(anaheim));
  assert.equal(r.total, 3 * 200 + 1000);
  checkKey(r, "fixtures/answer-key/92805.json");
  assert.ok(r.warnings.some((w) => w.startsWith("Different filers")));
  assert.ok(r.warnings.some((w) => w.startsWith("Different contractor rules")));
  assert.ok(r.warnings.some((w) => w.includes("assumes a 3+ ton replacement")));
});

test("Irvine 92618: GO ZERO only; SCE/TECH trap excluded, never counted", () => {
  const r = buildReport(irvine.input, programsOf(irvine), ctxOf(irvine));
  assert.equal(r.total, 1000);
  checkKey(r, "fixtures/answer-key/92618.json");
  const trap = r.excluded.find((e) => e.program.program_id === "tech-sce-hvac");
  assert.equal(trap?.reason, "closed");
  assert.ok(!r.stack.some((s) => s.program.program_id === "tech-sce-hvac"));
});

test("business owner, commercial: GO ZERO small business $4,000 + landlord sign-off", () => {
  const programs: Program[] = load("fixtures/answer-key/programs-business-92805.json").programs;
  const input: RunInput = { ...anaheim.input, applicant: "business_owner", property_type: "commercial" };
  const r = buildReport(input, programs, ctxOf(anaheim));
  assert.equal(r.total, 4000);
  checkKey(r, "fixtures/answer-key/business-92805.json");
  assert.ok(r.warnings.includes(LANDLORD_LINE));
  assert.ok(r.checklist.some((s) => /landlord/i.test(s)));
});

// ---- synthetic programs for unit cases ----
function prog(id: string, over: Partial<Program> = {}): Program {
  return {
    program_id: id,
    name: id,
    agency: `${id} agency`,
    level: "utility",
    goal: "heat_pump",
    amount: { type: "fixed", value: 100 },
    eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: false },
    status: "open",
    status_as_of: "2026-12-12",
    deadline: null,
    requires_preapproval: false,
    contractor: { required: "licensed_any" },
    application: { who_submits: "customer", documents: [] },
    cannot_combine_with: [],
    evidence: [{ field: "amount", quote: "$100", url: `https://${id}.example/`, verified: true }],
    ...over,
  };
}
const input: RunInput = { zip: "92805", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" };

test("closed, waitlisted and unknown programs are excluded with reason + clause", () => {
  const clause = { field: "status", quote: "fully reserved", url: "https://x.example/", verified: true };
  const r = buildReport(input, [
    prog("closed", { status: "closed", evidence: [...prog("c").evidence, clause] }),
    prog("wait", { status: "waitlisted" }),
    prog("unk", { status: "unknown" }),
    prog("ok"),
  ]);
  assert.equal(r.total, 100);
  const reasons = Object.fromEntries(r.excluded.map((e) => [e.program.program_id, e.reason]));
  assert.deepEqual(reasons, { closed: "closed", wait: "waitlisted", unk: "unknown_status" });
  assert.equal(r.excluded.find((e) => e.program.program_id === "closed")?.clause?.quote, "fully reserved");
});

test("open program without a verified amount quote is excluded, null amount too", () => {
  const r = buildReport(input, [
    prog("unverified", { evidence: [{ field: "amount", quote: "$500", url: "https://u.example/", verified: false }] }),
    prog("nullamt", { amount: null, evidence: [] }),
  ]);
  assert.equal(r.total, 0);
  assert.deepEqual(r.excluded.map((e) => e.reason), ["no_verified_amount", "no_verified_amount"]);
});

test("ineligible: applicant, property type, income tier; other goals dropped silently", () => {
  const r = buildReport(input, [
    prog("biz", { eligibility: { applicant: ["business_owner"], property_type: ["single_family"], income_qualified_only: false } }),
    prog("mf", { eligibility: { applicant: ["property_owner"], property_type: ["multifamily"], income_qualified_only: false } }),
    prog("iq", { eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: true } }),
    prog("ev", { goal: "ev" }),
  ]);
  assert.deepEqual(r.excluded.map((e) => [e.program.program_id, e.reason]), [["biz", "ineligible"], ["mf", "ineligible"], ["iq", "ineligible"]]);
  const iq = buildReport({ ...input, tier: "income_qualified" }, [prog("iq", { eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: true } })]);
  assert.equal(iq.total, 100);
});

test("amount math: fixed, per_unit x tons, percent_cost x assumed cost with cap, up_to", () => {
  assert.equal(programValue(prog("f")), 100);
  assert.equal(programValue(prog("p", { amount: { type: "per_unit", value: 200, unit: "ton" } })), 600);
  assert.equal(programValue(prog("p", { amount: { type: "per_unit", value: 200, unit: "ton" } }), { tons: 4 }), 800);
  assert.equal(programValue(prog("pc", { amount: { type: "percent_cost", value: 30 } })), 4500);
  assert.equal(programValue(prog("pc", { amount: { type: "percent_cost", value: 30, cap: 2000 } })), 2000);
  assert.equal(programValue(prog("pc", { amount: { type: "percent_cost", value: 0.5 } }), { assumed_project_cost: 10000 }), 5000);
  assert.equal(programValue(prog("u", { amount: { type: "up_to", value: 3000 } })), 3000);
});

test("conflicts: brute force keeps the best subset, losers excluded as conflict", () => {
  // A(500) conflicts with B(400) and C(300); B and C combine to 700 > 500.
  const a = prog("A", { amount: { type: "fixed", value: 500 }, cannot_combine_with: ["B", "C"], evidence: [
    { field: "amount", quote: "$500", url: "https://a.example/", verified: true },
    { field: "cannot_combine_with", quote: "cannot be combined with B or C", url: "https://a.example/", verified: true },
  ] });
  const b = prog("B", { amount: { type: "fixed", value: 400 } });
  const c = prog("C", { amount: { type: "fixed", value: 300 } });
  const d = prog("D", { amount: { type: "fixed", value: 50 } });
  const r = buildReport(input, [a, b, c, d]);
  assert.equal(r.total, 750);
  assert.deepEqual(r.stack.map((s) => s.program.program_id), ["B", "C", "D"]);
  const lost = r.excluded.find((e) => e.program.program_id === "A");
  assert.equal(lost?.reason, "conflict");
  assert.equal(lost?.clause?.quote, "cannot be combined with B or C");
  // one-sided declaration still conflicts
  assert.equal(bestCombination([{ program: b, value: 400 }, { program: prog("E", { cannot_combine_with: ["B"] }), value: 900 }]).length, 1);
});

test("by_level buckets and checked flags", () => {
  const r = buildReport(input, [
    prog("fed", { level: "federal" }),
    prog("st", { level: "regulator" }),
    prog("cty", { level: "city" }),
    prog("air", { level: "air_district" }),
    prog("cca", { level: "cca" }),
  ], { jurisdiction: [{ name: "X County", level: "county" }] });
  assert.deepEqual(
    Object.fromEntries(Object.entries(r.by_level).map(([k, v]) => [k, [v.total, v.checked]])),
    { federal: [100, true], state: [100, true], county: [0, true], city: [100, true], utility_air: [200, true] },
  );
  const empty = buildReport(input, [], { sources_checked: ["irs-energy-credits", "city-irvine"] });
  assert.equal(empty.by_level.federal.checked, true);
  assert.equal(empty.by_level.city.checked, true);
  assert.equal(empty.by_level.county.checked, false);
  assert.equal(empty.by_level.state.checked, false);
});

test("checklist order: gas rule, reservation, contractor, permit, install, photos/docs, who files", () => {
  const steps = buildReport(anaheim.input, programsOf(anaheim), ctxOf(anaheim)).checklist;
  const idx = (re: RegExp) => steps.findIndex((s) => re.test(s));
  const order = [/gas or propane/i, /contractor/i, /permit/i, /^Install/, /Photograph/, /You apply to Anaheim Public Utilities/, /to South Coast AQMD for GO ZERO/];
  const positions = order.map(idx);
  assert.ok(positions.every((p) => p >= 0), JSON.stringify({ steps, positions }));
  assert.deepEqual([...positions].sort((x, y) => x - y), positions, JSON.stringify(steps));
  assert.match(steps[steps.length - 2], /within 1 year of purchase/);

  const pre = buildChecklist([prog("R", { requires_preapproval: true, contractor: { required: "approved_list" } })], input);
  assert.ok(/Reserve funds/.test(pre[0]) && /approved list/.test(pre[1]), JSON.stringify(pre));
});

test("gapfill stub returns programs unchanged and emits the gapfill stage", async () => {
  const events: string[] = [];
  const ps = [prog("A")];
  const out = await gapfill(ps, (e) => events.push(`${e.type}:${"stage" in e ? e.stage : ""}`));
  assert.equal(out, ps);
  assert.deepEqual(events, ["stage_start:gapfill", "stage_done:gapfill"]);
});
