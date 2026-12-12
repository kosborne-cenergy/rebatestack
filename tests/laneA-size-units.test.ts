import { test } from "node:test";
import assert from "node:assert/strict";
import { perUnitQty } from "../lib/stack";

test("per-ton (or unitless) rates use the tons assumption", () => {
  assert.equal(perUnitQty("ton", 3), 3);
  assert.equal(perUnitQty(undefined, 3), 3);
});

test("one-per-home units count once", () => {
  for (const u of ["unit", "pump", "apartment", "item", "vehicle", "circuit"]) assert.equal(perUnitQty(u, 3), 1, u);
});

test("size-dependent units are not guessed (0 in the total)", () => {
  for (const u of ["sq ft", "square foot", "kWh", "watt", "kW", "W"]) assert.equal(perUnitQty(u, 3), 0, u);
});
