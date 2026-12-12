// Lane A guardrails: invariants on every recorded report, plus one synthetic violation per rule.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Program, Report, RunEvent } from "../lib/types";
import { checkReport, hardViolations } from "../lib/invariants";

const root = path.join(__dirname, "..");
const load = (p: string) => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const isReport = (x: unknown): x is Report =>
  !!x && typeof x === "object" && "input" in x && "stack" in x && "total" in x && "by_level" in x && Array.isArray((x as Report).stack);

function realReports(): { name: string; report: Report }[] {
  const out: { name: string; report: Report }[] = [];
  for (const f of fs.readdirSync(path.join(root, "fixtures")).filter((f) => /^sample-report.*\.json$/.test(f)))
    out.push({ name: `fixtures/${f}`, report: load(`fixtures/${f}`) });
  for (const f of fs.readdirSync(path.join(root, "fixtures/answer-key")).filter((f) => f.endsWith(".json"))) {
    const j = load(`fixtures/answer-key/${f}`);
    if (isReport(j)) out.push({ name: `fixtures/answer-key/${f}`, report: j });
  }
  for (const f of fs.readdirSync(path.join(root, "fixtures/runs")).filter((f) => f.endsWith(".jsonl"))) {
    const lines = fs.readFileSync(path.join(root, "fixtures/runs", f), "utf8").split("\n").filter((l) => l.trim());
    const finals = lines.map((l) => JSON.parse(l) as RunEvent).filter((e) => e.type === "report" && e.final) as Extract<RunEvent, { type: "report" }>[];
    finals.forEach((e, i) => out.push({ name: `fixtures/runs/${f}#final${i}`, report: e.report }));
  }
  return out;
}

const reals = realReports();

test("guardrail corpus is not empty (a green gate must show what it covered)", () => {
  // sample-report.json + sample-report-92618.json + one final per recorded run at least
  assert.ok(reals.length >= 5, `only ${reals.length} reports found: ${reals.map((r) => r.name).join(", ")}`);
  console.log(`invariants: checked ${reals.length} recorded reports: ${reals.map((r) => r.name).join(", ")}`);
});

for (const { name, report } of reals)
  test(`recorded report holds every hard invariant: ${name}`, () => {
    const r = checkReport(report);
    assert.deepEqual(hardViolations(r), [], name);
    assert.equal(r.ok, true);
  });

// ---- Synthetic violations, built off the Anaheim sample (2 stacked programs, total 1600) ----
const base = (): Report => structuredClone(load("fixtures/sample-report.json")) as Report;
const flags = (r: Report, re: RegExp) => {
  const res = checkReport(r);
  assert.equal(res.ok, false, `expected a hard violation, got ${JSON.stringify(res.violations)}`);
  assert.ok(res.violations.some((x) => !x.startsWith("warn:") && re.test(x)), `no violation matching ${re}: ${JSON.stringify(res.violations)}`);
};
const warns = (r: Report, re: RegExp) => {
  const res = checkReport(r);
  assert.ok(res.violations.some((x) => x.startsWith("warn:") && re.test(x)), `no warning matching ${re}: ${JSON.stringify(res.violations)}`);
};

test("base synthetic report is clean", () => assert.deepEqual(hardViolations(checkReport(base())), []));

test("flags total that is not the sum of the stack", () => {
  const r = base();
  r.total += 500;
  flags(r, /sum of stack/);
});

test("flags negative stack value", () => {
  const r = base();
  r.stack[0].value = -100;
  r.total = r.stack.reduce((a, s) => a + s.value, 0);
  flags(r, /negative/);
});

test("flags by_level money the stack does not carry", () => {
  const r = base();
  r.by_level.federal.total = 2000;
  flags(r, /by_level totals/);
});

test("flags wrong goal", () => {
  const r = base();
  r.stack[0].program.goal = "ev";
  flags(r, /goal ev != input goal heat_pump/);
});

test("flags ineligible applicant", () => {
  const r = base();
  r.stack[0].program.eligibility.applicant = ["business_owner"];
  flags(r, /applicant property_owner not eligible/);
});

test("flags ineligible property type", () => {
  const r = base();
  r.stack[0].program.eligibility.property_type = ["commercial"];
  flags(r, /property_type single_family not eligible/);
});

