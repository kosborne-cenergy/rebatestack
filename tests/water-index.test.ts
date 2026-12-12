// data/program-index.water.json: residential water-savings rebates read with Tavily from official water-agency pages.
// Every record must be goal smb_efficiency ("home upgrades"), residential, named "Water — ...", carry a source_id that resolves
// in data/ca-sources.json or data/sources.water.json, and hold an amount whose quote is found verbatim on the recorded page
// (fixtures/water/pages.json) and contains the figure. Per-square-foot rates must be per_unit in "sq ft".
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
const index = read("data/program-index.water.json") as Omit<ProgramIndex, "programs"> & { programs: P[] };
const pages = (read("fixtures/water/pages.json") as { results: { url: string; raw_content: string }[] }).results;
const byUrl = new Map(pages.map((p) => [canonUrl(p.url), normalize(p.raw_content)]));
const registry = (read("data/ca-sources.json").sources as { id: string }[]).map((s) => s.id);
const proposed = read("data/sources.water.json") as { id: string; layer: string; domain: string; domains: string[]; covers: Record<string, unknown>; seed_urls: string[] }[];
const sourceIds = new Set([...registry, ...proposed.map((s) => s.id)]);
const byId = new Map<string, P>(index.programs.map((p) => [p.program_id, p]));

test("water index is non-empty, unique, goal smb_efficiency, every name prefixed 'Water — '", () => {
  assert.ok(index.programs.length >= 20, `only ${index.programs.length} programs`);
  assert.equal(byId.size, index.programs.length, "duplicate program_id");
  for (const p of index.programs) {
    assert.equal(p.goal, "smb_efficiency", p.program_id);
    assert.ok(p.name.startsWith("Water — "), `${p.program_id} name ${p.name}`);
  }
});

test("every record is residential: property owner only, single_family/multifamily only, income tier flagged", () => {
  for (const p of index.programs) {
    assert.deepEqual(p.eligibility.applicant, ["property_owner"], p.program_id);
    assert.ok(p.eligibility.property_type.length > 0, `${p.program_id} has no property type`);
    for (const t of p.eligibility.property_type) assert.ok(t === "single_family" || t === "multifamily", `${p.program_id} property type ${t}`);
    assert.equal(typeof p.eligibility.income_qualified_only, "boolean");
    assert.ok(p.evidence.some((e) => e.field === "eligibility"), `${p.program_id} has no eligibility quote`);
  }
});

test("every amount quote is verified verbatim on its recorded page and contains the dollar figure", () => {
  for (const p of index.programs) {
    assert.ok(p.amount && p.amount.value > 0, `${p.program_id} has no amount`);
    const amountQuotes = p.evidence.filter((e) => e.field === "amount");
    assert.ok(amountQuotes.length > 0, `${p.program_id} has no amount quote`);
    const figure = String(p.amount!.value);
    const hit = amountQuotes.some((e) => {
      const page = byUrl.get(canonUrl(e.url));
      return !!page && quoteOnPage(e.quote, page) && new RegExp(`(^|[^0-9.])${figure.replace(".", "\\.")}([^0-9]|$)`).test(e.quote.replace(/(\d),(\d)/g, "$1$2"));
    });
    assert.ok(hit, `${p.program_id}: no amount quote with ${figure} found on its page`);
  }
});

test("every evidence quote is on its page, and re-running quoteCheck changes nothing", () => {
  for (const p of index.programs) for (const e of p.evidence) assert.equal(e.verified, true, `${p.program_id} [${e.field}] marked unverified`);
  const { programs, stats } = quoteCheck(index.programs, pages.map((p) => ({ url: p.url, markdown: p.raw_content })));
  assert.ok(stats.quotes > 0);
  assert.equal(stats.verified, stats.quotes, `${stats.quotes - stats.verified} quotes not found on their pages`);
  assert.equal(stats.amounts_nulled, 0);
  assert.equal(stats.statuses_unknowned, 0);
  assert.deepEqual(
    programs.map((p) => [p.program_id, p.amount?.value, p.status]),
    index.programs.map((p) => [p.program_id, p.amount?.value, p.status]),
  );
});

