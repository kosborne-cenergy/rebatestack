// Lane A. Builds fixtures/program-index.seed.json: the hand-verified seed index the hybrid pipeline
// filters before Lane C's scripts/build-index.ts produces data/program-index.json.
// Run: npx tsx scripts/make-seed-index.ts   (reproducible: same inputs -> same file)
//
// Inputs (all on main):
//   fixtures/sample-report.json, fixtures/sample-report-92618.json  -> every stacked + excluded Program
//   fixtures/answer-key/programs-business-92805.json                -> GO ZERO small business (Lane D's record of
//                                                                      docs/VERIFIED_FACTS.md Update 2)
//   fixtures/answer-key/programs-smud-95814.json                    -> SMUD heat pump HVAC rebate (docs/VERIFIED_FACTS.md Update 4)
//   fixtures/raw/core-pages-extract.json                            -> recorded page text; every quote is re-checked
//   fixtures/95814/pages.json                                       -> recorded Sacramento page text (SMUD quotes re-checked)
// Each Program gets an extra JSON property `source_id` (registry id, data/ca-sources.json) so the pipeline
// can filter by the sources that serve a ZIP. Excluded programs keep the sample's plain-language reason as
// `status_note` (extra property, display only).
import fs from "node:fs";
import path from "node:path";
import type { Program, ProgramIndex, Report } from "../lib/types";

const root = path.resolve(__dirname, "..");
const read = <T>(p: string): T => JSON.parse(fs.readFileSync(path.join(root, p), "utf8")) as T;

export type SeedProgram = Program & { source_id: string; status_note?: string };

// Registry id per program. tech-sce-hvac is SCE's factsheet line, so it is filed under `sce` (served only in
// SCE territory, e.g. Irvine) rather than `tech-clean-ca` (served statewide, including Anaheim).
const SOURCE_ID: Record<string, string> = {
  "apu-heat-pump": "anaheim-pu",
  "aqmd-go-zero-sf": "scaqmd",
  "aqmd-go-zero-smb": "scaqmd",
  "heehra-sf": "tech-clean-ca",
  "irs-25c": "irs-energy-credits",
  "smud-heat-pump-hvac": "smud",
  "tech-sce-hvac": "sce",
};

const BUILT_AT = "2026-12-12T18:00:00Z"; // fixed so the file is byte-for-byte reproducible

function main() {
  const reports = [read<Report>("fixtures/sample-report.json"), read<Report>("fixtures/sample-report-92618.json")];
  const byId = new Map<string, SeedProgram>();
  const add = (p: Program, note?: string) => {
    if (byId.has(p.program_id)) return;
    const source_id = SOURCE_ID[p.program_id];
    if (!source_id) throw new Error(`no source_id mapped for ${p.program_id}`);
    byId.set(p.program_id, { ...p, source_id, ...(note ? { status_note: note } : {}) });
  };
  for (const r of reports) {
    for (const s of r.stack) add(s.program);
    for (const e of r.excluded) add(e.program, e.detail);
  }
  const biz = read<Program[] | { programs: Program[] }>("fixtures/answer-key/programs-business-92805.json");
  const smb = (Array.isArray(biz) ? biz : biz.programs).find((p) => p.program_id === "aqmd-go-zero-smb");
  if (!smb) throw new Error("aqmd-go-zero-smb missing from fixtures/answer-key/programs-business-92805.json");
  add(smb);
  const smud = read<{ programs: Program[] }>("fixtures/answer-key/programs-smud-95814.json").programs.find((p) => p.program_id === "smud-heat-pump-hvac");
  if (!smud) throw new Error("smud-heat-pump-hvac missing from fixtures/answer-key/programs-smud-95814.json");
  add(smud);

  // Re-check every quote against the recorded page text where we have that page (warn, never rewrite).
  const raw = read<{ results: { url: string; raw_content?: string }[] }>("fixtures/raw/core-pages-extract.json");
  const norm = (s: string) => s.replace(/[*_`]/g, "").replace(/\s+/g, " ").trim();
  const sac = read<{ results: { url: string; raw_content?: string }[] }>("fixtures/95814/pages.json");
  const pages = new Map([...raw.results, ...sac.results].map((r) => [r.url, norm(r.raw_content ?? "")]));
  let checked = 0;
  let missing = 0;
  for (const p of byId.values())
    for (const e of p.evidence) {
      const page = pages.get(e.url);
      if (page === undefined) continue;
      checked++;
      if (!page.includes(norm(e.quote))) {
        missing++;
        console.warn(`WARN quote not found on recorded page: ${p.program_id} [${e.field}] ${e.url}`);
      }
    }

  const programs = [...byId.values()].sort((a, b) => a.program_id.localeCompare(b.program_id));
  const index: ProgramIndex = { built_at: BUILT_AT, sources: new Set(programs.map((p) => p.source_id)).size, programs };
  const out = path.join(root, "fixtures/program-index.seed.json");
  fs.writeFileSync(out, JSON.stringify(index, null, 2) + "\n");
  console.log(`wrote ${programs.length} programs from ${index.sources} sources -> ${path.relative(root, out)}`);
  console.log(`quotes checked against recorded pages: ${checked} (${missing} not found); others have no recorded page`);
}

main();
