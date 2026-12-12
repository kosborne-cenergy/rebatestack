import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Program, ProgramIndex } from "../lib/types";

type P = Program & { source_id?: string; notes?: string };
const idx = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/program-index.ev-solar.json"), "utf8")) as Omit<ProgramIndex, "programs"> & { programs: P[] };
const sources = JSON.parse(fs.readFileSync(path.join(__dirname, "../data/ca-sources.json"), "utf8")) as { sources?: { id: string }[] } | { id: string }[];
const ids = new Set((Array.isArray(sources) ? sources : sources.sources ?? []).map((s) => s.id));

test("ev-solar index is non-empty and counts its sources", () => {
  assert.ok(idx.programs.length > 0);
  assert.equal(idx.sources, new Set(idx.programs.map((p) => p.source_id)).size);
});

for (const p of idx.programs) {
  test(`${p.program_id}: goal, source, housing type, verified amount`, () => {
    assert.ok(p.goal === "ev" || p.goal === "solar_battery", `goal ${p.goal}`);
    assert.ok(p.source_id && ids.has(p.source_id), `source_id ${p.source_id} not in data/ca-sources.json`);
    assert.ok(p.eligibility.property_type.length > 0, "property_type empty");
    assert.ok(!p.eligibility.property_type.includes("commercial"), "commercial property type");
    assert.ok(p.eligibility.applicant.includes("property_owner"));
    assert.ok(p.amount, "amount is null");
    const quotes = p.evidence.filter((e) => e.field === "amount" && e.verified);
    assert.ok(quotes.length > 0, "no verified amount quote");
    const digits = String(p.amount.value);
    assert.ok(quotes.some((e) => e.quote.replace(/(\d),(\d)/g, "$1$2").includes(digits)), `amount ${digits} not in any verified amount quote`);
    if (p.status !== "unknown") assert.ok(p.evidence.some((e) => e.field === "status" && e.verified), "status without a verified status quote");
    if (p.eligibility.property_type.length === 2) assert.match(p.notes ?? "", /unrestricted on the page/, "both housing types listed without the unrestricted note");
  });
}

test("income-qualified programs are flagged", () => {
  const iq = new Set(idx.programs.filter((p) => p.eligibility.income_qualified_only).map((p) => p.program_id));
  for (const id of ["sce-pre-owned-ev-rebate-plus", "sce-consumer-assistance-program", "sacmetro-clean-cars-4-all"]) assert.ok(iq.has(id), `${id} not flagged income-qualified`);
  assert.ok(!iq.has("sce-pre-owned-ev-rebate"), "standard pre-owned EV tier must not be income-qualified");
});
