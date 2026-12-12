// Lane B. SERVER-ONLY (snapshot loader reads the filesystem). Known-source registry (data/ca-sources.json) + ZIP -> place -> sources. Pure code, 0 credits, no network.
// PRD §7a step 1: ZIP -> county (static table) -> registry entries that cover it. A restricted /search may break a utility tie later.
import fs from "node:fs";
import path from "node:path";
import registryJson from "../data/ca-sources.json";
import type { AgencyLevel, Goal, Report, RunInput } from "./types";

export type Layer =
  | "federal"
  | "regulator"
  | "state"
  | "program_administrator"
  | "county"
  | "city"
  | "utility_iou"
  | "utility_muni"
  | "cca"
  | "air_district";

export interface Source {
  id: string;
  name: string;
  layer: Layer;
  domain: string;
  covers: { national?: boolean; statewide?: boolean; counties?: string[]; cities?: string[]; service_area?: string };
  goals: Goal[];
  program_paths: string[];
  announcement_paths: string[];
  contractor_paths?: string[];
  seed_urls: string[];
  verified: boolean;
  role?: string;
}

/** Extra sources proposed by data lanes (data/sources.<lane>.json): water agencies, seismic, wildfire, financing...
 *  Read at load; a file that fails to parse, or an id already in ca-sources.json, is skipped (the curated registry wins). */
function extraSources(base: Source[]): Source[] {
  const dir = path.join(process.cwd(), "data");
  const seen = new Set(base.map((s) => s.id));
  const out: Source[] = [];
  let files: string[] = [];
  try {
    files = fs.readdirSync(dir).filter((f) => /^sources\.[\w-]+\.json$/.test(f)).sort();
  } catch {
    return out;
  }
  for (const f of files) {
    try {
      const raw = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
      const list: Source[] = Array.isArray(raw) ? raw : (raw?.sources ?? []);
      for (const s of list) if (s && typeof s.id === "string" && s.covers && !seen.has(s.id)) { seen.add(s.id); out.push(s); }
    } catch {
      /* skip unreadable file */
    }
  }
  return out;
}

const CURATED: Source[] = (registryJson as unknown as { sources: Source[] }).sources;
export const EXTRA_SOURCES: Source[] = extraSources(CURATED);
export const SOURCES: Source[] = [...CURATED, ...EXTRA_SOURCES];
const BY_ID = new Map(SOURCES.map((s) => [s.id, s]));
export const sourceById = (id: string): Source | undefined => BY_ID.get(id);

/** Registry layer -> the AgencyLevel used in types.ts. */
export function levelOf(layer: Layer): AgencyLevel {
  switch (layer) {
    case "utility_iou":
    case "utility_muni":
      return "utility";
    default:
      return layer;
  }
}

// ---- Place table ----

export interface Place {
  zip: string;
  city?: string; // undefined when the ZIP may span several cities / unincorporated land
  county?: string;
  electric: string[]; // registry ids; more than one = tie (we don't guess)
  gas: string[];
  needs_address_check: boolean;
  /** Utilities that serve the ZIP but aren't in the registry yet (shown in the strip, not read). */
  unregistered?: { name: string; role: "electric" | "gas" }[];
  /** "likely" = utility/place assignment not yet confirmed against an official service-territory page. */
  confidence?: "verified" | "likely";
}

// Hand-checked demo + test ZIPs. Every other CA ZIP falls back to the ZIP3 -> county table below.
const ZIPS: Record<string, Omit<Place, "zip">> = {
  // Demo: Anaheim (municipal utility) vs Irvine (SCE). Same county, same air district, different stack.
  "92805": { city: "Anaheim", county: "Orange", electric: ["anaheim-pu"], gas: ["socalgas"], needs_address_check: false },
  "92618": { city: "Irvine", county: "Orange", electric: ["sce"], gas: ["socalgas"], needs_address_check: false },
  // Unscripted test ZIPs (acceptance test 3). Downtown, fully incorporated.
  "95814": { city: "Sacramento", county: "Sacramento", electric: ["smud"], gas: ["pge"], needs_address_check: false },
  "92101": { city: "San Diego", county: "San Diego", electric: ["sdge"], gas: ["sdge"], needs_address_check: false, confidence: "likely" },
  "94103": { city: "San Francisco", county: "San Francisco", electric: ["pge"], gas: ["pge"], needs_address_check: false, confidence: "likely" },
  // Coverage run 2026-12-12: big-city ZIPs that found nothing local. Utility pages loaded; territory not yet read off an official map.
  "90012": { city: "Los Angeles", county: "Los Angeles", electric: ["ladwp"], gas: ["socalgas"], needs_address_check: false, confidence: "likely" },
  "93721": { city: "Fresno", county: "Fresno", electric: ["pge"], gas: ["pge"], needs_address_check: false, confidence: "likely" },
  "92501": { city: "Riverside", county: "Riverside", electric: ["riverside-pu"], gas: ["socalgas"], needs_address_check: false, confidence: "likely" },
};

