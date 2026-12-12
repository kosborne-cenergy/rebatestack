import { test, before, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runHybrid, defaultDeps, filterDiscovered, type PipelineDeps } from "../lib/pipeline";
import type { SearchHit, SearchParams } from "../lib/tavily";
import type { Report, RunEvent, RunInput } from "../lib/types";
import { discoveredCards } from "../lib/ui/viewModel";

before(() => {
  process.env.LEDGER_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "discovered-")), "ledger.jsonl");
  delete process.env.TAVILY_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
});
afterEach(() => {
  delete process.env.TAVILY_API_KEY;
});

const base: RunInput = { zip: "92805", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" };

async function run(over: Partial<RunInput>, deps: PipelineDeps = defaultDeps) {
  const events: RunEvent[] = [];
  const report = await runHybrid({ ...base, ...over }, (e) => events.push(e), deps);
  return { report, events };
}

test("honesty by goal: 92805 EV has no indexed sources, so no level is 'checked' and total is 0", async () => {
  const { report } = await run({ goal: "ev" });
  assert.equal(report.total, 0);
  for (const [lvl, v] of Object.entries(report.by_level)) assert.equal(v.checked, false, `${lvl} should not be checked for EV`);
  assert.deepEqual(report.sources_checked, []);
});

test("honesty by goal: 92805 heat pump unchanged (federal, state, utility_air checked; total 2100)", async () => {
  const { report } = await run({});
  assert.equal(report.total, 2100);
  assert.equal(report.by_level.federal.checked, true);
  assert.equal(report.by_level.state.checked, true);
  assert.equal(report.by_level.utility_air.checked, true);
  assert.equal(report.by_level.county.checked, false);
  assert.equal(report.by_level.city.checked, false);
});

test("discover stage is skipped without TAVILY_API_KEY: no stage row, no search call, empty discovered", async () => {
  let called = 0;
  const deps: PipelineDeps = { ...defaultDeps, officialSearch: async () => { called++; return { ok: true, query: "", results: [], ms: 0 }; } };
  const { report, events } = await run({}, deps);
  assert.equal(called, 0);
  assert.ok(!events.some((e) => (e.type === "stage_start" || e.type === "stage_done") && e.stage === "discover"));
  assert.deepEqual(report.discovered, []);
  assert.deepEqual(discoveredCards(report), []);
});

const hit = (url: string, title = "A page", content = "Rebates for residents."): SearchHit => ({ url, title, content, score: 0.5 });

test("filterDiscovered drops non-official, PDF, non-https and already-cited URLs; trims snippet to 220", () => {
  const long = "x".repeat(400);
  const out = filterDiscovered(
    [
      hit("https://www.anaheim.net/heat-pump-rebate", "Anaheim rebate", long),
      hit("https://example.com/rebates"),
      hit("https://www.energy.ca.gov/programs/thing.pdf"),
      hit("http://www.cityofx.ca.us/rebates"),
      hit("https://www.cityofx.ca.us/rebates"),
      hit("https://www.cityofx.ca.us/rebates/"),
      hit("https://already.ca.gov/cited"),
      hit("https://sub.anaheim.net/x"),
    ],
    ["anaheim.net"],
    new Set(["https://already.ca.gov/cited"].map((u) => u)),
  );
  const urls = out.map((o) => o.url);
  assert.ok(urls.includes("https://www.anaheim.net/heat-pump-rebate"));
  assert.ok(urls.includes("https://www.cityofx.ca.us/rebates"));
  assert.ok(urls.includes("https://sub.anaheim.net/x"));
  assert.ok(!urls.some((u) => u.includes("example.com")));
  assert.ok(!urls.some((u) => u.endsWith(".pdf")));
  assert.ok(!urls.some((u) => u.startsWith("http://")));
  assert.equal(urls.filter((u) => u.includes("cityofx")).length, 1, "trailing-slash duplicate dropped");
  assert.ok(out.every((o) => o.snippet.length <= 220));
  assert.equal(out[0].domain, "anaheim.net");
});

test("discover with a key (mocked search): items listed, cited URLs excluded, total and stack unchanged", async () => {
  const { report: baseline } = await run({});
  const cited = baseline.stack[0].program.evidence[0].url;
  process.env.TAVILY_API_KEY = "test-key";
  const seen: SearchParams[] = [];
  const deps: PipelineDeps = {
    ...defaultDeps,
    recheck: async (programs) => ({ programs, pages_read: 0, pages_failed: 0 }),
    news: async () => [],
    officialSearch: async (p) => {
      seen.push(p);
      return {
        ok: true,
        query: p.query,
        ms: 1,
        usage: { credits: 1 },
        results: [
          hit(cited, "Already cited"),
          hit("https://www.anaheim.net/new-program", "New Anaheim page"),
          hit("https://www.contractor-ads.com/heat-pumps", "Ad"),
          hit("https://www.aqmd.gov/docs/flyer.pdf", "Flyer"),
        ],
      };
    },
  };
  const { report, events } = await run({}, deps);
  assert.equal(seen.length, 1, "exactly one search");
  assert.equal(seen[0].max_results, 8);
  assert.ok(seen[0].query.includes("Anaheim"));
  assert.ok(seen[0].include_domains && seen[0].include_domains.length > 0);
  assert.deepEqual((report.discovered ?? []).map((d) => d.url), ["https://www.anaheim.net/new-program"]);
  assert.equal(report.total, baseline.total);
  assert.deepEqual(report.stack.map((s) => s.program.program_id).sort(), baseline.stack.map((s) => s.program.program_id).sort());
  const start = events.find((e) => e.type === "stage_start" && e.stage === "discover");
  assert.ok(start && start.type === "stage_start" && start.label.startsWith("Searching official sites for more heat pump programs near Anaheim"));
  assert.ok(events.some((e) => e.type === "url" && e.stage === "discover" && e.url === "https://www.anaheim.net/new-program"));
  assert.equal(discoveredCards(report as Report).length, 1);
});

test("discover search failure: run continues, empty discovered", async () => {
  process.env.TAVILY_API_KEY = "test-key";
  const deps: PipelineDeps = {
    ...defaultDeps,
    recheck: async (programs) => ({ programs, pages_read: 0, pages_failed: 0 }),
    news: async () => [],
    officialSearch: async () => { throw new Error("boom"); },
  };
  const { report } = await run({}, deps);
  assert.deepEqual(report.discovered, []);
  assert.equal(report.total, 2100);
});
