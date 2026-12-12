import { test } from "node:test";
import assert from "node:assert/strict";
import { SseParser, parseSse, unevidenced, stackSum, isAnaheimPU, isGoZero, isHeehra, is25C } from "../scripts/acceptance";
import type { Report } from "../lib/types";
import sample from "../fixtures/sample-report.json";

const ev = (o: object) => `data: ${JSON.stringify(o)}\n\n`;
const CANNED =
  ev({ type: "stage_start", stage: "route", label: "Finding who serves 92805", t: 1 }) +
  ": keep-alive comment\n\n" +
  ev({ type: "stage_done", stage: "route", label: "done", count: 3, ms: 250, t: 2 }) +
  ev({ type: "error", message: "page blocked", t: 3 }) +
  ev({ type: "report", report: { total: 0 }, final: true, t: 4 });

test("parseSse reads a whole canned stream, skipping comments", () => {
  const { events, bad } = parseSse(CANNED);
  assert.deepEqual(events.map((e) => e.type), ["stage_start", "stage_done", "error", "report"]);
  assert.equal(bad.length, 0);
  const last = events[3];
  assert.ok(last.type === "report" && last.final === true);
});

test("SseParser handles arbitrary chunk splits identically", () => {
  const whole = parseSse(CANNED).events;
  for (const size of [1, 3, 7, 16, 64]) {
    const p = new SseParser();
    const got = [];
    for (let i = 0; i < CANNED.length; i += size) got.push(...p.push(CANNED.slice(i, i + size)));
    got.push(...p.flush());
    assert.deepEqual(got, whole, `chunk size ${size}`);
  }
});

test("SseParser handles CRLF, no space after data:, multi-line data, and a final block without blank line", () => {
  const s = 'data:{"type":"error",\r\ndata: "message":"x","t":1}\r\n\r\ndata: {"type":"error","message":"tail","t":2}';
  const { events } = parseSse(s);
  assert.equal(events.length, 2);
  assert.ok(events[0].type === "error" && events[0].message === "x");
  assert.ok(events[1].type === "error" && events[1].message === "tail");
});

test("SseParser reports invalid JSON instead of throwing", () => {
  const { events, bad } = parseSse("data: {not json}\n\n" + ev({ type: "error", message: "ok", t: 1 }));
  assert.equal(events.length, 1);
  assert.deepEqual(bad, ["{not json}"]);
});

test("report predicates match the Anaheim sample", () => {
  const r = sample as unknown as Report;
  assert.ok(r.stack.some((s) => isAnaheimPU(s.program)));
  assert.ok(r.stack.some((s) => isGoZero(s.program)));
  assert.ok(r.excluded.some((e) => isHeehra(e.program)));
  assert.ok(r.excluded.some((e) => is25C(e.program)));
  assert.equal(stackSum(r), r.total);
  assert.deepEqual(unevidenced(r), []);
  const stripped = { ...r, stack: [{ ...r.stack[0], program: { ...r.stack[0].program, evidence: [] } }] } as Report;
  assert.deepEqual(unevidenced(stripped), [r.stack[0].program.program_id]);
});
