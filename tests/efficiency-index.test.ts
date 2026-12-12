// data/program-index.efficiency.json: residential efficiency + appliance programs read with Tavily.
// Every record must be goal smb_efficiency, residential (owner; single_family/multifamily), carry a registry source_id,
// and hold an amount whose quote is found verbatim on the recorded page (fixtures/efficiency/pages.json) and contains the figure.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalize, quoteOnPage, quoteCheck, canonUrl } from "../lib/quoteCheck";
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
