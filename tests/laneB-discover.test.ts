// Lane B: registry routing, discover(), the what's-new watch. Offline (recorded fixtures only, no API calls).
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { discover } from "../lib/discover";
import { classifyHit, news, showInTrace, storedChanges } from "../lib/watch";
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

test("hybrid run with Lane B deps swapped in: Anaheim $2,100, Irvine $1,500 (seed + wide index)", async () => {
  const deps = { ...defaultDeps, discover, news };
  const a = await runHybrid(base, () => {}, deps);
  assert.equal(a.total, 2100);
  assert.ok(a.new_for_you.some((n) => n.source_id === "scaqmd"));
  const i = await runHybrid({ ...base, zip: "92618" }, () => {}, deps);
  assert.equal(i.total, 1500);
  const unknown = await runHybrid({ ...base, zip: "92629" }, () => {}, deps);
  assert.equal(unknown.needs_address_check, true);
});

// ---- Registry refresh helpers (scripts/refresh-registry.ts) ----
import { diffSnapshots, mergeSnapshots, normUrl, pageKinds, sourceById, toPages, type PageSnapshot } from "../lib/registry";
import { discoverLive } from "../lib/discover";

test("pageKinds / toPages: seeds always kept; mapped URLs kept only when a path pattern matches; www + slash deduped", () => {
  const tech = sourceById("tech-clean-ca")!;
  assert.deepEqual(pageKinds(tech, "https://techcleanca.com/about/news/some-post"), ["announcement"]);
  const pages = toPages(tech, ["https://www.techcleanca.com/incentives", "https://techcleanca.com/careers", "https://techcleanca.com/heat-pump-data/contractor-data"]);
  const urls = pages.map((p) => normUrl(p.url));
  assert.ok(urls.includes("https://techcleanca.com/incentives"), "seed kept");
  assert.equal(urls.filter((u) => u === "https://techcleanca.com/incentives").length, 1, "www/slash variant deduped");
  assert.ok(!urls.some((u) => u.endsWith("/careers")), "no pattern match: dropped");
  assert.ok(pages.some((p) => p.kinds.includes("contractor")));
});

test("merge + diff: capped samples accumulate (no fake churn); full listings can remove; locale copies ignored", () => {
  const src = { ...sourceById("ladwp")!, seed_urls: [] };
  const snap = (urls: string[], at: string, limit = 3): PageSnapshot => ({
    id: "ladwp", domain: "ladwp.com", root: "https://ladwp.com", mapped_at: at, credits: 0, mapped: urls.length, limit, pages: toPages(src, urls, at),
  });
  const t1 = "2026-12-12T08:00:00Z", t2 = "2026-12-12T16:00:00Z", t3 = "2026-12-12T20:00:00Z";
  const a = snap(["https://ladwp.com/rebates/a", "https://ladwp.com/rebates/b", "https://ladwp.com/rebates/c"], t1);
  assert.deepEqual(diffSnapshots(null, a), { id: "ladwp", previous_at: null, added: [], removed: [] });
  // Capped sample (3 of 3 = limit hit): b and c missing proves nothing; d is new; the /fil/ copy is ignored.
  const b = mergeSnapshots(a, snap(["https://www.ladwp.com/rebates/a/", "https://ladwp.com/rebates/d", "https://ladwp.com/fil/rebates/a"], t2));
  const d1 = diffSnapshots(a, b);
  assert.deepEqual(d1.added.map((p) => p.url), ["https://ladwp.com/rebates/d"]);
  assert.deepEqual(d1.removed, []);
  assert.equal(b.pages.find((p) => p.url.endsWith("/rebates/a"))?.first_seen, t1, "first_seen kept");
  assert.equal(b.pages.find((p) => p.url.endsWith("/rebates/a"))?.last_seen, t2);
  // Full listing (2 < limit 3): pages it no longer has are removed.
  const c = mergeSnapshots(b, snap(["https://ladwp.com/rebates/a", "https://ladwp.com/rebates/d"], t3));
  assert.deepEqual(diffSnapshots(b, c).removed.sort(), ["https://ladwp.com/rebates/b", "https://ladwp.com/rebates/c"]);
});

test("discoverLive 92805: agencies for every source; candidates include the GO ZERO + APU pages, deduped", async () => {
  const d = await discoverLive(base);
  assert.equal(d.agencies.length, sampleAnaheim.sources_checked.length);
  const urls = d.candidates.map((c) => c.url);
  assert.ok(urls.includes("https://www.aqmd.gov/go-zero"));
  assert.ok(urls.some((u) => u.startsWith("https://www.anaheim.net/")));
  assert.equal(new Set(urls.map(normUrl)).size, urls.length);
});

// ---- Fixture recorder (scripts/record.ts) ----
import { planUrls } from "../scripts/record";
import recorded92805 from "../fixtures/92805/manifest.json";

