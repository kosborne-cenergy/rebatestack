import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Budget, recheckCache, todayCredits, withBudget } from "../lib/budget";

let n = 0;
function freshLedger(lines: object[] = []): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "budget-"));
  const p = path.join(dir, `sub${n++}`, "ledger.jsonl");
  if (lines.length) {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, lines.map((l) => JSON.stringify(l)).join("\n") + "\n");
  }
  process.env.LEDGER_PATH = p;
  return p;
}

beforeEach(() => {
  for (const k of ["RUN_MODE", "TAVILY_RUN_CAP", "TAVILY_DAILY_CAP", "TAVILY_BUILD_CAP", "RECHECK_TTL_MIN"]) delete process.env[k];
  recheckCache.clear();
});

test("run cap refuses a spend that would exceed it, without calling", async () => {
  freshLedger();
  process.env.TAVILY_RUN_CAP = "6";
  const b = new Budget({ runId: "r1", kind: "query" });
  assert.equal(b.canSpend(6), true);
  let called = 0;
  const first = await withBudget(b, "/extract", 4, async () => { called++; return { data: 1, usage: { credits: 3 } }; });
  assert.deepEqual(first, { ok: true, value: { data: 1, usage: { credits: 3 } } });
  assert.equal(b.runCredits, 3); // actual usage, not the estimate
  const second = await withBudget(b, "/extract", 4, async () => { called++; return { data: 2 }; });
  assert.deepEqual(second, { ok: false, reason: "run_cap" });
  assert.equal(called, 1);
  assert.equal(b.meter().stepped_down_reason, "run_cap");
  assert.equal(b.mode(), "hybrid");
});

test("daily cap reached from prior ledger entries steps mode down to index", async () => {
  const now = new Date().toISOString();
  const old = new Date(Date.now() - 3 * 86_400_000).toISOString();
  freshLedger([
    { t: now, runId: "a", kind: "query", endpoint: "/extract", credits: 6 },
    { t: now, runId: "b", kind: "build", endpoint: "/map", credits: 4 },
    { t: old, runId: "c", kind: "query", endpoint: "/extract", credits: 999 }, // not today
  ]);
  process.env.TAVILY_DAILY_CAP = "10";
  process.env.RUN_MODE = "live";
  assert.equal(todayCredits(), 10);
  const b = new Budget({ runId: "r2", kind: "query" });
  assert.equal(b.mode(), "index");
  assert.equal(b.canSpend(1), false);
  const r = await withBudget(b, "/extract", 1, async () => ({ x: 1 }));
  assert.deepEqual(r, { ok: false, reason: "daily_cap" });
  const m = b.meter();
  assert.equal(m.mode, "index");
  assert.equal(m.stepped_down_reason, "daily_cap");
  assert.equal(m.today_credits, 10);
  assert.equal(m.daily_cap, 10);
});

test("record appends a ledger line and updates totals", () => {
  const p = freshLedger();
  const b = new Budget({ runId: "r3", kind: "build" });
  assert.equal(todayCredits(), 0);
  b.record("/map", 2);
  b.record("/extract", 5);
  const lines = fs.readFileSync(p, "utf8").trim().split("\n").map((l: string) => JSON.parse(l));
  assert.equal(lines.length, 2);
  assert.equal(lines[0].runId, "r3");
  assert.equal(lines[0].kind, "build");
  assert.equal(lines[0].endpoint, "/map");
  assert.equal(lines[0].credits, 2);
  assert.ok(!Number.isNaN(Date.parse(lines[0].t)));
  assert.equal(todayCredits(), 7);
  assert.equal(b.meter().run_credits, 7);
  assert.equal(b.meter().stepped_down_reason, undefined);
});

test("build cap applies to build runs", () => {
  freshLedger();
  process.env.TAVILY_BUILD_CAP = "200";
  const b = new Budget({ runId: "r4", kind: "build" });
  assert.equal(b.canSpend(150), true);
  b.record("/extract", 150);
  assert.equal(b.canSpend(60), false);
});

test("recheck cache honours RECHECK_TTL_MIN", () => {
  process.env.RECHECK_TTL_MIN = "30";
  const t0 = 1_000_000;
  recheckCache.put("https://x.gov/p", { status: "open" }, t0);
  assert.deepEqual(recheckCache.getFresh("https://x.gov/p", t0 + 29 * 60_000)?.value, { status: "open" });
  assert.equal(recheckCache.getFresh("https://x.gov/p", t0 + 31 * 60_000), undefined);
  assert.equal(recheckCache.getFresh("https://x.gov/missing", t0), undefined);
});
