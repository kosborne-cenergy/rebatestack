// Lane A. The program index the hybrid pipeline matches against: the hand-verified seed
// (fixtures/program-index.seed.json) UNIONED with every data/program-index*.json that exists at runtime
// (the wide heat-pump index, EV/solar, efficiency, regional, Ed's build-index output ...), deduped so the
// same rebate is never stacked twice. Server code only (node:fs).
//
// Rules (in order):
//  - every program must carry a source_id and a well-formed shape, else it is skipped;
//  - a file that is missing or fails to parse is skipped (never fatal);
//  - data/program-index.json is skipped only when every id in it is already a seed id;
//  - duplicates are grouped by: same program_id; an explicit pair in DUPLICATE_OF; same agency + normalized
//    name; or same amount-evidence URL + same amount. The last two never merge a water heater with an HVAC
//    program (different upgrades for the same home) and never cross goals;
//  - a group keeps the SEED record when it has one (seed wins, its status included); otherwise the record
//    with the most conservative status (closed > unknown > waitlisted > open), ties to the earlier file.
import fs from "node:fs";
import path from "node:path";
import type { Program, ProgramIndex } from "./types";
import seedIndex from "../fixtures/program-index.seed.json";

export type IndexedProgram = Program & { source_id?: string };

/** Known duplicates (data/program-index.wide.report.md "Duplicates of seed programs" + Ed's data/program-index.json). */
export const DUPLICATE_OF: Record<string, string> = {
  "apu-heat-pump-hvac": "apu-heat-pump", // same APU $200/ton rebate, same page
  "apu-heat-pump-mini-split": "apu-heat-pump", // quotes the same $200/ton line: one rebate
  "smud-heat-pump-hvac-gas-to-electric": "smud-heat-pump-hvac",
  "tech-heehra-single-family": "heehra-sf",
  "cec-heehra-single-family": "heehra-sf", // CEC administers, TECH implements; use TECH (seed, closed)
  "sce-tech-heat-pump-hvac-single-family": "tech-sce-hvac", // seed closed wins over "unknown"
  "aqmd-go-zero-single-family-hvac": "aqmd-go-zero-sf", // seed $1,000 (3+ tons) wins over FAQ $500
  "aqmd-go-zero-single-family": "aqmd-go-zero-sf", // Ed's index: same GO ZERO single-family HVAC rebate
  "cec-heehra-multifamily": "tech-heehra-multifamily", // same HEEHRA multifamily rebate; CEC open vs TECH closed -> closed
  "aqmd-go-zero-multifamily": "aqmd-go-zero-multifamily-hvac", // Ed's index: GO ZERO MF Phase 2, one line per upgrade in the wide index
  "aqmd-go-zero-small-business": "aqmd-go-zero-smb", // Ed's index: same GO ZERO small-business $4,000 rebate
};

const STATUS_RANK: Record<Program["status"], number> = { closed: 3, unknown: 2, waitlisted: 1, open: 0 };