test("record plan for 92805: re-check pages first, deduped, one /extract batch (≤20)", async () => {
  const r = await discover(base);
  const plan = planUrls(r.sources);
  assert.ok(plan.length > 0 && plan.length <= 20);
  assert.equal(plan[0].from, "evidence");
  const firstNonEvidence = plan.findIndex((p) => p.from !== "evidence");
  assert.ok(plan.slice(firstNonEvidence).every((p) => p.from !== "evidence"), "evidence pages come first");
  assert.ok(plan.some((p) => p.url === "https://www.aqmd.gov/go-zero"));
  assert.equal(new Set(plan.map((p) => normUrl(p.url))).size, plan.length);
});

test("recorded 92805 fixture: real pages saved for every GO ZERO + APU evidence URL", () => {
  const ok = new Set(recorded92805.pages.filter((p) => p.ok).map((p) => normUrl(p.url)));
  for (const u of ["https://www.aqmd.gov/go-zero", "https://www.anaheim.net/2579/Heating-Cooling-Systems", "https://www.aqmd.gov/home/go-zero-faqs"]) {
    assert.ok(ok.has(normUrl(u)), u);
  }
});

test("news replays the recorded 92618 search at 0 credits", async () => {
  process.env.TAVILY_FIXTURES = "replay";
  process.env.TAVILY_FIXTURE_DIR = "fixtures/92618";
  try {
    const r = await discover({ ...base, zip: "92618" });
    const b = new Budget({ runId: "t", kind: "query" });
    const items = await news({ ...base, zip: "92618" }, r.sources, b);
    assert.ok(items.some((c) => c.source_id === "scaqmd"));
    assert.equal(b.runCredits, 0);
  } finally {
    delete process.env.TAVILY_FIXTURES;
    delete process.env.TAVILY_FIXTURE_DIR;
  }
});

test("news trace: replayed 92805 search reports every result page; budget refusal reports an error, run continues", async () => {
  process.env.TAVILY_FIXTURES = "replay";
  process.env.TAVILY_FIXTURE_DIR = "fixtures/92805";
  try {
    const r = await discover(base);
    const urls: string[] = [];
    const errors: string[] = [];
    const items = await news(base, r.sources, new Budget({ runId: "t", kind: "query" }), { onUrl: (u, ok) => ok && urls.push(u), onError: (m) => errors.push(m) });
    assert.ok(urls.length > 0, "search results reported");
    assert.ok(urls.every((u) => /^https?:\/\//.test(u)));
    assert.ok(urls.every(showInTrace), "no PDFs or translated copies in the trace");
    assert.deepEqual(errors, []);
    assert.ok(items.some((c) => c.source_id === "scaqmd"));
    // Run cap 0: the search is refused, the trace says why, stored items still come back.
    process.env.TAVILY_RUN_CAP = "0";
    const errs2: string[] = [];
    const items2 = await news(base, r.sources, new Budget({ runId: "t2", kind: "query" }), { onError: (m) => errs2.push(m) });
    assert.match(errs2[0] ?? "", /skipped: run credit cap/);
    assert.ok(items2.length > 0);
  } finally {
    delete process.env.TAVILY_FIXTURES;
    delete process.env.TAVILY_FIXTURE_DIR;
    delete process.env.TAVILY_RUN_CAP;
  }
});

test("showInTrace: drops translated copies and documents, keeps normal pages", () => {
  for (const u of [
    "https://www.pge.com/es/save-energy-and-money/energy-saving-programs/energy-savings-assistance-program.html",
    "https://ladwp.com/zh-hant/residential-services/assistance-programs",
    "https://www.smud.org/hm/Corporate/About-us/News-and-Media",
    "https://www.cityofsacramento.gov/content/dam/portal/clerk/contract-10-day-posting/2026-01710.pdf",
    "https://www.socalgas.com/sites/default/files/2026-03/SCG-HEER-Application.pdf.pdf",
    "https://techcleanca.com/documents/5812/ContractorProjectData_2026-11-10.xlsx",
    "https://example.gov/Flyer.PDF?v=2",
    "https://www.energy.ca.gov/filebrowser/download/10058?fid=10058",
    "https://www.anaheim.net/DocumentCenter/View/70621/Home-Incentives-Program-Application",
    "https://www.smud.org/-/media/Documents/Business-Solutions-and-Rebates/Express-Energy-Solutions-EES/EES-Procedures-Manual-and-Rebates.ashx",
  ]) assert.equal(showInTrace(u), false, u);
  for (const u of [
    "https://cpuc.ca.gov/news-and-updates/all-news/cpuc-provides-additional-incentives-and-framework-for-electric-heat-pump-water-heater-program",
    "https://techcleanca.com/about/news/new-electrification-incentives-available-in-san-fernando-valley-residents",
    "https://www.energy.ca.gov/data-reports/all-publications/energy-research-and-development-reports",
    "https://www.espanol.example.gov/rebates", // "es" inside a word, not a locale prefix
  ]) assert.equal(showInTrace(u), true, u);
});
