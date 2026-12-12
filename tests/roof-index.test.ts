// data/program-index.roof.json: residential cool roof / roof & attic insulation / attic ventilation programs read with Tavily.
// Every record must be goal smb_efficiency, residential (owner; single_family/multifamily), carry a registry source_id
// (or one proposed in data/sources.roof.json), and hold an amount whose quote is found verbatim on the recorded page
// (fixtures/roof/pages.json) and contains the figure. Per-square-foot rates are per_unit with unit "sq ft".
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalize, quoteOnPage, quoteCheck, canonUrl } from "../lib/quoteCheck";
import type { Program, ProgramIndex } from "../lib/types";

type P = Program & { source_id?: string };
const root = path.join(__dirname, "..");
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
const index = readJson("data/program-index.roof.json") as ProgramIndex & { programs: P[] };
const pages = (readJson("fixtures/roof/pages.json") as { results: { url: string; raw_content: string }[] }).results;
const byUrl = new Map(pages.map((p) => [canonUrl(p.url), normalize(p.raw_content)]));
const registryIds = new Set((readJson("data/ca-sources.json").sources as { id: string }[]).map((s) => s.id));
const proposedIds = new Set((readJson("data/sources.roof.json") as { id: string }[]).map((s) => s.id));

test("roof index is non-empty, every record is goal smb_efficiency and named 'Roof & attic — '", () => {
  assert.ok(index.programs.length >= 4, `only ${index.programs.length} programs`);
  for (const p of index.programs) {
    assert.equal(p.goal, "smb_efficiency", p.program_id);
    assert.ok(p.name.startsWith("Roof & attic — "), `${p.program_id} name ${p.name}`);
  }
  assert.equal(new Set(index.programs.map((p) => p.program_id)).size, index.programs.length, "duplicate program_id");
});

test("every record is residential: property owner, single_family/multifamily only", () => {
  for (const p of index.programs) {
    assert.deepEqual(p.eligibility.applicant, ["property_owner"], `${p.program_id} applicant`);
    assert.ok(p.eligibility.property_type.length > 0, `${p.program_id} has no property type`);
    for (const t of p.eligibility.property_type) assert.ok(t === "single_family" || t === "multifamily", `${p.program_id} property type ${t}`);
    assert.ok(p.evidence.some((e) => e.field === "eligibility" && e.verified), `${p.program_id} has no verified eligibility quote`);
  }
});

test("every record has a registry source_id or a proposed one in data/sources.roof.json", () => {
  for (const p of index.programs) assert.ok(p.source_id && (registryIds.has(p.source_id) || proposedIds.has(p.source_id)), `${p.program_id} source_id ${p.source_id}`);
});

test("every amount quote is verified verbatim on its recorded page and contains the figure", () => {
  for (const p of index.programs) {
    // A percent-of-cost program with no stated cap is shown without a dollar figure (no guessing); its quote is checked below.
    if (p.amount === null && /no single dollar figure/i.test(String((p as { notes?: string }).notes ?? ""))) continue;
    assert.ok(p.amount && p.amount.value > 0, `${p.program_id} has no amount`);
    const figure = String(p.amount!.value);
    const hit = p.evidence
      .filter((e) => e.field === "amount")
      .some((e) => {
        const page = byUrl.get(canonUrl(e.url));
        return !!page && quoteOnPage(e.quote, page) && e.quote.replace(/(\d),(\d)/g, "$1$2").includes(figure);
      });
    assert.ok(hit, `${p.program_id}: no amount quote with ${figure} found on its page`);
  }
});

test("every evidence quote is on its page, and re-running quoteCheck changes nothing", () => {
  for (const p of index.programs) for (const e of p.evidence) assert.equal(e.verified, true, `${p.program_id} [${e.field}] marked unverified`);
  const { programs, stats } = quoteCheck(index.programs, pages.map((p) => ({ url: p.url, markdown: p.raw_content })));
  assert.equal(stats.verified, stats.quotes, `${stats.quotes - stats.verified} quotes not found on their pages`);
  assert.equal(stats.amounts_nulled, 0);
  assert.equal(stats.statuses_unknowned, 0);
  assert.deepEqual(
    programs.map((p) => [p.program_id, p.amount?.type, p.amount?.value, p.amount?.unit, p.status]),
    index.programs.map((p) => [p.program_id, p.amount?.type, p.amount?.value, p.amount?.unit, p.status]),
  );
});

test("per-square-foot rates are per_unit with unit 'sq ft'", () => {
  const sqft = index.programs.filter((p) => p.evidence.some((e) => e.field === "amount" && /per (sq\.? ?ft|square foot)/i.test(e.quote)));
  assert.ok(sqft.length >= 1, "expected at least one per-sq-ft record");
  for (const p of sqft) assert.deepEqual([p.amount?.type, p.amount?.unit], ["per_unit", "sq ft"], p.program_id);
  for (const p of index.programs) if (p.amount?.unit === "sq ft") assert.equal(p.amount.type, "per_unit", p.program_id);
});