test("per-square-foot rates are per_unit in 'sq ft', and per_unit is used for nothing else", () => {
  let n = 0;
  for (const p of index.programs) {
    const perSqFt = p.evidence.some((e) => e.field === "amount" && /per (square foot|sq\.? ?ft)|\/sq ft/i.test(e.quote));
    if (perSqFt) {
      n++;
      assert.equal(p.amount!.type, "per_unit", `${p.program_id} is a per-sq-ft rate but typed ${p.amount!.type}`);
    }
    if (p.amount!.type === "per_unit") assert.ok(p.amount!.unit?.startsWith("sq ft"), `${p.program_id} per_unit unit ${p.amount!.unit}`);
  }
  assert.ok(n >= 6, `only ${n} per-sq-ft records`);
});

test("every source_id resolves in data/ca-sources.json or data/sources.water.json; proposed sources are well-formed and new", () => {
  for (const p of index.programs) assert.ok(p.source_id && sourceIds.has(p.source_id), `${p.program_id} source_id ${p.source_id}`);
  for (const s of proposed) {
    assert.ok(!registry.includes(s.id), `${s.id} already in ca-sources.json`);
    assert.ok(s.layer === "utility_muni" || s.layer === "program_administrator", `${s.id} layer ${s.layer}`);
    assert.ok(s.domains.includes(s.domain) && s.seed_urls.length > 0 && Object.keys(s.covers).length > 0, s.id);
    assert.ok(index.programs.some((p) => p.source_id === s.id), `${s.id} proposed but unused`);
  }
});

test("cannot_combine_with is symmetric and points at real records", () => {
  for (const p of index.programs)
    for (const q of p.cannot_combine_with) {
      const other = byId.get(q);
      assert.ok(other, `${p.program_id} excludes missing ${q}`);
      assert.ok(other.cannot_combine_with.includes(p.program_id), `${p.program_id} excludes ${q} but not the reverse`);
    }
});

// An agency's all-in amount (already includes Metropolitan's base) is an alternative to the base; an add-on is separate money.
const ALTERNATIVES: [string, string][] = [
  ["mwd-turf-replacement", "rpu-turf-replacement"],
  ["mwd-clothes-washer", "rpu-clothes-washer"],
  ["mwd-clothes-washer", "western-clothes-washer"],
  ["mwd-premium-he-toilet", "western-premium-he-toilet"],
  ["mwd-weather-based-irrigation-controller", "mwd-soil-moisture-sensor"],
  ["mwd-weather-based-irrigation-controller", "irwd-weather-based-irrigation-controller"],
  ["mwd-rain-barrel", "mwd-cistern"],
];
const ADD_ONS: [string, string][] = [
  ["mwd-turf-replacement", "ladwp-turf-replacement-addon"],
  ["mwd-turf-replacement", "western-turf-replacement-addon"],
  ["mwd-turf-replacement", "mwd-turf-tree-rebate"],
  ["sac-irrigation-upgrade-materials", "sac-smart-irrigation-controller"],
];

test("all-in agency amounts exclude Metropolitan's base; add-ons stack", () => {
  for (const [a, b] of ALTERNATIVES) assert.ok(byId.get(a)?.cannot_combine_with.includes(b), `${a} should exclude ${b}`);
  for (const [a, b] of ADD_ONS) {
    assert.ok(byId.has(a) && byId.has(b), `${a} / ${b} missing`);
    assert.ok(!byId.get(a)!.cannot_combine_with.includes(b), `${a} must stack with ${b}`);
  }
});

test("Riverside 92501 owner/single-family: one rebate per alternatives pair is stacked", () => {
  const rows = index.programs.filter((p) => p.source_id === "mwd-socalwatersmart" || p.source_id === "riverside-pu");
  const r = buildReport({ zip: "92501", goal: "smb_efficiency", applicant: "property_owner", property_type: "single_family", tier: "standard" }, rows);
  const stacked = new Set(r.stack.map((s) => s.program.program_id));
  for (const p of rows) for (const q of p.cannot_combine_with) assert.ok(!(stacked.has(p.program_id) && stacked.has(q)), `${p.program_id} and ${q} both stacked`);
  assert.ok(stacked.has("rpu-clothes-washer") && !stacked.has("mwd-clothes-washer"), "RPU's $285 washer should beat MWD's $85 base");
});