export const normName = (s: string): string => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function normUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.hostname.toLowerCase().replace(/^www\./, "")}${u.pathname.replace(/\/+$/, "")}`.toLowerCase();
  } catch {
    return url.trim().toLowerCase().replace(/\/+$/, "");
  }
}

/** Water heater vs space-conditioning (HVAC) upgrade: same goal, different equipment, both can be claimed. */
export function upgradeKind(p: Pick<Program, "program_id" | "name"> & { amount?: Program["amount"] }): "water_heater" | "other" {
  const text = `${p.program_id} ${p.name} ${p.amount?.unit ?? ""}`;
  return /water[\s_-]*heater|hpwh/i.test(text) ? "water_heater" : "other";
}

/** Make water-heater cards distinguishable from HVAC cards on the same agency. */
function labelWaterHeater(p: IndexedProgram): IndexedProgram {
  if (upgradeKind(p) !== "water_heater" || /water heater/i.test(p.name)) return p;
  return { ...p, name: `${p.name} (water heater)` };
}

function amountKey(p: Program): string | null {
  const a = p.amount;
  if (!a) return null;
  return `${a.type}|${a.value}|${normName(a.unit ?? "")}|${a.cap ?? ""}`;
}

function wellFormed(p: unknown): p is IndexedProgram {
  const x = p as IndexedProgram;
  return (
    !!x &&
    typeof x.program_id === "string" &&
    typeof x.source_id === "string" &&
    x.source_id.length > 0 &&
    typeof x.name === "string" &&
    typeof x.agency === "string" &&
    typeof x.goal === "string" &&
    typeof x.status === "string" &&
    x.status in STATUS_RANK &&
    Array.isArray(x.eligibility?.applicant) &&
    Array.isArray(x.eligibility?.property_type) &&
    Array.isArray(x.evidence) &&
    Array.isArray(x.cannot_combine_with)
  );
}

export interface IndexLayer {
  name: string; // "seed" or the data file name
  seed: boolean;
  built_at?: string;
  programs: unknown[];
}

export interface MergedIndex {
  built_at: string;
  programs: IndexedProgram[];
  /** kept program_id -> program_ids merged into it */
  merged: Record<string, string[]>;
  /** where each kept program came from */
  origin: Record<string, string>;
  skipped: string[]; // human-readable reasons (bad files, bad records)
}

/** Union the layers (earlier layer = higher precedence; seed layers win), then dedupe. Pure. */
export function mergeIndex(layers: IndexLayer[]): MergedIndex {
  const skipped: string[] = [];
  const all: { p: IndexedProgram; seed: boolean; order: number; layer: string }[] = [];
  for (const layer of layers)
    for (const raw of layer.programs) {
      if (!wellFormed(raw)) {
        skipped.push(`${layer.name}: dropped ${(raw as { program_id?: string })?.program_id ?? "(no id)"} (no source_id or malformed)`);
        continue;
      }
      // Index entries never carry a live re-check stamp: only this run's re-check may set `recheck`.
      const { recheck: _r, ...p } = raw;
      all.push({ p: labelWaterHeater(p as IndexedProgram), seed: layer.seed, order: all.length, layer: layer.name });
    }

  // Union-find over record positions.
  const parent = all.map((_, i) => i);
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i])));
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb);
  };

  const byId = new Map<string, number>();
  const byName = new Map<string, number>();
  const byAmountUrl = new Map<string, number>();
  for (let i = 0; i < all.length; i++) {
    const p = all[i].p;
    const link = (m: Map<string, number>, key: string) => {
      const j = m.get(key);
      if (j === undefined) m.set(key, i);
      else union(i, j);
    };
    link(byId, p.program_id);
    const kind = upgradeKind(p);
    link(byName, `${p.goal}|${kind}|${normName(p.agency)}|${normName(p.name)}`);
    const ak = amountKey(p);
    if (ak)
      for (const e of p.evidence)
        if (e.field === "amount" && e.url) link(byAmountUrl, `${p.goal}|${kind}|${normUrl(e.url)}|${ak}`);
  }
  // Explicit pairs (transitive: cec-heehra-multifamily -> tech-heehra-multifamily).
  for (const [dup, of] of Object.entries(DUPLICATE_OF)) {
    const a = byId.get(dup);
    const b = byId.get(of);
    if (a !== undefined && b !== undefined) union(a, b);
  }

  const groups = new Map<number, number[]>();
  for (let i = 0; i < all.length; i++) {
    const r = find(i);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r)!.push(i);
  }

  const programs: IndexedProgram[] = [];
  const merged: Record<string, string[]> = {};
  const origin: Record<string, string> = {};
  for (const members of [...groups.values()].sort((a, b) => a[0] - b[0])) {
    const seeds = members.filter((i) => all[i].seed);
    const keep =
      seeds.length > 0
        ? seeds[0]
        : [...members].sort((a, b) => STATUS_RANK[all[b].p.status] - STATUS_RANK[all[a].p.status] || a - b)[0];
    const kept = all[keep].p;
    programs.push(kept);
    origin[kept.program_id] = all[keep].layer;
    const dropped = [...new Set(members.filter((i) => i !== keep).map((i) => all[i].p.program_id))].filter((id) => id !== kept.program_id);
    if (dropped.length) merged[kept.program_id] = dropped;
  }

  const built = layers.map((l) => l.built_at).filter((s): s is string => !!s).sort();
  return { built_at: built.at(-1) ?? "", programs, merged, origin, skipped };
}

/** File order: wide first, then the other program-index.<name>.json alphabetically, then Ed's program-index.json. */
export function indexFiles(dir: string): string[] {
  let names: string[];
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const extra = names.filter((f) => /^program-index\.[^/\\]+\.json$/i.test(f)).sort((a, b) => {
    const w = (f: string) => (f === "program-index.wide.json" ? 0 : 1);
    return w(a) - w(b) || a.localeCompare(b);
  });
  return [...extra, ...(names.includes("program-index.json") ? ["program-index.json"] : [])];
}

/** Read seed + every data/program-index*.json in `dir`. Missing or unparseable files are skipped. */
export function loadLayers(dir: string, seed: ProgramIndex = seedIndex as unknown as ProgramIndex): { layers: IndexLayer[]; skipped: string[] } {
  const skipped: string[] = [];
  const layers: IndexLayer[] = [{ name: "seed", seed: true, built_at: seed.built_at, programs: seed.programs }];
  const seedIds = new Set(seed.programs.map((p) => p.program_id));
  for (const f of indexFiles(dir)) {
    let j: { built_at?: string; programs?: unknown };
    try {
      j = JSON.parse(fs.readFileSync(path.join(dir, f), "utf8"));
    } catch (e) {
      skipped.push(`${f}: unreadable (${e instanceof Error ? e.message : String(e)})`);
      continue;
    }
    if (!j || !Array.isArray(j.programs)) {
      skipped.push(`${f}: no programs array`);
      continue;
    }
    const programs = j.programs as { program_id?: string }[];
    if (f === "program-index.json" && programs.length > 0 && programs.every((p) => p?.program_id && seedIds.has(p.program_id))) {
      skipped.push(`${f}: only seed ids`);
      continue;
    }
    layers.push({ name: f, seed: false, built_at: typeof j.built_at === "string" ? j.built_at : undefined, programs });
  }
  return { layers, skipped };
}

let cached: MergedIndex | null = null;

/** The merged index for this process (read once). */
export function programIndex(): MergedIndex {
  if (cached) return cached;
  const dir = path.join(/*turbopackIgnore: true*/ process.cwd(), "data");
  const { layers, skipped } = loadLayers(dir);
  const m = mergeIndex(layers);
  cached = { ...m, skipped: [...skipped, ...m.skipped] };
  return cached;
}
