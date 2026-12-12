// Lane B: registry routing, discover(), the what's-new watch. Offline (recorded fixtures only, no API calls).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { discover } from "../lib/discover";
import { classifyHit, news, storedChanges } from "../lib/watch";
import { Budget } from "../lib/budget";
import { runHybrid, defaultDeps } from "../lib/pipeline";
import type { RunInput } from "../lib/types";
import sampleAnaheim from "../fixtures/sample-report.json";
import sampleIrvine from "../fixtures/sample-report-92618.json";

before(() => {
  process.env.LEDGER_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "laneb-")), "ledger.jsonl");
  delete process.env.TAVILY_API_KEY;
  delete process.env.TAVILY_FIXTURES;
});

const base: RunInput = { zip: "92805", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" };
const NOW = new Date("2026-12-12T20:00:00Z");

test("92805 and 92618 route to the same sources + strip as the verified sample reports", async () => {
  for (const [zip, sample] of [["92805", sampleAnaheim], ["92618", sampleIrvine]] as const) {
    const r = await discover({ ...base, zip });
    assert.deepEqual(r.sources, sample.sources_checked, zip);
    assert.deepEqual(r.jurisdiction, sample.jurisdiction, zip);
    assert.equal(r.needs_address_check, false);
  }
});

test("95814 Sacramento: SMUD electric, PG&E gas, Sac Metro AQMD, no address notice", async () => {
  const r = await discover({ ...base, zip: "95814" });
  assert.deepEqual(r.place, { city: "Sacramento", county: "Sacramento", state: "CA" });
  for (const id of ["smud", "pge", "sacmetro-aqmd", "city-sacramento", "sacramento-county"]) assert.ok(r.sources.includes(id), id);
  assert.equal(r.needs_address_check, false);
});

test("Unscripted Orange County ZIP: utility tie is not guessed; address notice shown", async () => {
  const r = await discover({ ...base, zip: "92629" });
  assert.equal(r.place.county, "Orange");
  for (const id of ["sce", "sdge", "anaheim-pu", "socalren"]) assert.ok(!r.sources.includes(id), id);
  assert.ok(r.sources.includes("scaqmd") && r.sources.includes("socalgas"));
  assert.equal(r.needs_address_check, true);
  assert.match(r.address_note ?? "", /unincorporated/);
  assert.ok(r.jurisdiction.some((j) => j.role === "electric" && /confirm/.test(j.name)));
});

test("ZIP in a prefix that straddles counties: state + federal only, address notice", async () => {
  const r = await discover({ ...base, zip: "93001" });
  assert.equal(r.place.county, undefined);
  assert.deepEqual(r.sources, ["irs-energy-credits", "doe-home-rebates", "cpuc", "cec", "tech-clean-ca"]);
  assert.equal(r.needs_address_check, true);
});

test("classifyHit: keeps a dated reopening, drops undated, other-region and off-goal hits", () => {
  const sources = ["cec", "tech-clean-ca", "scaqmd"];
  const hit = (title: string, content: string, url = "https://www.aqmd.gov/x") => ({ title, url, content, score: 0.5 });
  const ok = classifyHit(hit("GO ZERO Phase 2", "Phase 2 of the GO ZERO heat pump rebate portal reopened on November 6, 2026."), base, sources, NOW);
  assert.equal(ok?.kind, "reopened");
  assert.equal(ok?.source_id, "scaqmd");
  assert.equal(ok?.date, "2026-11-06");
  assert.match(ok?.quote ?? "", /reopened on November 6, 2026/);
  assert.equal(classifyHit(hit("Heat pump news", "New heat pump incentives are now available."), base, sources, NOW), null, "undated");
  const sfv = hit("New Electrification Incentives Available in San Fernando Valley Residents", "As of November 2, 2026, $20 million in home electrification incentives are now available", "https://techcleanca.com/about/news/sfv");
  assert.equal(classifyHit(sfv, base, sources, NOW), null, "SFV item is not new for Anaheim");
  assert.equal(classifyHit(sfv, { ...base, zip: "91402" }, sources, NOW)?.kind, "new_program", "but is for a Los Angeles County ZIP");
  assert.equal(classifyHit(hit("EV chargers", "New EV charger rebates now available as of December 1, 2026."), base, sources, NOW), null, "off-goal");
  assert.equal(classifyHit(hit("Heat pump program", "The heat pump rebate is fully reserved as of December 1, 2026."), base, sources, NOW)?.kind, "closed");
});

test("storedChanges: filtered to the ZIP's sources, goal, ZIP prefix and property type", () => {
  const sf = storedChanges(base, (defaultDepsSources["92805"]));
  assert.ok(sf.some((c) => c.source_id === "scaqmd" && c.kind === "reopened"));
  assert.ok(!sf.some((c) => /multifamily/i.test(c.title)), "multifamily item hidden for single-family");
  assert.ok(!sf.some((c) => /San Fernando/.test(c.title)), "SFV item hidden outside 913/914/916");
  assert.ok(sf.every((c) => !("only_zip3" in c) && !("only_property_type" in c)), "internal filter fields stripped");
  const mf = storedChanges({ ...base, property_type: "multifamily" }, defaultDepsSources["92805"]);
  assert.ok(mf.some((c) => /multifamily/i.test(c.title)));
});

const defaultDepsSources: Record<string, string[]> = { "92805": sampleAnaheim.sources_checked };

test("news offline (no key): stored items only, 0 credits", async () => {
  const b = new Budget({ runId: "t", kind: "query" });
  const items = await news(base, defaultDepsSources["92805"], b);
  assert.ok(items.length >= 1);
  assert.equal(b.runCredits, 0);
});

test("news replays the recorded 92805 search from fixtures at 0 credits", async () => {
  process.env.TAVILY_FIXTURES = "replay";
  process.env.TAVILY_FIXTURE_DIR = "fixtures/92805";
  try {
    const b = new Budget({ runId: "t", kind: "query" });
    const items = await news(base, defaultDepsSources["92805"], b);
    assert.ok(items.some((c) => c.source_id === "scaqmd"));
    assert.ok(items.every((c) => c.goals.includes("heat_pump")));
    assert.ok(!items.some((c) => /San Fernando/.test(c.title)));
    assert.equal(b.runCredits, 0);
  } finally {
    delete process.env.TAVILY_FIXTURES;
    delete process.env.TAVILY_FIXTURE_DIR;
  }
});

test("hybrid run with Lane B deps swapped in: Anaheim $1,600, Irvine $1,000 (same as main)", async () => {
  const deps = { ...defaultDeps, discover, news };
  const a = await runHybrid(base, () => {}, deps);
  assert.equal(a.total, 1600);
  assert.ok(a.new_for_you.some((n) => n.source_id === "scaqmd"));
  const i = await runHybrid({ ...base, zip: "92618" }, () => {}, deps);
  assert.equal(i.total, 1000);
  const unknown = await runHybrid({ ...base, zip: "92629" }, () => {}, deps);
  assert.equal(unknown.needs_address_check, true);
});
