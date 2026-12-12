// data/program-index.wildfire.json: wildfire home-hardening programs read with Tavily from official pages.
// Every record: goal smb_efficiency, residential (property owner; single_family/multifamily), a source_id in
// data/sources.wildfire.json whose covers.counties is explicit, and every quote verbatim on its saved page
// (fixtures/wildfire/pages.json). A record with no dollar figure carries a verified "benefit" quote instead.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalize, quoteOnPage, quoteCheck, canonUrl } from "../lib/quoteCheck";
import { placeFor } from "../lib/registry";
import type { Program, ProgramIndex } from "../lib/types";
import type { Source } from "../lib/registry";

type P = Program & { source_id?: string; notes?: string };
type S = Source & { covers_evidence?: { url: string; quote: string }[] };
const root = path.join(__dirname, "..");
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(root, f), "utf8"));
const index = read("data/program-index.wildfire.json") as Omit<ProgramIndex, "programs"> & { programs: P[] };
const sources = (read("data/sources.wildfire.json") as { sources: S[] }).sources;
const pages = (read("fixtures/wildfire/pages.json") as { results: { url: string; raw_content: string }[] }).results;
const byUrl = new Map(pages.map((p) => [canonUrl(p.url), normalize(p.raw_content)]));
const onPage = (url: string, quote: string) => {
  const page = byUrl.get(canonUrl(url));
  return !!page && quoteOnPage(quote, page);
};
const sourceById = new Map(sources.map((s) => [s.id, s]));
const byId = new Map(index.programs.map((p) => [p.program_id, p]));

test("wildfire index is non-empty, named, and every record is goal smb_efficiency", () => {
  assert.ok(index.programs.length >= 5, `only ${index.programs.length} programs`);
  assert.equal(new Set(index.programs.map((p) => p.program_id)).size, index.programs.length, "duplicate program_id");
  for (const p of index.programs) {
    assert.equal(p.goal, "smb_efficiency", p.program_id);
    assert.ok(p.name.startsWith("Wildfire hardening — "), `${p.program_id} name prefix`);
  }
});

test("every record is residential: property owner, single_family/multifamily only", () => {
  for (const p of index.programs) {
    assert.deepEqual(p.eligibility.applicant, ["property_owner"], p.program_id);
    assert.ok(p.eligibility.property_type.length > 0, `${p.program_id} has no property type`);
    for (const t of p.eligibility.property_type) assert.ok(t === "single_family" || t === "multifamily", `${p.program_id} property type ${t}`);
  }
});

test("every source_id resolves to a wildfire source with explicit counties, each quoted on its page", () => {
  const caIds = new Set((read("data/ca-sources.json").sources as { id: string }[]).map((s) => s.id));
  for (const s of sources) {
    assert.ok(!caIds.has(s.id), `${s.id} collides with data/ca-sources.json`);
    assert.ok(!s.covers.statewide && !s.covers.national, `${s.id} claims statewide/national coverage`);
    const counties = s.covers.counties ?? [];
    assert.ok(counties.length > 0 && !counties.includes("*"), `${s.id} has no explicit counties`);
    assert.ok(s.goals.includes("smb_efficiency"), s.id);
    const ev = s.covers_evidence ?? [];
    assert.ok(ev.length > 0, `${s.id} has no covers_evidence`);
    for (const e of ev) assert.ok(onPage(e.url, e.quote), `${s.id}: covers quote not on page: ${e.quote}`);
    // Each listed county is named in a coverage quote (the San Diego sources name the county itself).
    const quoted = normalize(ev.map((e) => e.quote).join(" "));
    for (const c of counties) assert.ok(quoted.includes(normalize(c)), `${s.id}: ${c} not named in its coverage quotes`);
  }
  for (const p of index.programs) assert.ok(p.source_id && sourceById.has(p.source_id), `${p.program_id} source_id ${p.source_id}`);
});

