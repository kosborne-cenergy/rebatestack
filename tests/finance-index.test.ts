// data/program-index.finance.json: California tax + financing options for owners, read with Tavily.
// These are NOT rebates: every record has amount null, a benefit quote found verbatim on its saved page
// (fixtures/finance/pages.json), and notes that say so. A stack over them must contribute $0.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalize, quoteOnPage, quoteCheck, canonUrl } from "../lib/quoteCheck";
import { buildReport } from "../lib/stack";
import type { Applicant, Goal, Program, ProgramIndex, PropertyType, Tier } from "../lib/types";

type P = Program & { source_id?: string; notes?: string };
const root = path.join(__dirname, "..");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const index = read("data/program-index.finance.json") as ProgramIndex & { programs: P[] };
const pages = (read("fixtures/finance/pages.json") as { results: { url: string; raw_content: string }[] }).results;
const byUrl = new Map(pages.map((p) => [canonUrl(p.url), normalize(p.raw_content)]));
const registryIds = new Set((read("data/ca-sources.json").sources as { id: string }[]).map((s) => s.id));
const proposed = read("data/sources.finance.json").sources as { id: string; scope_quote: { quote: string; url: string } }[];
const seed = read("fixtures/program-index.seed.json") as ProgramIndex;

const onPage = (quote: string, url: string) => {
  const page = byUrl.get(canonUrl(url));
  return !!page && quoteOnPage(quote, page);
};

test("finance index is non-empty, ids unique, and every amount is null", () => {
  assert.ok(index.programs.length >= 3, `only ${index.programs.length} programs`);
  assert.equal(new Set(index.programs.map((p) => p.program_id)).size, index.programs.length, "duplicate program_id");
  for (const p of index.programs) assert.equal(p.amount, null, `${p.program_id} carries an amount`);
});

test("name and notes say tax benefit or financing, not a rebate; goals match the measure", () => {
  for (const p of index.programs) {
    const tax = p.name.startsWith("Tax — ");
    const fin = p.name.startsWith("Financing — ");
    assert.ok(tax || fin, `${p.program_id} name prefix: ${p.name}`);
    assert.ok(p.notes?.startsWith(tax ? "Tax benefit, not a rebate: " : "Financing, not a rebate: "), `${p.program_id} notes prefix`);
    assert.equal(p.goal, tax ? "solar_battery" : "smb_efficiency", `${p.program_id} goal`);
    assert.deepEqual(p.eligibility.applicant, ["property_owner"], `${p.program_id} applicant`);
    for (const t of p.eligibility.property_type) assert.ok(t === "single_family" || t === "multifamily", `${p.program_id} property type ${t}`);
  }
});

test("every record has a benefit quote found verbatim on its saved page", () => {
  for (const p of index.programs) {
    const benefit = p.evidence.filter((e) => e.field === "benefit");
    assert.ok(benefit.length > 0, `${p.program_id} has no benefit quote`);
    assert.ok(benefit.some((e) => e.verified && onPage(e.quote, e.url)), `${p.program_id}: benefit quote not on its page`);
  }
});

test("every evidence quote is on its page, and re-running quoteCheck changes nothing", () => {
  for (const p of index.programs) for (const e of p.evidence) assert.ok(e.verified && onPage(e.quote, e.url), `${p.program_id} [${e.field}] not on ${e.url}`);
  const { programs, stats } = quoteCheck(index.programs, pages.map((p) => ({ url: p.url, markdown: p.raw_content })));
  assert.equal(stats.verified, stats.quotes, `${stats.quotes - stats.verified} quotes not found on their pages`);
  assert.equal(stats.statuses_unknowned, 0);
  assert.deepEqual(
    programs.map((p) => [p.program_id, p.amount, p.status]),
    index.programs.map((p) => [p.program_id, p.amount, p.status]),
  );
});

test("status is backed by a quoted line, else unknown", () => {
  for (const p of index.programs)
    if (p.status !== "unknown") assert.ok(p.evidence.some((e) => e.field === "status" && e.verified), `${p.program_id} status ${p.status} has no quote`);
});

test("source_id is a registry id or a proposed source whose statewide scope quote is on its page", () => {
  const proposedIds = new Set(proposed.map((s) => s.id));
  for (const s of proposed) {
    assert.ok(!registryIds.has(s.id), `${s.id} already in data/ca-sources.json`);
    assert.ok(onPage(s.scope_quote.quote, s.scope_quote.url), `${s.id} scope quote not on its page`);
  }
  for (const p of index.programs) assert.ok(p.source_id && (registryIds.has(p.source_id) || proposedIds.has(p.source_id)), `${p.program_id} source_id ${p.source_id}`);
});

test("no ended federal credits and no duplicates of the existing HEEHRA / HOMES records", () => {
  for (const p of index.programs) assert.doesNotMatch(`${p.program_id} ${p.name}`, /25c|25d|heehra|homes\b/i, p.program_id);
});

test("a stack over these contributes $0, alone and next to real rebates", () => {
  const goals: Goal[] = ["solar_battery", "smb_efficiency", "heat_pump", "ev"];
  const types: PropertyType[] = ["single_family", "multifamily", "commercial"];
  const applicants: Applicant[] = ["property_owner", "business_owner"];
  const tiers: Tier[] = ["standard", "income_qualified"];
  for (const goal of goals)
    for (const property_type of types)
      for (const applicant of applicants)
        for (const tier of tiers) {
          const input = { zip: "92805", goal, applicant, property_type, tier };
          const alone = buildReport(input, index.programs);
          assert.equal(alone.total, 0, `${goal}/${property_type}/${applicant}/${tier} total`);
          assert.equal(alone.stack.length, 0, `${goal}/${property_type}/${applicant}/${tier} stacked a finance record`);
          for (const p of index.programs.filter((x) => x.goal === goal))
            assert.ok(alone.excluded.some((e) => e.program.program_id === p.program_id), `${p.program_id} neither stacked nor excluded`);
          const withSeed = buildReport(input, [...(seed.programs as Program[]), ...index.programs]);
          const seedOnly = buildReport(input, seed.programs as Program[]);
          assert.equal(withSeed.total, seedOnly.total, `${goal}/${property_type}/${applicant}/${tier}: finance records changed the total`);
        }
});