test("income-qualified tier is flagged on its own record", () => {
  const ease = index.programs.find((p: P) => p.program_id === "bayren-ease-home-weatherization");
  assert.ok(ease, "BayREN EASE Home record missing");
  assert.equal(ease.eligibility.income_qualified_only, true);
  for (const p of index.programs.filter((x: P) => x.source_id !== "bayren")) assert.equal(p.eligibility.income_qualified_only, false, p.program_id);
});

// Programs already indexed by the efficiency lane (PR #48), the seed and the main index. Same agency + same amount = duplicate.
// The efficiency snapshot below is used until data/program-index.efficiency.json lands on this branch; then the file is read too.
const EFFICIENCY_SNAPSHOT: { program_id: string; agency: string; type: string; value: number; unit?: string }[] = [
  { program_id: "smud-seal-and-insulate", agency: "SMUD", type: "up_to", value: 3000, unit: "project" },
  { program_id: "ladwp-crp-windows", agency: "LADWP", type: "per_unit", value: 2, unit: "sq ft" },
  { program_id: "ladwp-crp-whole-house-fan", agency: "LADWP", type: "fixed", value: 200, unit: "unit" },
  { program_id: "rpu-weatherization-duct-replacement", agency: "Riverside Public Utilities", type: "up_to", value: 150, unit: "system" },
  { program_id: "rpu-weatherization-smart-thermostat", agency: "Riverside Public Utilities", type: "fixed", value: 50, unit: "thermostat" },
  { program_id: "rpu-weatherization-windows-glass-doors", agency: "Riverside Public Utilities", type: "per_unit", value: 1, unit: "sq ft" },
  { program_id: "rpu-weatherization-window-film", agency: "Riverside Public Utilities", type: "per_unit", value: 1, unit: "sq ft" },
];

test("no record duplicates a program already in the efficiency index, the seed or the main indexes", () => {
  const others: { program_id: string; agency: string; type?: string; value?: number; unit?: string }[] = [...EFFICIENCY_SNAPSHOT];
  for (const rel of ["data/program-index.efficiency.json", "data/program-index.json", "data/program-index.wide.json", "fixtures/program-index.seed.json"]) {
    if (!fs.existsSync(path.join(root, rel))) continue;
    for (const p of (readJson(rel) as ProgramIndex).programs)
      others.push({ program_id: p.program_id, agency: p.agency, type: p.amount?.type, value: p.amount?.value, unit: p.amount?.unit });
  }
  const ids = new Set(others.map((o) => o.program_id));
  for (const p of index.programs) {
    assert.ok(!ids.has(p.program_id), `${p.program_id} already indexed elsewhere`);
    const dup = others.find((o) => o.agency === p.agency && o.type === p.amount?.type && o.value === p.amount?.value && o.unit === p.amount?.unit);
    assert.ok(!dup, `${p.program_id} duplicates ${dup?.program_id} (same agency + amount)`);
  }
});

test("cannot_combine_with is symmetric and points only at known programs", () => {
  const byId = new Map(index.programs.map((p) => [p.program_id, p]));
  for (const p of index.programs)
    for (const other of p.cannot_combine_with) {
      const o = byId.get(other);
      assert.ok(o, `${p.program_id} excludes unknown ${other}`);
      assert.ok(o.cannot_combine_with.includes(p.program_id), `${other} does not exclude ${p.program_id}`);
    }
});

// Why the base per-square-foot cent rates (LADWP attic $0.50/$0.30, LADWP cool roof, RPU cool roof $0.10) are held out:
// quoteCheck matches the figure's digits, and "$0.50" does not read as 0.5. Pin the behaviour so the held list is revisited when it changes.
test("held: quoteCheck nulls a cent rate written with a trailing zero (reason the LADWP base attic rate is not indexed)", () => {
  const url = "https://www.ladwp.com/residential-services/programs-and-rebates-residential/attic-insulation-rebate-program";
  const held: Program = {
    ...index.programs.find((p) => p.program_id === "ladwp-airp-launch-special")!,
    program_id: "ladwp-airp-above-r19-held",
    amount: { type: "per_unit", value: 0.5, unit: "sq ft" },
    evidence: [{ field: "amount", quote: "| Above R-19 | $0.50 per sq ft |", url, verified: false }],
  };
  const { programs } = quoteCheck([held], pages.map((p) => ({ url: p.url, markdown: p.raw_content })));
  assert.equal(programs[0].evidence[0].verified, true, "quote should be on the page");
  assert.equal(programs[0].amount, null, "if this fails, quoteCheck now reads $0.50 as 0.5: add the held LADWP/RPU cent rates to the index");
});
