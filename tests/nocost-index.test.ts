// data/program-index.nocost.json: free / no-cost upgrades for income-qualified owners, read with Tavily.
// Every record is income-qualified only, residential (property owner; single_family/multifamily), named "Free upgrades — ...",
// and carries a benefit or amount quote found verbatim on its recorded page (fixtures/nocost/pages.json).
// A record with amount null ("no cost", no dollar figure on the page) must add $0 to every stack, standard or income-qualified.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalize, quoteOnPage, quoteCheck, canonUrl } from "../lib/quoteCheck";
import { buildReport, programValue } from "../lib/stack";
import type { Program, ProgramIndex, Tier } from "../lib/types";

type P = Program & { source_id?: string; notes?: string };
const root = path.join(__dirname, "..");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const index = read("data/program-index.nocost.json") as ProgramIndex & { programs: P[] };
const pages = (read("fixtures/nocost/pages.json") as { results: { url: string; raw_content: string }[] }).results;
const byUrl = new Map(pages.map((p) => [canonUrl(p.url), normalize(p.raw_content)]));
const onPage = (quote: string, url: string) => {
  const page = byUrl.get(canonUrl(url));
  return !!page && quoteOnPage(quote, page);
};
const sourceIds = new Set([
  ...(read("data/ca-sources.json").sources as { id: string }[]).map((s) => s.id),
  ...(read("data/sources.nocost.json").sources as { id: string }[]).map((s) => s.id),
]);

test("nocost index is non-empty, ids unique, names prefixed, goals as assigned", () => {
  assert.ok(index.programs.length >= 6, `only ${index.programs.length} programs`);
  assert.equal(new Set(index.programs.map((p) => p.program_id)).size, index.programs.length, "duplicate program_id");
  for (const p of index.programs) {
    assert.ok(p.name.startsWith("Free upgrades — "), `${p.program_id} name ${p.name}`);
    assert.equal(p.goal, p.program_id.startsWith("somah-") ? "solar_battery" : "smb_efficiency", p.program_id);
  }
});

test("every record is income-qualified only", () => {
  for (const p of index.programs) assert.equal(p.eligibility.income_qualified_only, true, p.program_id);
});

test("every record is residential: property owner only, single_family/multifamily only", () => {
  for (const p of index.programs) {
    assert.deepEqual(p.eligibility.applicant, ["property_owner"], p.program_id);
    assert.ok(p.eligibility.property_type.length > 0, `${p.program_id} has no property type`);
    for (const t of p.eligibility.property_type) assert.ok(t === "single_family" || t === "multifamily", `${p.program_id} property type ${t}`);
  }
});

test("every record has a source_id in the registry or in the proposed data/sources.nocost.json", () => {
  for (const p of index.programs) assert.ok(p.source_id && sourceIds.has(p.source_id), `${p.program_id} source_id ${p.source_id}`);
});

test("every record carries a benefit or amount quote verified verbatim on its saved page", () => {
  for (const p of index.programs) {
    const hits = p.evidence.filter((e) => (e.field === "benefit" || e.field === "amount") && onPage(e.quote, e.url));
    assert.ok(hits.length > 0, `${p.program_id}: no benefit/amount quote found on its page`);
    if (p.amount === null) {
      assert.ok(p.evidence.some((e) => e.field === "benefit" && e.verified && onPage(e.quote, e.url) && /no[- ]cost|free|no charge|zero cost/i.test(e.quote)),
        `${p.program_id}: null amount needs a verified no-cost/free benefit quote`);
      assert.ok(p.notes?.startsWith("No cost to eligible households: "), `${p.program_id} notes`);
    } else {
      const figure = String(p.amount.value);
      assert.ok(p.evidence.some((e) => e.field === "amount" && onPage(e.quote, e.url) && e.quote.replace(/(\d),(\d)/g, "$1$2").includes(figure)),
        `${p.program_id}: no amount quote with ${figure} on its page`);
    }
  }
});

test("every evidence quote is on its page, and re-running quoteCheck changes nothing", () => {
  for (const p of index.programs) for (const e of p.evidence) assert.ok(e.verified && onPage(e.quote, e.url), `${p.program_id} [${e.field}] not on page: ${e.quote}`);
  const { programs, stats } = quoteCheck(index.programs, pages.map((p) => ({ url: p.url, markdown: p.raw_content })));
  assert.equal(stats.verified, stats.quotes, `${stats.quotes - stats.verified} quotes not found on their pages`);
  assert.equal(stats.amounts_nulled, 0);
  assert.equal(stats.statuses_unknowned, 0);
  assert.deepEqual(
    programs.map((p) => [p.program_id, p.amount?.value ?? null, p.status]),
    index.programs.map((p) => [p.program_id, p.amount?.value ?? null, p.status]),
  );
});

test("null-amount (no-cost) records add $0 to a standard AND an income-qualified stack", () => {
  const nulls = index.programs.filter((p) => p.amount === null);
  assert.ok(nulls.length > 0);
  for (const p of nulls) assert.equal(programValue(p), 0, p.program_id);
  // Force every record open so the status gate cannot be what keeps them out: only the null amount is tested.
  const open = index.programs.map((p) => ({ ...p, status: "open" as const }));
  for (const tier of ["standard", "income_qualified"] as Tier[])
    for (const goal of ["smb_efficiency", "solar_battery"] as const)
      for (const property_type of ["single_family", "multifamily"] as const) {
        const r = buildReport({ zip: "94103", goal, applicant: "property_owner", property_type, tier }, open);
        for (const p of nulls) assert.ok(!r.stack.some((s) => s.program.program_id === p.program_id), `${p.program_id} stacked (${tier})`);
        const expected = r.stack.reduce((t, s) => t + (s.program.amount ? programValue(s.program) : 0), 0);
        assert.equal(r.total, expected, `${tier} ${goal} ${property_type}`);
        if (tier === "standard") assert.equal(r.total, 0, "income-qualified-only records counted on a standard run");
      }
});

test("as shipped, an income-qualified single-family run in 94103 totals $0 (no-cost ESA + unconfirmed Whole Home pilot)", () => {
  const r = buildReport({ zip: "94103", goal: "smb_efficiency", applicant: "property_owner", property_type: "single_family", tier: "income_qualified" }, index.programs);
  assert.equal(r.total, 0);
  const wh = index.programs.find((p) => p.program_id === "sdge-esa-whole-home");
  assert.ok(wh && wh.status === "unknown" && wh.cannot_combine_with.includes("sdge-esa-no-cost"));
});
