// Lane B. discover(): ZIP -> place -> registry sources. PRD §7a step 1. 0 credits, no network, instant.
// Drop-in for lib/pipeline.ts `defaultDeps.discover` (replaces zipRoute).
import type { RouteResult } from "./pipeline";
import type { Agency, CandidateUrl, DiscoveryResult, RunInput } from "./types";
import { jurisdictionFor, levelOf, loadSnapshot, normUrl, placeFor, sourceById, sourcesFor } from "./registry";

export const ADDRESS_NOTE =
  "Parts of this ZIP may be unincorporated county land, where different programs apply. Confirm your street address before applying.";

const UTILITY_TIE_NOTE =
  "More than one utility serves this area, so utility rebates aren't counted. Enter your street address or check your bill to confirm your utility.";

/** Hybrid-path router (pipeline dep). Never throws. */
export async function discover(input: RunInput): Promise<RouteResult> {
  const place = placeFor(input.zip);
  const tie = place.electric.length > 1 || place.gas.length > 1;
  const notes = [place.needs_address_check ? ADDRESS_NOTE : null, tie ? UTILITY_TIE_NOTE : null].filter(Boolean);
  return {
    place: { city: place.city, county: place.county, state: "CA" },
    jurisdiction: jurisdictionFor(place),
    sources: sourcesFor(place, input),
    needs_address_check: place.needs_address_check || tie,
    ...(notes.length ? { address_note: notes.join(" ") } : {}),
  };
}

/** Live-path discovery (PRD §7, `live` mode): agencies + candidate URLs from the pre-mapped registry pages
 *  (data/registry-pages/<id>.json, scripts/refresh-registry.ts), falling back to seed_urls when a source has no snapshot.
 *  Program and contractor pages only; announcement pages feed the what's-new watch, not fact extraction. */
export async function discoverLive(input: RunInput): Promise<DiscoveryResult> {
  const route = await discover(input);
  const agencies: Agency[] = [];
  const candidates: CandidateUrl[] = [];
  const seen = new Set<string>();
  for (const id of route.sources) {
    const s = sourceById(id);
    if (!s) continue;
    agencies.push({ name: s.name, level: levelOf(s.layer), domain: s.domain });
    const snap = loadSnapshot(id);
    const urls = snap
      ? snap.pages.filter((p) => p.kinds.includes("program") || p.kinds.includes("contractor")).map((p) => p.url)
      : s.seed_urls;
    for (const url of urls) {
      const key = normUrl(url);
      if (seen.has(key)) continue;
      seen.add(key);
      candidates.push({ url, agency: s.name, source: "map" });
    }
  }
  return { place: route.place, agencies, candidates };
}