// ZIP3 prefixes that sit wholly inside one county. Prefixes that straddle counties are left out on purpose:
// those ZIPs get state + federal only, plus the address notice.
const ZIP3_COUNTY: Record<string, string> = {
  ...Object.fromEntries(["900", "901", "902", "903", "904", "905", "906", "907", "908", "910", "911", "912", "914", "915", "916", "918"].map((p) => [p, "Los Angeles"])),
  ...Object.fromEntries(["919", "920", "921"].map((p) => [p, "San Diego"])),
  "925": "Riverside",
  "937": "Fresno",
  ...Object.fromEntries(["926", "927", "928"].map((p) => [p, "Orange"])),
  "931": "Santa Barbara",
  "939": "Monterey",
  "941": "San Francisco",
  "944": "San Mateo",
  "946": "Alameda",
  "951": "Santa Clara",
  "958": "Sacramento",
};

// County -> utilities when we don't know the city. More than one id = a tie we leave unresolved (no guessing).
const COUNTY_UTILITIES: Record<string, { electric: string[]; gas: string[] }> = {
  "Los Angeles": { electric: ["sce", "ladwp"], gas: ["socalgas"] },
  Orange: { electric: ["sce", "sdge", "anaheim-pu"], gas: ["socalgas"] },
  "San Diego": { electric: ["sdge"], gas: ["sdge"] },
  Riverside: { electric: ["sce"], gas: ["socalgas"] }, // munis (Riverside PU, IID) not in registry: address check covers it
  "Santa Barbara": { electric: ["sce", "pge"], gas: ["socalgas"] },
  Fresno: { electric: ["pge", "sce"], gas: ["pge"] }, // mostly PG&E; SCE serves the eastern foothills: tie, not a guess
  Monterey: { electric: ["pge"], gas: ["pge"] },
  "San Francisco": { electric: ["pge"], gas: ["pge"] },
  "San Mateo": { electric: ["pge"], gas: ["pge"] },
  Alameda: { electric: ["pge"], gas: ["pge"] },
  "Santa Clara": { electric: ["pge"], gas: ["pge"] },
  Sacramento: { electric: ["smud"], gas: ["pge"] },
};

export function isCaliforniaZip(zip: string): boolean {
  if (!/^\d{5}$/.test(zip)) return false;
  const n = Number(zip);
  return n >= 90001 && n <= 96162;
}

export function placeFor(zip: string): Place {
  const hit = ZIPS[zip];
  if (hit) return { zip, ...hit };
  const county = ZIP3_COUNTY[zip.slice(0, 3)];
  const u = county ? COUNTY_UTILITIES[county] : undefined;
  return { zip, county, electric: u?.electric ?? [], gas: u?.gas ?? [], needs_address_check: true };
}

// ---- Sources for a run ----

// Statewide + federal sources every California ZIP is checked against (matches lib/pipeline.ts STATEWIDE).
export const STATEWIDE = ["irs-energy-credits", "doe-home-rebates", "cpuc", "cec", "tech-clean-ca"];

/** Registry ids that govern this place, in a stable order: federal/state, county, city, utilities, PAs, air district. */
export function sourcesFor(place: Place, input?: Pick<RunInput, "goal" | "applicant">): string[] {
  const out = [...STATEWIDE];
  if (input?.goal === "ev") out.push("carb");
  if (input?.applicant === "business_owner") out.push("usda-reap");

  const add = (id: string) => {
    if (BY_ID.has(id) && !out.includes(id)) out.push(id);
  };
  const covers = (s: Source) =>
    (place.county !== undefined && s.covers.counties?.includes(place.county)) || (place.city !== undefined && s.covers.cities?.includes(place.city));

  for (const s of CURATED) if (s.layer === "county" && covers(s)) add(s.id);
  for (const s of CURATED) if (s.layer === "city" && covers(s)) add(s.id);
  // Utilities only when resolved to one; a tie reads neither, so no one gets another utility's rebate.
  if (place.electric.length === 1) add(place.electric[0]);
  if (place.gas.length === 1) add(place.gas[0]);
  // Regional energy network: SoCalREN for SCE customers.
  if (place.electric.length === 1 && place.electric[0] === "sce") add("socalren");
  // Community choice aggregators (CleanPowerSF, SD Community Power): generation + their own rebates, by member city.
  for (const s of CURATED) if (s.layer === "cca" && covers(s)) add(s.id);
  for (const s of CURATED) if (s.layer === "program_administrator" && s.covers.counties && covers(s)) add(s.id);
  for (const s of CURATED) if (s.layer === "air_district" && covers(s)) add(s.id);
  // Lane-proposed sources (water agencies, seismic, wildfire, financing): any layer, by statewide flag or county/city cover,
  // and only for the goals they serve (default: home upgrades), so a water agency never joins a heat-pump search.
  for (const s of EXTRA_SOURCES) {
    const goals: Goal[] = s.goals?.length ? s.goals : ["smb_efficiency"];
    if (input?.goal && !goals.includes(input.goal)) continue;
    if (!input?.goal) continue;
    if (s.covers.statewide || s.covers.counties?.includes("*") || covers(s)) add(s.id);
  }
  return out;
}