test("flags non-open status", () => {
  for (const s of ["closed", "waitlisted", "unknown"] as const) {
    const r = base();
    r.stack[0].program.status = s;
    flags(r, new RegExp(`status is ${s}`));
  }
});

test("flags unverified or quoteless amount evidence", () => {
  const r = base();
  for (const e of r.stack[0].program.evidence) if (e.field === "amount") e.verified = false;
  flags(r, /no verified amount evidence/);
  const r2 = base();
  for (const e of r2.stack[0].program.evidence) if (e.field === "amount") e.quote = "";
  flags(r2, /no verified amount evidence/);
  const r3 = base();
  r3.stack[0].program.evidence = r3.stack[0].program.evidence.filter((e) => e.field !== "amount");
  flags(r3, /no verified amount evidence/);
});

test("flags income-qualified-only program on a standard-tier run", () => {
  const r = base();
  assert.equal(r.input.tier, "standard");
  r.stack[0].program.eligibility.income_qualified_only = true;
  flags(r, /income-qualified-only/);
  // same program is fine on an income-qualified run
  const r2 = base();
  r2.input.tier = "income_qualified";
  r2.stack[0].program.eligibility.income_qualified_only = true;
  assert.deepEqual(hardViolations(checkReport(r2)), []);
});

function addDup(r: Report, mutate: (p: Program) => void) {
  const copy = structuredClone(r.stack[0]);
  mutate(copy.program);
  r.stack.push(copy);
  r.total = r.stack.reduce((a, s) => a + s.value, 0);
  const bucket = "utility_air";
  r.by_level[bucket].total += copy.value;
}

test("flags duplicate program_id", () => {
  const r = base();
  addDup(r, () => {});
  flags(r, /program_id .* appears twice/);
});

test("flags same agency + normalized name under a different id", () => {
  const r = base();
  addDup(r, (p) => {
    p.program_id = p.program_id + "-wide";
    p.name = "  " + p.name.toUpperCase() + "!";
    for (const e of p.evidence) e.url = "https://www.anaheim.net/other-page";
  });
  flags(r, /share agency \+ name/);
});

test("flags same amount page + same value under a different id and name", () => {
  const r = base();
  addDup(r, (p) => {
    p.program_id = "wide-index-copy";
    p.name = "Totally Different Name";
    p.agency = "Some Other Agency";
  });
  flags(r, /same amount page/);
});

test("flags discovered page on a non-official domain, non-https, or already stacked", () => {
  const r = base();
  (r as Report & { discovered: unknown[] }).discovered = [{ title: "x", url: "https://rebates-blog.example.com/heat-pumps", snippet: "", domain: "rebates-blog.example.com" }];
  flags(r, /not an https URL on an official domain/);
  const r2 = base();
  (r2 as Report & { discovered: unknown[] }).discovered = [{ title: "x", url: "http://www.anaheim.net/heat", snippet: "", domain: "www.anaheim.net" }];
  flags(r2, /not an https URL on an official domain/);
  const r3 = base();
  const stackedUrl = r3.stack[0].program.evidence[0].url;
  (r3 as Report & { discovered: unknown[] }).discovered = [{ title: "x", url: stackedUrl, snippet: "", domain: new URL(stackedUrl).hostname }];
  flags(r3, /same page as a stacked program/);
});

test("accepts official discovered pages (.gov, .ca.gov, .ca.us, registry domain)", () => {
  const r = base();
  (r as Report & { discovered: unknown[] }).discovered = ["https://www.energy.ca.gov/new-page", "https://www.ocgov.com/x", "https://www.cityof.ca.us/y", "https://www.sce.com/z", "https://www.epa.gov/a"].map((url) => ({
    title: "t",
    url,
    snippet: "",
    domain: new URL(url).hostname,
  }));
  assert.deepEqual(hardViolations(checkReport(r)), []);
});

test("warns (does not fail) on a level marked checked with no program or source", () => {
  const r = base();
  r.sources_checked = r.sources_checked.filter((id) => id !== "city-anaheim");
  r.by_level.city.checked = true;
  warns(r, /level city marked checked/);
  assert.equal(checkReport(r).ok, true);
});

test("warns (does not fail) when the hero total exceeds 50,000", () => {
  const r = base();
  r.stack[0].value += 60_000;
  r.total += 60_000;
  r.by_level.utility_air.total += 60_000;
  warns(r, /exceeds 50000/);
  assert.equal(checkReport(r).ok, true);
});
