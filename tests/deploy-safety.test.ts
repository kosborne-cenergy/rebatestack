// Vercel safety: runtime writes must never throw into a request, and the files /api/analyze reads at runtime
// must be in the serverless trace (next.config.ts outputFileTracingIncludes).
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Budget, budgetConfig, todayCredits } from "../lib/budget";
import { hasRecording, recorder, replay } from "../lib/cache";
import nextConfig from "../next.config";
import type { RunEvent } from "../lib/types";

const ROOT = path.resolve(__dirname, "..");
const startCwd = process.cwd();

afterEach(() => {
  process.chdir(startCwd);
  delete process.env.VERCEL;
  delete process.env.LEDGER_PATH;
  delete process.env.TAVILY_DAILY_CAP;
  delete process.env.TAVILY_RUN_CAP;
});

/** A path that can never be created: its parent "directory" is a regular file. */
function unwritablePath(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deploy-safety-"));
  const blocker = path.join(dir, "not-a-dir");
  fs.writeFileSync(blocker, "x");
  return path.join(blocker, "sub", "ledger.jsonl");
}

test("budget.record with an unwritable LEDGER_PATH does not throw and still counts the credits", () => {
  process.env.LEDGER_PATH = unwritablePath();
  process.env.TAVILY_DAILY_CAP = "10";
  process.env.TAVILY_RUN_CAP = "100";
  const b = new Budget({ runId: "ro-1", kind: "query" });
  assert.doesNotThrow(() => b.record("/search", 4));
  assert.doesNotThrow(() => b.record("/extract", 4));
  assert.equal(b.runCredits, 8);
  assert.equal(todayCredits(), 8); // in-memory fallback keeps the daily cap honest for this process
  assert.equal(b.check(3), "daily_cap");
  // A second Budget in the same process sees the same unwritten credits (no ledger file was ever created).
  assert.equal(new Budget({ runId: "ro-2", kind: "query" }).check(3), "daily_cap");
  assert.equal(fs.existsSync(process.env.LEDGER_PATH), false);
});

test("on Vercel with no LEDGER_PATH the ledger defaults to the OS temp dir, not the read-only deployment dir", () => {
  process.env.VERCEL = "1";
  const p = budgetConfig().ledgerPath;
  assert.equal(path.dirname(p), os.tmpdir());
  process.env.LEDGER_PATH = "custom/ledger.jsonl";
  assert.equal(budgetConfig().ledgerPath, path.resolve(process.cwd(), "custom/ledger.jsonl")); // explicit path wins
});

test("recorder.save never throws when the recordings dir cannot be created", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deploy-safety-"));
  fs.writeFileSync(path.join(dir, "fixtures"), "a file where the fixtures dir should be");
  process.chdir(dir);
  const seen: RunEvent[] = [];
  const rec = recorder("92805", (e) => seen.push(e));
  rec.emit({ type: "error", message: "x", t: 0 } as RunEvent);
  assert.doesNotThrow(() => rec.save());
  assert.equal(seen.length, 1);
});

test("on Vercel, recorder.save writes to the OS temp dir, never into the bundled fixtures", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deploy-safety-"));
  process.chdir(dir);
  process.env.VERCEL = "1";
  const zip = "90001";
  const target = path.join(os.tmpdir(), "rebatestack-runs", `${zip}.jsonl`);
  fs.rmSync(target, { force: true });
  const rec = recorder(zip, () => {});
  rec.emit({ type: "error", message: "x", t: 0 } as RunEvent);
  rec.save();
  assert.equal(fs.existsSync(target), true);
  assert.equal(fs.existsSync(path.join(dir, "fixtures")), false);
  fs.rmSync(target, { force: true });
});

test("replay reads fixtures/runs relative to the server cwd (the traced layout on Vercel)", async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "deploy-safety-"));
  fs.mkdirSync(path.join(dir, "fixtures", "runs"), { recursive: true });
  fs.copyFileSync(path.join(ROOT, "fixtures/runs/92805.jsonl"), path.join(dir, "fixtures/runs/92805.jsonl"));
  process.chdir(dir);
  assert.equal(hasRecording("92805"), true);
  assert.equal(hasRecording("92618"), false); // only what is in the traced folder
  const events: RunEvent[] = [];
  assert.equal(await replay("92805", (e) => events.push(e), 1e9), true);
  const expected = fs.readFileSync(path.join(ROOT, "fixtures/runs/92805.jsonl"), "utf8").split("\n").filter(Boolean).length;
  assert.equal(events.length, expected);
  assert.ok(expected > 0);
});

test("next.config traces every runtime-read file into /api/analyze", () => {
  const globs = nextConfig.outputFileTracingIncludes?.["/api/analyze"] ?? [];
  for (const g of ["./fixtures/runs/*.jsonl", "./fixtures/raw/core-pages-extract.json", "./data/registry-pages/*.json"]) {
    assert.ok(globs.includes(g), `missing trace include ${g}`);
  }
  // Each glob must actually match files in the repo (a typo'd glob silently traces nothing).
  assert.ok(fs.readdirSync(path.join(ROOT, "fixtures/runs")).some((f) => f.endsWith(".jsonl")));
  assert.ok(fs.existsSync(path.join(ROOT, "fixtures/raw/core-pages-extract.json")));
  assert.ok(fs.readdirSync(path.join(ROOT, "data/registry-pages")).some((f) => f.endsWith(".json")));
});