test("area-limited programs say so in notes (confirm your address)", () => {
  for (const p of index.programs) assert.match(p.notes ?? "", /confirm your address|Countywide in San Diego County/i, p.program_id);
});

test("every amount quote is verified on its page and contains the figure; null amounts carry a verified benefit quote", () => {
  for (const p of index.programs) {
    if (p.amount) {
      assert.ok(p.amount.value > 0, p.program_id);
      const figure = String(p.amount.value);
      const hit = p.evidence.some(
        (e) => e.field === "amount" && onPage(e.url, e.quote) && e.quote.replace(/(\d),(\d)/g, "$1$2").includes(figure),
      );
      assert.ok(hit, `${p.program_id}: no amount quote with ${figure} found on its page`);
    } else {
      assert.ok(p.evidence.some((e) => e.field === "benefit" && onPage(e.url, e.quote)), `${p.program_id}: null amount without a verified benefit quote`);
      assert.ok((p.notes ?? "").length > 0, `${p.program_id}: null amount without notes`);
    }
  }
  for (const id of ["fscsdc-defensible-space-assistance", "fscsdc-compliance-assistance"]) assert.match(byId.get(id)?.notes ?? "", /^No cost/, id);
});

test("every evidence quote is on its page, and re-running quoteCheck changes nothing", () => {
  for (const p of index.programs) for (const e of p.evidence) assert.equal(e.verified, true, `${p.program_id} [${e.field}] marked unverified`);
  const { programs, stats } = quoteCheck(index.programs, pages.map((p) => ({ url: p.url, markdown: p.raw_content })));
  assert.equal(stats.verified, stats.quotes, `${stats.quotes - stats.verified} quotes not found on their pages`);
  assert.equal(stats.amounts_nulled, 0);
  assert.equal(stats.statuses_unknowned, 0);
  assert.deepEqual(
    programs.map((p) => [p.program_id, p.amount?.value ?? null, p.status]),
    index.programs.map((p) => [p.program_id, p.amount?.value ?? null, p.status]),
  );
});

test("income tiers are separate records and exclude each other", () => {
  const iq = byId.get("cwmp-hardening-iq-le120ami");
  const cs = byId.get("cwmp-hardening-cost-share-gt120ami");
  assert.ok(iq && cs);
  assert.equal(iq.eligibility.income_qualified_only, true);
  assert.equal(cs.eligibility.income_qualified_only, false);
  assert.deepEqual([iq.amount?.type, iq.amount?.value], ["up_to", 40000]);
  assert.equal(cs.amount, null);
  assert.ok(iq.cannot_combine_with.includes(cs.program_id) && cs.cannot_combine_with.includes(iq.program_id));
});

test("closed programs rest on a verified status quote", () => {
  for (const id of ["sdcounty-cwmp-hardening-iq-le120ami", "fscsdc-defensible-space-assistance", "fscsdc-compliance-assistance"]) {
    const p = byId.get(id);
    assert.ok(p, id);
    assert.equal(p.status, "closed", id);
    assert.ok(p.evidence.some((e) => e.field === "status" && /not accepting|closed/i.test(e.quote) && onPage(e.url, e.quote)), id);
  }
});

test("per-ZIP coverage: only San Diego (92101) of the demo/test ZIPs gets wildfire programs", () => {
  const expected: Record<string, string[]> = {
    "92805": [], "92618": [], "95814": [], "90012": [], "94103": [], "93721": [], "92501": [],
    "92101": ["sdcounty-cwmp-hardening-iq-le120ami", "fscsdc-defensible-space-assistance", "fscsdc-compliance-assistance"],
  };
  for (const [zip, ids] of Object.entries(expected)) {
    const county = placeFor(zip).county;
    const got = index.programs.filter((p) => county && sourceById.get(p.source_id!)?.covers.counties?.includes(county)).map((p) => p.program_id);
    assert.deepEqual(got.sort(), [...ids].sort(), `${zip} (${county})`);
  }
});
