import { test } from "node:test";
import assert from "node:assert/strict";
import sample from "../fixtures/sample-report.json";
import type { Report } from "../lib/types";
import * as store from "../lib/ui/planStore";

const report = sample as unknown as Report;
const zip = report.input.zip;
const apu = report.stack.find((s) => s.program.program_id === "apu-heat-pump")!;
const goZero = report.stack.find((s) => s.program.program_id === "aqmd-go-zero-sf")!;

function memStorage(init: Record<string, string> = {}): store.PlanStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

function trackedBoth(): store.Plan {
  let p = store.emptyPlan();
  p = store.track(p, apu.program, apu.value, zip, report.checklist);
  p = store.track(p, goZero.program, goZero.value, zip, report.checklist);
  return p;
}

test("track APU + GO ZERO from the sample fixture -> targeted 1600", () => {
  assert.ok(apu && goZero, "fixture has both programs");
  const p = trackedBoth();
  assert.equal(p.items.length, 2);
  assert.deepEqual(store.totals(p), { targeted: 1600, inProgress: 0, paid: 0 });
  const gz = p.items.find((i) => i.program_id === "aqmd-go-zero-sf")!;
  assert.equal(gz.status, "planned");
  assert.equal(gz.finderUrl, goZero.program.contractor.finder_url);
  assert.ok(gz.sourceUrl.startsWith("https://"));
  // docs = checklist + program documents, deduped
  assert.equal(gz.docs.length, report.checklist.length + goZero.program.application.documents.length);
  assert.ok(gz.docs.some((d) => d.label === "finalized permit"));
});

test("setStatus APU submitted -> inProgress 600; paid -> paid 600", () => {
  let p = store.setStatus(trackedBoth(), "apu-heat-pump", zip, "submitted");
  assert.deepEqual(store.totals(p), { targeted: 1600, inProgress: 600, paid: 0 });
  p = store.setStatus(p, "apu-heat-pump", zip, "paid");
  assert.deepEqual(store.totals(p), { targeted: 1600, inProgress: 0, paid: 600 });
});

test("track is idempotent by program_id + zip", () => {
  const p = trackedBoth();
  const again = store.track(p, apu.program, apu.value, zip, report.checklist);
  assert.equal(again.items.length, 2);
  assert.equal(store.totals(again).targeted, 1600);
  const otherZip = store.track(p, apu.program, apu.value, "92618", []);
  assert.equal(otherZip.items.length, 3);
});

test("docs are deduped case-insensitively", () => {
  const p = store.track(store.emptyPlan(), apu.program, apu.value, zip, ["Invoice", "invoice", " invoice "]);
  const labels = p.items[0].docs.map((d) => d.label.toLowerCase());
  assert.equal(labels.filter((l) => l === "invoice").length, 1);
});

test("malformed storage -> empty plan", () => {
  for (const bad of ["{not json", "null", "42", '{"items":"x"}', "[]"]) {
    const s = memStorage({ [store.STORAGE_KEY]: bad });
    assert.deepEqual(store.load(s), store.emptyPlan(), bad);
  }
  assert.deepEqual(store.load(memStorage()), store.emptyPlan());
});

test("save/load round-trips under rebatestack.plan.v1", () => {
  const s = memStorage();
  const p = store.setContractor(trackedBoth(), "apu-heat-pump", zip, { name: "Acme HVAC", phone: "714-555-0100" });
  store.save(s, p);
  assert.ok(s.data.has("rebatestack.plan.v1"));
  assert.deepEqual(store.load(s), p);
});

test("toggleDoc + blockingDocs, untrack", () => {
  let p = trackedBoth();
  const item = p.items[0];
  const before = store.blockingDocs(item).length;
  p = store.toggleDoc(p, item.program_id, zip, item.docs[0].label);
  assert.equal(store.blockingDocs(p.items[0]).length, before - 1);
  p = store.untrack(p, "apu-heat-pump", zip);
  assert.equal(p.items.length, 1);
  assert.equal(store.totals(p).targeted, 1000);
});

test("toIcs contains DTSTART for nextDate; invalid date ignored", () => {
  let p = store.setNextDate(trackedBoth(), "apu-heat-pump", zip, "2026-12-20");
  const ics = store.toIcs(p.items.find((i) => i.program_id === "apu-heat-pump")!);
  assert.match(ics, /BEGIN:VCALENDAR/);
  assert.match(ics, /DTSTART;VALUE=DATE:20261220/);
  assert.match(ics, /DTEND;VALUE=DATE:20261221/);
  p = store.setNextDate(p, "apu-heat-pump", zip, "Dec 20");
  assert.equal(p.items.find((i) => i.program_id === "apu-heat-pump")!.nextDate, "2026-12-20");
  const noDate = store.toIcs(p.items.find((i) => i.program_id === "aqmd-go-zero-sf")!);
  assert.doesNotMatch(noDate, /VEVENT/);
});
