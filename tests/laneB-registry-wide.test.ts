// Lane B: big-city ZIPs from the 2026-12-12 coverage run route to their official sources. Offline, pure.
import { test } from "node:test";
import assert from "node:assert/strict";
import { placeFor, sourcesFor, sourceById, STATEWIDE } from "../lib/registry";

const EXPECT: Record<string, { electric: string; gas: string; air: string; local: string[] }> = {
  "90012": { electric: "ladwp", gas: "socalgas", air: "scaqmd", local: ["city-los-angeles", "la-county"] },
  "94103": { electric: "pge", gas: "pge", air: "baaqmd", local: ["sf-environment", "bayren", "cleanpowersf"] },
  "92101": { electric: "sdge", gas: "sdge", air: "sdapcd", local: ["sd-community-power"] },
  "93721": { electric: "pge", gas: "pge", air: "valleyair", local: [] },
  "92501": { electric: "riverside-pu", gas: "socalgas", air: "scaqmd", local: [] },
};

for (const [zip, e] of Object.entries(EXPECT)) {
  test(`${zip} routes to its utility, air district, local + state/federal sources`, () => {
    const place = placeFor(zip);
    assert.equal(place.needs_address_check, false, zip);
    assert.deepEqual(place.electric, [e.electric]);
    assert.deepEqual(place.gas, [e.gas]);
    const ids = sourcesFor(place);
    for (const id of [...STATEWIDE, e.electric, e.gas, e.air, ...e.local]) assert.ok(ids.includes(id), `${zip} missing ${id}`);
    for (const id of ids) assert.ok(sourceById(id), `${zip}: ${id} not in registry`);
    assert.ok(sourceById(e.electric)!.seed_urls.length > 0, `${e.electric} has seed URLs`);
  });
}

test("SCE customer in Riverside city is not routed to SCE/SoCalREN", () => {
  const ids = sourcesFor(placeFor("92501"));
  assert.ok(!ids.includes("sce") && !ids.includes("socalren"));
});

test("CCA is scoped to its member city", () => {
  assert.ok(!sourcesFor(placeFor("90012")).includes("cleanpowersf"));
  assert.ok(!sourcesFor(placeFor("90012")).includes("sd-community-power"));
});

test("Unknown Fresno County ZIP: valley air district, utility tie left unresolved", () => {
  const place = placeFor("93725");
  assert.equal(place.county, "Fresno");
  assert.equal(place.needs_address_check, true);
  const ids = sourcesFor(place);
  assert.ok(ids.includes("valleyair"));
  assert.ok(!ids.includes("sce"));
});

test("ZIP outside any mapped prefix stays ambiguous: state + federal only", () => {
  const place = placeFor("93001");
  assert.equal(place.needs_address_check, true);
  assert.deepEqual(sourcesFor(place), STATEWIDE);
});
