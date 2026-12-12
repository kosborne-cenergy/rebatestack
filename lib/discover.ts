// Lane B. discover(): ZIP -> place -> registry sources. PRD §7a step 1. 0 credits, no network, instant.
// Drop-in for lib/pipeline.ts `defaultDeps.discover` (replaces zipRoute).
import type { RouteResult } from "./pipeline";
import type { Agency, CandidateUrl, DiscoveryResult, RunInput } from "./types";
import { jurisdictionFor, levelOf, placeFor, sourceById, sourcesFor } from "./registry";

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

/** Live-path discovery (PRD §7, `live` mode): agencies + candidate URLs from the registry's seed pages. */
export async function discoverLive(input: RunInput): Promise<DiscoveryResult> {
  const route = await discover(input);
  const agencies: Agency[] = [];
  const candidates: CandidateUrl[] = [];
  const seen = new Set<string>();
  for (const id of route.sources) {
    const s = sourceById(id);
    if (!s) continue;
    agencies.push({ name: s.name, level: levelOf(s.layer), domain: s.domain });
    for (const url of s.seed_urls) {
      if (seen.has(url)) continue;
      seen.add(url);
      candidates.push({ url, agency: s.name, source: "map" });
    }
  }
  return { place: route.place, agencies, candidates };
}