/** "Who serves <zip>" strip (Report.jurisdiction), most local first. */
export function jurisdictionFor(place: Place): Report["jurisdiction"] {
  const j: Report["jurisdiction"] = [];
  if (place.city) j.push({ name: `City of ${place.city}`, level: "city" });
  if (place.county) j.push({ name: `${place.county} County`, level: "county" });
  const util = (ids: string[], role: "electric" | "gas") => {
    if (ids.length === 1) {
      j.push({ name: sourceById(ids[0])?.name ?? ids[0], level: "utility", role });
    } else if (ids.length > 1) {
      const names = ids.map((id) => sourceById(id)?.name ?? id).join(" or ");
      j.push({ name: `${names} (confirm with your address)`, level: "utility", role });
    }
  };
  if (place.electric.length && place.gas.length && place.electric.length === 1 && place.electric[0] === place.gas[0]) {
    j.push({ name: sourceById(place.electric[0])?.name ?? place.electric[0], level: "utility", role: "electric + gas" });
  } else {
    util(place.electric, "electric");
    util(place.gas, "gas");
  }
  for (const u of place.unregistered ?? []) j.push({ name: u.name, level: "utility", role: u.role });
  for (const s of SOURCES) if (s.layer === "air_district" && place.county && s.covers.counties?.includes(place.county)) j.push({ name: s.name, level: "air_district" });
  j.push({ name: "CPUC", level: "regulator" });
  j.push({ name: "California", level: "state" });
  j.push({ name: "Federal", level: "federal" });
  return j;
}

/** Official domains for this run's sources (for restricted /search include_domains). */
export const domainsFor = (ids: string[]): string[] => [...new Set(ids.map((id) => sourceById(id)?.domain).filter((d): d is string => !!d))];

// ---- Mapped program pages (scripts/refresh-registry.ts writes data/registry-pages/<id>.json) ----

export type PageKind = "program" | "announcement" | "contractor";

export interface MappedPage {
  url: string;
  kinds: PageKind[];
  first_seen?: string; // ISO: refresh that first found it (seeds: first refresh)
  last_seen?: string; // ISO: last refresh whose /map returned it (or seed)
}

export interface PageSnapshot {
  id: string;
  domain: string;
  root: string; // URL /map started from
  mapped_at: string; // ISO
  credits: number;
  mapped: number; // URLs /map itself returned; 0 = the site blocks mapping, so only seed_urls are known
  limit?: number; // /map limit used; mapped < limit means the map saw every matching page (a full listing)
  pages: MappedPage[]; // cumulative: every page any refresh has found (a capped /map returns a different sample each run)
}

export interface PageDiff {
  id: string;
  previous_at: string | null; // null on the first refresh: nothing to compare yet
  added: MappedPage[];
  removed: string[];
}

const pathOf = (url: string): string => {
  try {
    const u = new URL(url);
    return u.pathname + u.search;
  } catch {
    return "";
  }
};

const safeRe = (p: string): RegExp | null => {
  try {
    return new RegExp(p, "i");
  } catch {
    return null;
  }
};

/** Which of the source's path patterns a URL matches (program / announcement / contractor). */
export function pageKinds(s: Source, url: string): PageKind[] {
  const p = pathOf(url);
  const hit = (pats: string[] | undefined) => (pats ?? []).some((x) => safeRe(x)?.test(p) ?? false);
  const kinds: PageKind[] = [];
  if (hit(s.program_paths)) kinds.push("program");
  if (hit(s.announcement_paths)) kinds.push("announcement");
  if (hit(s.contractor_paths)) kinds.push("contractor");
  return kinds;
}

