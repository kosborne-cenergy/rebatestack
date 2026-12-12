import { test } from "node:test";
import assert from "node:assert/strict";
import { liveAddable, liveRestricted } from "../lib/pipeline";
import type { Program, RunInput } from "../lib/types";

const input: RunInput = { zip: "90012", goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" } as RunInput;
const base = (quote: string, notes = ""): Program =>
  ({
    program_id: "x-live", name: "Some rebate", agency: "LADWP", goal: "heat_pump", status: "open",
    amount: { type: "fixed", value: 10000 },
    eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: false },
    cannot_combine_with: [], notes,
    evidence: [
      { field: "amount", quote: "Single-Family $10,000", url: "https://www.ladwp.com/a", verified: true },
      { field: "status", quote, url: "https://www.ladwp.com/a", verified: true },
    ],
  }) as unknown as Program;

test("a live find limited to disaster rebuilds is never added (HOME LA, 2026-12-12)", () => {
  const p = base("At this time, participation is limited to property owners rebuilding homes substantially damaged or destroyed by the January 2025 Palisades");
  assert.equal(liveRestricted(p), true);
  assert.equal(liveAddable(p, input, []), false);
});

test("an unrestricted open live find is still addable", () => {
  const p = base("Applications are open now, first come, first served.");
  assert.equal(liveRestricted(p), false);
  assert.equal(liveAddable(p, input, []), true);
});
