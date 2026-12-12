import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import seedIndex from "../fixtures/program-index.seed.json";
import goZeroSf from "../fixtures/forms/go-zero-sf.json";
import apuHeatPump from "../fixtures/forms/apu-heat-pump.json";
import { buildAnswerSheet, fieldsFromProgram, type FormField } from "../lib/answerSheet";
import type { Program } from "../lib/types";

const programs = seedIndex.programs as unknown as Program[];
const prog = (id: string) => programs.find((p) => p.program_id === id)!;

let savedKey: string | undefined;
let savedFetch: typeof fetch;
let fetchCalls = 0;
before(() => {
  savedKey = process.env.ANTHROPIC_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  savedFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    fetchCalls++;
    throw new Error("no network in tests");
  }) as typeof fetch;
});
after(() => {
  if (savedKey !== undefined) process.env.ANTHROPIC_API_KEY = savedKey;
  globalThis.fetch = savedFetch;
});

test("GO ZERO partial answers: filled rows, uploads flagged, missing list", async () => {
  const sheet = await buildAnswerSheet(prog("aqmd-go-zero-sf"), goZeroSf.fields as FormField[], {
    name: "Test Owner",
    "Install Date": "2026-12-01",
    serial_number: "SN-123",
  });
  const row = (l: string) => sheet.rows.find((r) => r.label === l)!;
  assert.equal(row("Property owner name").status, "filled");
  assert.equal(row("Property owner name").copyText, "Test Owner");
  assert.equal(row("Installation date").value, "2026-12-01");
  assert.equal(row("New heat pump serial number").value, "SN-123");
  assert.equal(row("New heat pump model number").status, "missing");
  assert.equal(row("New heat pump model number").value, null);
  for (const l of ["Finalized permit", "Photo of old unit", "Photo of new unit"]) assert.equal(row(l).status, "needs_upload");
  assert.equal(row("Installing contractor").status, "contractor_fills");
  assert.ok(sheet.missing.includes("Finalized permit"));
  assert.ok(sheet.missing.includes("New heat pump model number"));
  assert.ok(!sheet.missing.includes("Installation date"));
  assert.equal(sheet.portal_url, "https://gozeroprogram.com/");
  assert.equal(sheet.handoff, false);
});

test("APU: customer submits at the APU portal; account number and address map", async () => {
  const sheet = await buildAnswerSheet(prog("apu-heat-pump"), apuHeatPump.fields as FormField[], {
    account_number: "12345",
    service_address: "1 Main St, Anaheim CA 92805",
    equipment_model: "HP-36",
    contractor_name: "Acme HVAC",
  });
  assert.equal(sheet.who_submits, "customer");
  assert.equal(sheet.portal_url, "https://apu.conservationrebates.com/");
  assert.equal(sheet.handoff, false);
  const row = (l: string) => sheet.rows.find((r) => r.label === l)!;
  assert.equal(row("APU account number").value, "12345");
  assert.equal(row("Equipment model number").value, "HP-36");
  assert.equal(row("Installing contractor").status, "filled");
  assert.equal(row("Itemized invoice").status, "needs_upload");
  assert.ok(sheet.missing.includes("Purchase / installation date"));
});

test("contractor-filed program -> hand-off sheet", async () => {
  const p = prog("tech-sce-hvac");
  const sheet = await buildAnswerSheet(p, fieldsFromProgram(p), { name: "Test Owner" });
  assert.equal(sheet.who_submits, "contractor");
  assert.equal(sheet.handoff, true);
});

test("no API key -> no network call, and leftovers stay unmapped", async () => {
  fetchCalls = 0;
  const sheet = await buildAnswerSheet(prog("aqmd-go-zero-sf"), goZeroSf.fields as FormField[], {
    "what furnace did you remove": "gas furnace",
  });
  assert.equal(fetchCalls, 0);
  assert.ok(sheet.rows.every((r) => r.matched_by !== "claude"));
});

test("mapper output can only reuse the customer's own answers, never invent values", async () => {
  const sheet = await buildAnswerSheet(
    prog("aqmd-go-zero-sf"),
    goZeroSf.fields as FormField[],
    { "what furnace did you remove": "gas furnace" },
    {
      mapper: async () => ({
        "Equipment replaced (gas or propane furnace / water heater)": "gas furnace",
        "New heat pump model number": "INVENTED-999",
      }),
    },
  );
  const row = (l: string) => sheet.rows.find((r) => r.label === l)!;
  assert.equal(row("Equipment replaced (gas or propane furnace / water heater)").value, "gas furnace");
  assert.equal(row("Equipment replaced (gas or propane furnace / water heater)").matched_by, "claude");
  assert.equal(row("New heat pump model number").value, null);
});