/** Normalise for comparison: https, no www., no fragment, no trailing slash, lower-case host. */
export function normUrl(url: string): string {
  try {
    const u = new URL(url);
    u.hash = "";
    u.protocol = "https:";
    u.hostname = u.hostname.toLowerCase().replace(/^www\./, "");
    return u.toString().replace(/\/$/, "");
  } catch {
    return url.trim();
  }
}

// Translated copies of the same page (ladwp.com/fil/..., /zh-hant/...): same program, so never "new".
const LOCALE_PREFIX = /^\/(es|fil|tl|zh|zh-hant|zh-hans|zh-tw|zh-cn|ko|vi|ru|hy|ar|fa|ja|km|pa|th|hi|hm|hmn|ir)(\/|$)/i;
export const isLocaleCopy = (url: string): boolean => LOCALE_PREFIX.test(pathOf(url));

/** Files rather than web pages: PDFs / Office docs, plus download handlers that hide the extension
 *  (energy.ca.gov /filebrowser/download/123, CivicPlus /DocumentCenter/View/123, SMUD .ashx). */
export const isDocument = (url: string): boolean => {
  const p = pathOf(url).split("?")[0];
  return /\.(pdf|docx?|xlsx?|pptx?|ashx)$/i.test(p) || /\/(filebrowser\/)?download\//i.test(p) || /\/DocumentCenter\/View\//i.test(p);
};

/** Build a snapshot's page list: seed URLs first (always kept), then mapped URLs that match a path pattern.
 *  Deduped (www / trailing slash / http), translated copies dropped. Stamps first_seen/last_seen = `now`. */
export function toPages(s: Source, mapped: string[], now = new Date().toISOString()): MappedPage[] {
  const out = new Map<string, MappedPage>();
  for (const url of s.seed_urls) {
    const k = pageKinds(s, url);
    out.set(normUrl(url), { url, kinds: k.length ? k : ["program"], first_seen: now, last_seen: now });
  }
  for (const url of mapped) {
    const key = normUrl(url);
    if (out.has(key) || isLocaleCopy(url)) continue;
    const k = pageKinds(s, url);
    if (k.length) out.set(key, { url, kinds: k, first_seen: now, last_seen: now });
  }
  return [...out.values()];
}

/** Merge this refresh's pages into the previous snapshot: keep every page ever seen, keep its first_seen. */
export function mergeSnapshots(prev: PageSnapshot | null, next: PageSnapshot): PageSnapshot {
  if (!prev) return next;
  const pages = new Map<string, MappedPage>();
  for (const p of prev.pages) {
    if (isLocaleCopy(p.url)) continue; // stored before a language prefix was added to the list
    pages.set(normUrl(p.url), { ...p, first_seen: p.first_seen ?? prev.mapped_at, last_seen: p.last_seen ?? prev.mapped_at });
  }
  for (const p of next.pages) {
    const key = normUrl(p.url);
    const old = pages.get(key);
    pages.set(key, old ? { ...old, kinds: [...new Set([...old.kinds, ...p.kinds])], last_seen: p.last_seen } : p);
  }
  // A full listing (map returned fewer than its limit) is authoritative: drop pages it no longer has, except seeds.
  const full = next.limit !== undefined && next.mapped > 0 && next.mapped < next.limit;
  if (full) {
    const now = new Set(next.pages.map((p) => normUrl(p.url)));
    for (const key of [...pages.keys()]) if (!now.has(key)) pages.delete(key);
  }
  return { ...next, pages: [...pages.values()] };
}

/** What changed since `prev`. `next` is the MERGED snapshot (mergeSnapshots).
 *  added: pages no earlier refresh had ever seen. removed: only when this map was a full listing (else a page
 *  missing from a capped sample proves nothing). */
export function diffSnapshots(prev: PageSnapshot | null, next: PageSnapshot): PageDiff {
  if (!prev) return { id: next.id, previous_at: null, added: [], removed: [] };
  const before = new Set(prev.pages.map((p) => normUrl(p.url)));
  const after = new Set(next.pages.map((p) => normUrl(p.url)));
  return {
    id: next.id,
    previous_at: prev.mapped_at,
    added: next.pages.filter((p) => !before.has(normUrl(p.url))),
    removed: prev.pages.filter((p) => !after.has(normUrl(p.url))).map((p) => p.url),
  };
}

export const REGISTRY_PAGES_DIR = "data/registry-pages";

/** Last saved snapshot for a source, or null (never throws). Server-only: reads the filesystem. */
export function loadSnapshot(id: string, which: "current" | "prev" = "current"): PageSnapshot | null {
  try {
    const f = path.resolve(process.cwd(), REGISTRY_PAGES_DIR, which === "prev" ? `${id}.prev.json` : `${id}.json`);
    return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as PageSnapshot) : null;
  } catch {
    return null;
  }
}
