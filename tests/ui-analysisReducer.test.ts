import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { analysisReducer, initialAnalysisState, reduceEvents } from "../lib/ui/analysisReducer";
import { buildAnalyzeQuery } from "../lib/ui/useAnalysis";
import type { RunEvent } from "../lib/types";

const fixture = (zip: string): RunEvent[] =>
  fs
    .readFileSync(path.resolve(__dirname, "..", "fixtures", "runs", `${zip}.jsonl`), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as RunEvent);

test("92805 recording folds to a done, final report", () => {
  const events = fixture("92805");
  assert.ok(events.length >= 13, `events: ${events.length}`);
  const s = reduceEvents(events);
  assert.equal(s.status, "done");
  assert.equal(s.reportFinal, true);
  assert.equal(s.report?.total, 1600);
  assert.equal(s.error, null);
  assert.deepEqual(s.notices, []);
  assert.ok(s.meter && ["index", "hybrid"].includes(s.meter.mode), `mode ${s.meter?.mode}`);
  assert.ok(s.startedAt !== null && s.startedAt <= 50, `startedAt ${s.startedAt}`); // recordings store relative ms
  assert.equal(typeof s.firstReportMs, "number");
  for (const stage of ["route", "index", "stack", "recheck", "news"] as const) {
    const row = s.stages.find((r) => r.stage === stage);
    assert.ok(row, `stage ${stage} present`);
    assert.equal(row.status, "done", `stage ${stage} done`);
  }
  // A live recording with both keys also has the Claude status step between recheck and news.
  assert.deepEqual(s.stages.map((r) => r.stage).filter((x) => x !== "claude" && x !== "discover"), ["route", "index", "stack", "recheck", "news"]);
  assert.equal(s.stages.find((r) => r.stage === "route")?.count, 8);
  // The recording is a LIVE run (re-recorded with a Tavily key): every url event lands on the recheck row.
  const urlEvents = events.filter((e) => e.type === "url" && e.stage === "recheck").length;
  assert.equal(s.stages.find((r) => r.stage === "recheck")?.urls.length, urlEvents);
});

test("url events attach to their stage as url rows", () => {
  const events = fixture("92805");
  const i = events.findIndex((e) => e.type === "stage_start" && e.stage === "recheck");
  const withUrls: RunEvent[] = [
    ...events.slice(0, i + 1),
    { type: "url", stage: "recheck", url: "https://www.sce.com/rebates/heat-pump", ok: true, t: 5 },
    { type: "url", stage: "recheck", url: "https://www.anaheim.net/rebates", ok: false, t: 6 },
    ...events.slice(i + 1),
  ];
  const s = reduceEvents(withUrls);
  const recheck = s.stages.find((r) => r.stage === "recheck");
  assert.equal(recheck?.status, "done");
  // The recording's own live url rows come after the two injected ones.
  assert.deepEqual(recheck?.urls.slice(0, 2), [
    { url: "https://www.sce.com/rebates/heat-pump", host: "www.sce.com", ok: true },
    { url: "https://www.anaheim.net/rebates", host: "www.anaheim.net", ok: false },
  ]);
  assert.equal(s.status, "done");
});

test("error before any report is fatal", () => {
  const s = reduceEvents([
    { type: "stage_start", stage: "route", label: "Finding who serves 10001", t: 100 },
    { type: "error", message: "California only for now.", t: 101 },
  ]);
  assert.equal(s.status, "error");
  assert.equal(s.error, "California only for now.");
  assert.deepEqual(s.notices, []);
  assert.equal(s.report, null);
});

test("error after a report is a notice; run continues to done", () => {
  const events = fixture("92805");
  const firstReport = events.findIndex((e) => e.type === "report");
  const s = reduceEvents([
    ...events.slice(0, firstReport + 1),
    { type: "error", message: "Live re-check failed for sce.com", t: 50 },
    ...events.slice(firstReport + 1),
  ]);
  assert.equal(s.error, null);
  assert.deepEqual(s.notices, ["Live re-check failed for sce.com"]);
  assert.equal(s.status, "done");
  assert.equal(s.reportFinal, true);
});

test("a 'Note:' error before the report stays a notice", () => {
  const s = analysisReducer(initialAnalysisState(0, "running"), { type: "error", message: "Note: index is 2 days old", t: 1 });
  assert.equal(s.status, "running");
  assert.equal(s.error, null);
  assert.deepEqual(s.notices, ["Note: index is 2 days old"]);
});

test("buildAnalyzeQuery carries every input field and the mode", () => {
  const q = buildAnalyzeQuery(
    { zip: "92805", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" },
    { mode: "cached" },
  );
  assert.equal(q, "/api/analyze?zip=92805&goal=heat_pump&applicant=property_owner&property_type=single_family&tier=standard&mode=cached");
});
