import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { runHybrid } from "../lib/pipeline";
import type { RunEvent, RunInput } from "../lib/types";

before(() => {
  process.env.LEDGER_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "smud-")), "ledger.jsonl");
  process.env.TAVILY_API_KEY = ""; // offline: seed index only
});

const input: RunInput = { zip: "95814", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" };

test("Sacramento 95814 owner/single-family: SMUD heat pump HVAC rebate stacks at up to $3,000", async () => {
  const events: RunEvent[] = [];
  const report = await runHybrid(input, (e) => events.push(e));
  const smud = report.stack.find((s) => s.program.program_id === "smud-heat-pump-hvac");
  assert.ok(smud, "SMUD program should be stacked");
  assert.equal(smud.value, 3000);
  assert.deepEqual(smud.program.amount, { type: "up_to", value: 3000, unit: "gas-to-electric heat pump HVAC conversion" });
  assert.equal(smud.program.contractor.required, "approved_list");
  assert.equal(smud.program.application.who_submits, "contractor");
  assert.ok(report.sources_checked.includes("smud"));
});

test("every SMUD evidence quote appears verbatim in the recorded 95814 page it cites", () => {
  const raw = JSON.parse(fs.readFileSync(path.join(__dirname, "../fixtures/95814/pages.json"), "utf8")) as { results: { url: string; raw_content: string }[] };
  const pages = new Map(raw.results.map((r) => [r.url, r.raw_content]));
  const seed = JSON.parse(fs.readFileSync(path.join(__dirname, "../fixtures/program-index.seed.json"), "utf8")) as { programs: { program_id: string; evidence: { field: string; quote: string; url: string; verified: boolean }[] }[] };
  const p = seed.programs.find((x) => x.program_id === "smud-heat-pump-hvac");
  assert.ok(p);
  assert.ok(p.evidence.some((e) => e.field === "amount"));
  for (const e of p.evidence) {
    const page = pages.get(e.url);
    assert.ok(page, `no recorded page for ${e.url}`);
    assert.ok(page.includes(e.quote), `quote not found verbatim [${e.field}]: ${e.quote}`);
    assert.equal(e.verified, true);
  }
});
