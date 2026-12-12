import { test } from "node:test";
import assert from "node:assert/strict";
import { withLivePrograms } from "../lib/pipeline";
import type { Program, Report, RunInput } from "../lib/types";

const input = { zip: "95814", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" } as RunInput;

function smud(id: string, name: string, value: number): Program {
  const url = "https://www.smud.org/" + id;
  return {
    program_id: id,
    name,
    agency: "SMUD",
    goal: "heat_pump",
    status: "open",
    amount: { type: "fixed", value },
    eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: false },
    cannot_combine_with: [],
    evidence: [
      { field: "amount", quote: name + " $" + value, url, verified: true },
      { field: "status", quote: "Rebates are subject to availability of funding.", url, verified: true },
    ],
  } as unknown as Program;
}

const first = { stack: [], excluded: [], discovered: [] } as unknown as Report;
const g2e = smud("smud-hpwh-g2e", "Heat pump water heater upgrade (gas-to-electric)", 3000);
const e2e = smud("smud-hpwh-e2e", "Heat pump water heater upgrade (electric-to-electric)", 1000);

function offered(live: Program[], start: Report = first): string[] {
  let passed: Program[] = [];
  withLivePrograms(input, start, [], live, (ps) => {
    passed = ps;
    return start;
  });
  return passed.map((p) => p.program_id);
}

test("live finds add at most one water heater per agency (SMUD gas-to-electric + electric-to-electric, 2026-12-12)", () => {
  assert.deepEqual(offered([g2e, e2e]), ["smud-hpwh-g2e"]);
});

test("a live water heater is not added when the answer already holds that agency's water heater", () => {
  const held = { ...first, stack: [{ program: g2e, value: 3000 }] } as unknown as Report;
  assert.deepEqual(offered([e2e], held), []);
});
