// data/program-index.seismic.json: California residential earthquake-retrofit grants read with Tavily.
// Every record must be goal smb_efficiency, residential (owner; single_family/multifamily), carry a source_id that exists
// in data/sources.seismic.json or data/ca-sources.json, and hold an amount whose quote is found verbatim on the recorded
// page (fixtures/seismic/pages.json) and contains the figure.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalize, quoteOnPage, quoteCheck, canonUrl } from "../lib/quoteCheck";
import { buildReport } from "../lib/stack";
import type { Program, ProgramIndex } from "../lib/types";

type P = Program & { source_id?: string };
const root = path.join(__dirname, "..");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const index = read("data/program-index.seismic.json") as ProgramIndex & { programs: P[] };
const pages = (read("fixtures/seismic/pages.json") as { results: { url: string; raw_content: string }[] }).results;
const byUrl = new Map(pages.map((p) => [canonUrl(p.url), normalize(p.raw_content)]));
const seismicSources = read("data/sources.seismic.json") as { id: string; covers: Record<string, unknown> }[];
const sourceIds = new Set([...seismicSources.map((s) => s.id), ...(read("data/ca-sources.json").sources as { id: string }[]).map((s) => s.id)]);
const byId = new Map<string, P>(index.programs.map((p) => [p.program_id, p]));

test("seismic index is non-empty, every record is goal smb_efficiency and named 'Earthquake retrofit — '", () => {
  assert.ok(index.programs.length >= 3, `only ${index.programs.length} programs`);
  assert.equal(new Set(index.programs.map((p) => p.program_id)).size, index.programs.length, "duplicate program_id");
  for (const p of index.programs) {
    assert.equal(p.goal, "smb_efficiency", p.program_id);
    assert.ok(p.name.startsWith("Earthquake retrofit — "), `${p.program_id} name ${p.name}`);
  }
});

test("every record is residential: property owner, single_family/multifamily only", () => {
  for (const p of index.programs) {
    assert.deepEqual(p.eligibility.applicant, ["property_owner"], p.program_id);
    assert.ok(p.eligibility.property_type.length > 0, `${p.program_id} has no property type`);
    for (const t of p.eligibility.property_type) assert.ok(t === "single_family" || t === "multifamily", `${p.program_id} property type ${t}`);
  }
});

test("every source_id is in data/sources.seismic.json or data/ca-sources.json", () => {
  for (const p of index.programs) assert.ok(p.source_id && sourceIds.has(p.source_id), `${p.program_id} source_id ${p.source_id}`);
  const ebb = seismicSources.find((s) => s.id === "ca-ebb");
  assert.ok(ebb, "ca-ebb source missing");
  assert.ok(!("statewide" in ebb.covers) && !(ebb.covers.counties as string[] | undefined)?.includes("*"), "EBB is ZIP-limited, not statewide");
});

test("every amount quote is verified verbatim on its recorded page and contains the figure", () => {
  for (const p of index.programs) {
    assert.ok(p.amount && p.amount.value > 0, `${p.program_id} has no amount`);
    const figure = String(p.amount!.value);
    const hit = p.evidence
      .filter((e) => e.field === "amount")
      .some((e) => {
        const page = byUrl.get(canonUrl(e.url));
        return !!page && quoteOnPage(e.quote, page) && new RegExp(`(^|[^0-9.])${figure}([^0-9]|$)`).test(e.quote.replace(/(\d),(\d)/g, "$1$2"));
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

test("EBB: $3,000 standard grant and the income-eligible Supplemental Grant are separate records", () => {
  const std = byId.get("crmp-ebb-standard");
  const sg = byId.get("crmp-ebb-supplemental-income-eligible");
  assert.ok(std && sg);
  assert.deepEqual([std.amount?.type, std.amount?.value, std.eligibility.income_qualified_only], ["up_to", 3000, false]);
  assert.deepEqual([sg.amount?.type, sg.amount?.value, sg.eligibility.income_qualified_only], ["up_to", 7000, true]);
  for (const p of [std, sg]) {
    assert.deepEqual(p.eligibility.property_type, ["single_family"]);
    assert.equal(p.source_id, "ca-ebb");
    assert.equal(p.contractor.required, "approved_list");
    assert.ok(p.evidence.some((e) => e.field === "contractor" && /must choose from the Contractor Directory/.test(e.quote)));
  }
  assert.ok(!std.cannot_combine_with.includes(sg.program_id), "Supplemental Grant is paid on top of the EBB grant");
});

test("status comes only from a verified quote; ESS stays unknown", () => {
  for (const p of index.programs)
    if (p.status !== "unknown") assert.ok(p.evidence.some((e) => e.field === "status" && e.verified), `${p.program_id} status ${p.status} without a status quote`);
  assert.equal(byId.get("crmp-ess-soft-story")?.status, "unknown");
  assert.equal(byId.get("crmp-ess-soft-story")?.eligibility.property_type[0], "single_family");
});

const EMR = [5, 6, 7, 8, 9, 10].map((n) => `crmp-emr-${n}-units`);
test("EMR building-size tiers exclude each other (one tier per building)", () => {
  for (const id of EMR) {
    const p = byId.get(id);
    assert.ok(p, `${id} missing`);
    assert.deepEqual(p.eligibility.property_type, ["multifamily"]);
    for (const other of EMR) if (other !== id) assert.ok(p.cannot_combine_with.includes(other), `${id} does not exclude ${other}`);
  }
});

test("closed EBB registration is excluded; when open, EBB + Supplemental stack to $10,000 for an income-qualified home", () => {
  // Statuses are 'closed' at read time, so the stacker must exclude both EBB records rather than count them.
  const r = buildReport({ zip: "94702", goal: "smb_efficiency", applicant: "property_owner", property_type: "single_family", tier: "income_qualified" }, index.programs);
  const stacked = new Set(r.stack.map((s) => s.program.program_id));
  assert.ok(!stacked.has("crmp-ebb-standard") && !stacked.has("crmp-ebb-supplemental-income-eligible"), "closed EBB registration was stacked");
  const opened: P[] = (index.programs as P[]).map((p): P => (p.source_id === "ca-ebb" ? { ...p, status: "open" } : p));
  const r2 = buildReport({ zip: "94702", goal: "smb_efficiency", applicant: "property_owner", property_type: "single_family", tier: "income_qualified" }, opened.filter((p) => p.source_id === "ca-ebb"));
  assert.equal(r2.total, 10000); // 3,000 EBB + up to 7,000 Supplemental (Northern California brace + bolt maximum)
});
