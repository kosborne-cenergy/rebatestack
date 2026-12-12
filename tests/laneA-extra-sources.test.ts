import { test } from "node:test";
import assert from "node:assert/strict";
import { EXTRA_SOURCES, SOURCES, sourceById } from "../lib/registry";

test("extra sources never shadow a curated registry id", () => {
  const ids = SOURCES.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length);
});

test("every extra source has a coverage scope and resolves by id", () => {
  for (const s of EXTRA_SOURCES) {
    assert.ok(s.covers.statewide || (s.covers.counties?.length ?? 0) > 0 || (s.covers.cities?.length ?? 0) > 0, s.id);
    assert.equal(sourceById(s.id)?.id, s.id);
  }
});
