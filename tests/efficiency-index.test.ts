// data/program-index.efficiency.json: residential efficiency + appliance programs read with Tavily.
// Every record must be goal smb_efficiency, residential (owner; single_family/multifamily), carry a registry source_id,
// and hold an amount whose quote is found verbatim on the recorded page (fixtures/efficiency/pages.json) and contains the figure.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalize, quoteOnPage, quoteCheck, canonUrl } from "../lib/quoteCheck";
import { buildReport } from "../lib/stack";
import type { Program, ProgramIndex } from "../lib/types";

type P = Program & { source_id?: string };
const root = path.join(__dirname, "..");
const index = JSON.parse(fs.readFileSync(path.join(root, "data/program-index.efficiency.json"), "utf8")) as ProgramIndex & { programs: P[] };
const pages = (JSON.parse(fs.readFileSync(path.join(root, "fixtures/efficiency/pages.json"), "utf8")) as { results: { url: string; raw_content: string }[] }).results;
const byUrl = new Map(pages.map((p) => [canonUrl(p.url), normalize(p.raw_content)]));
const registryIds = new Set((JSON.parse(fs.readFileSync(path.join(root, "data/ca-sources.json"), "utf8")).sources as { id: string }[]).map((s) => s.id));

test("efficiency index is non-empty and every record is goal smb_efficiency", () => {
  assert.ok(index.programs.length >= 10, `only ${index.programs.length} programs`);
  for (const p of index.programs) assert.equal(p.goal, "smb_efficiency", p.program_id);
  assert.equal(new Set(index.programs.map((p) => p.program_id)).size, index.programs.length, "duplicate program_id");
});

test("every record is residential: property owner, single_family/multifamily only", () => {
  for (const p of index.programs) {
    assert.ok(p.eligibility.applicant.includes("property_owner"), `${p.program_id} not open to property owners`);
    assert.ok(!p.eligibility.applicant.includes("business_owner"), `${p.program_id} lists business_owner`);
    assert.ok(p.eligibility.property_type.length > 0, `${p.program_id} has no property type`);
    for (const t of p.eligibility.property_type) assert.ok(t === "single_family" || t === "multifamily", `${p.program_id} property type ${t}`);
  }
});

test("every record has a registry source_id", () => {
  for (const p of index.programs) assert.ok(p.source_id && registryIds.has(p.source_id), `${p.program_id} source_id ${p.source_id}`);
});

test("every amount quote is verified verbatim on its recorded page and contains the dollar figure", () => {
  for (const p of index.programs) {
    assert.ok(p.amount && p.amount.value > 0, `${p.program_id} has no amount`);
    const amountQuotes = p.evidence.filter((e) => e.field === "amount");
    assert.ok(amountQuotes.length > 0, `${p.program_id} has no amount quote`);
    const figure = String(p.amount!.value);
    const hit = amountQuotes.some((e) => {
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
    programs.map((p) => [p.program_id, p.amount?.value, p.status]),
    index.programs.map((p) => [p.program_id, p.amount?.value, p.status]),
  );
});

test("income-qualified tiers are flagged on their own records", () => {
  const heehra = index.programs.find((p) => p.program_id === "cec-heehra-multifamily-efficiency");
  assert.ok(heehra, "HEEHRA multifamily record missing");
  assert.equal(heehra.eligibility.income_qualified_only, true);
  const smud = index.programs.find((p) => p.program_id === "smud-induction-gas-to-induction");
  assert.ok(smud);
  assert.equal(smud.eligibility.income_qualified_only, false);
});

// Alternatives: a home gets one option per group, so every member must exclude every other member.
const GROUPS: string[][] = [
  ["smud-induction-electric-to-induction", "smud-induction-gas-to-induction"],
  ["smud-hpwh-gas-to-electric-50gal", "smud-hpwh-gas-to-electric-65gal", "smud-hpwh-gas-to-electric-80gal", "smud-hpwh-electric-to-electric"],
  ["smud-go-electric-smart-panel", "smud-go-electric-smart-panel-meter-replacement", "smud-go-electric-meter-panel-replacement"],
  ["3cren-mhes-heat-pump-water-heater-in-unit", "3cren-mhes-heat-pump-water-heater-central"],
  ["socalgas-heer-tankless-water-heater", "socalgas-heer-storage-water-heater"],
];
const byId = new Map<string, P>(index.programs.map((p) => [p.program_id, p]));

test("every member of an alternatives group lists all the others in cannot_combine_with", () => {
  for (const g of GROUPS)
    for (const id of g) {
      const p = byId.get(id);
      assert.ok(p, `${id} missing`);
      for (const other of g) if (other !== id) assert.ok(p.cannot_combine_with.includes(other), `${id} does not exclude ${other}`);
    }
});

test("SMUD Go Electric circuits are one program capped at the page's $2,000 combined total", () => {
  for (const id of ["smud-go-electric-subpanel", "smud-go-electric-range-circuit", "smud-go-electric-cooktop-circuit", "smud-go-electric-dryer-circuit"])
    assert.ok(!byId.has(id), `${id} should be merged into smud-go-electric-circuits`);
  const c = byId.get("smud-go-electric-circuits");
  assert.ok(c);
  assert.deepEqual([c.amount?.type, c.amount?.value], ["up_to", 2000]);
  assert.ok(c.evidence.some((e) => e.field === "amount" && e.verified && /up to a total of \$2,000/.test(e.quote)));
});

test("Sacramento 95814 owner/single-family/standard: SMUD efficiency stacks one option per group", () => {
  const smud = (index.programs as P[]).filter((p) => p.source_id === "smud");
  const r = buildReport({ zip: "95814", goal: "smb_efficiency", applicant: "property_owner", property_type: "single_family", tier: "standard" }, smud);
  const stacked = new Set(r.stack.map((s) => s.program.program_id));
  for (const g of GROUPS) assert.ok(g.filter((id) => stacked.has(id)).length <= 1, `more than one of ${g.join(", ")} stacked`);
  // Ceiling: each group's best member plus every ungrouped program.
  const grouped = new Set(GROUPS.flat());
  const value = (id: string) => r.stack.find((s) => s.program.program_id === id)?.value ?? byId.get(id)?.amount?.value ?? 0;
  const ceiling =
    GROUPS.filter((g) => g.some((id) => byId.get(id)?.source_id === "smud")).reduce((t, g) => t + Math.max(...g.map(value)), 0) +
    smud.filter((p) => !grouped.has(p.program_id)).reduce((t, p) => t + (p.amount?.value ?? 0), 0);
  assert.ok(r.total <= ceiling, `total ${r.total} > ceiling ${ceiling}`);
  assert.equal(r.total, 12250); // 750 induction + 4,000 HPWH + 2,500 panel + 2,000 circuits + 3,000 seal & insulate
});
