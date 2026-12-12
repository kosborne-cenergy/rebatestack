// Lane C: data/program-index.regional.json (scripts/build-regional-index.ts). Offline, pure: no Tavily, no Claude.
// Every amount quote is re-checked against the saved text of the page it cites (fixtures/regional/cited-pages.json).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { normalize, quoteOnPage, canonUrl } from "../lib/quoteCheck";
import { placeFor, sourceById, sourcesFor } from "../lib/registry";
import { hasVerifiedAmount } from "../lib/stack";
import type { Goal, Program, ProgramIndex } from "../lib/types";

type Indexed = Program & { source_id?: string };
const read = <T>(f: string): T => JSON.parse(fs.readFileSync(path.join(__dirname, "..", f), "utf8")) as T;

const index = read<ProgramIndex>("data/program-index.regional.json");
const programs = index.programs as Indexed[];
const cited = read<{ pages: { url: string; markdown: string }[] }>("fixtures/regional/cited-pages.json");
const pageText = new Map(cited.pages.map((p) => [canonUrl(p.url), normalize(p.markdown)]));
const report = fs.readFileSync(path.join(__dirname, "../data/program-index.regional.report.md"), "utf8");

const ZIPS = ["90012", "94103", "92101", "93721", "92501"];
const GOALS: Goal[] = ["heat_pump", "ev", "solar_battery"];

test("regional index is non-empty and every program carries a registry source_id", () => {
  assert.ok(programs.length > 0);
  for (const p of programs) {
    assert.ok(p.source_id, `${p.program_id}: no source_id`);
    assert.ok(sourceById(p.source_id), `${p.program_id}: source_id ${p.source_id} not in data/ca-sources.json`);
    const host = new URL(p.evidence.find((e) => e.field === "amount")!.url).hostname.replace(/^www\./, "");
    const domain = sourceById(p.source_id)!.domain;
    assert.ok(host === domain || host.endsWith("." + domain), `${p.program_id}: amount page ${host} is not on ${domain}`);
  }
});

test("every program has a verified amount whose quote is on its page and contains the number", () => {
  for (const p of programs) {
    assert.ok(hasVerifiedAmount(p), `${p.program_id}: no verified amount`);
    const amountQuotes = p.evidence.filter((e) => e.field === "amount" && e.verified);
    const digits = String(p.amount!.value);
    assert.ok(
      amountQuotes.some((e) => e.quote.replace(/(\d),(\d)/g, "$1$2").includes(digits)),
      `${p.program_id}: no verified amount quote contains ${digits}`,
    );
  }
});

test("every evidence quote marked verified re-verifies against the saved page it cites", () => {
  let n = 0;
  for (const p of programs)
    for (const e of p.evidence.filter((x) => x.verified)) {
      const page = pageText.get(canonUrl(e.url));
      assert.ok(page, `${p.program_id}: no saved page for ${e.url}`);
      assert.ok(quoteOnPage(e.quote, page), `${p.program_id} [${e.field}] not on ${e.url}: ${e.quote}`);
      n++;
    }
  assert.ok(n >= programs.length * 2, `only ${n} verified quotes checked`);
});

test("every program is residential and for property owners in scope goals", () => {
  for (const p of programs) {
    assert.ok(GOALS.includes(p.goal), `${p.program_id}: goal ${p.goal}`);
    assert.ok(p.eligibility.applicant.includes("property_owner"), `${p.program_id}: not for property owners`);
    assert.ok(p.eligibility.property_type.length > 0, `${p.program_id}: no property type`);
    for (const t of p.eligibility.property_type) assert.ok(t === "single_family" || t === "multifamily", `${p.program_id}: ${t}`);
    assert.ok(p.evidence.some((e) => e.field === "eligibility" && e.verified), `${p.program_id}: no verified eligibility quote`);
    if (p.status !== "unknown") assert.ok(p.evidence.some((e) => e.field === "status" && e.verified), `${p.program_id}: status ${p.status} without a verified quote`);
  }
});

test("no program duplicates one already in the seed, wide or core index", () => {
  const prior = new Set<string>();
  for (const f of ["fixtures/program-index.seed.json", "data/program-index.wide.json", "data/program-index.json"])
    for (const p of read<ProgramIndex>(f).programs) prior.add(p.program_id);
  const ids = programs.map((p) => p.program_id);
  assert.equal(new Set(ids).size, ids.length, "duplicate program_id inside the regional index");
  for (const id of ids) assert.ok(!prior.has(id), `${id} already indexed`);
});

for (const zip of ZIPS) {
  test(`${zip}: at least one regional program routes here, or the report says why not`, () => {
    const place = placeFor(zip);
    const src = new Set(GOALS.flatMap((g) => sourcesFor(place, { goal: g, applicant: "property_owner" })));
    const mine = programs.filter((p) => p.source_id && src.has(p.source_id));
    const reported = report.includes(`| ${zip} ${place.city} |`);
    assert.ok(reported, `${zip} missing from the per-ZIP table`);
    if (mine.length === 0) assert.match(report, new RegExp(`${zip}[^\\n]*(no|\\$0)`), `${zip} has no programs and the report gives no reason`);
    else assert.ok(mine.length > 0);
  });
}
