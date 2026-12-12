// Lane C. Path 1 (PRD §7b): build data/program-index.json from official program pages.
//   npx tsx scripts/build-index.ts --fixture            # the 8 saved core pages, 0 Tavily credits (needs ANTHROPIC_API_KEY)
//   npx tsx scripts/build-index.ts                      # every registry seed URL, live /extract in batches of 20
//   npx tsx scripts/build-index.ts --dry                # print, don't write
// Prints a summary and every amount/status with its quote and whether it verified.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { extractFacts } from "../lib/facts";
import { quoteCheck } from "../lib/quoteCheck";
import { extractPages, fixturePages } from "../lib/extract";
import type { ExtractedPage, Goal, Program, ProgramIndex } from "../lib/types";

// Load .env.local for scripts (Next does this for the app).
for (const f of [".env.local", ".env"]) {
  const p = path.join(process.cwd(), f);
  if (!existsSync(p)) continue;
  for (const line of readFileSync(p, "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
    if (m && !process.env[m[1]] && m[2]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}

const args = new Set(process.argv.slice(2));
const OUT = path.join(process.cwd(), "data/program-index.json");
const GOALS: Goal[] = ["heat_pump", "ev", "smb_efficiency", "solar_battery"];

async function pagesToRead(): Promise<{ pages: ExtractedPage[]; sources: number }> {
  if (args.has("--fixture")) {
    const pages = [...fixturePages().values()];
    return { pages, sources: new Set(pages.map((p) => new URL(p.url).hostname)).size };
  }
  const reg = JSON.parse(readFileSync(path.join(process.cwd(), "data/ca-sources.json"), "utf8")) as { sources: { id: string; seed_urls?: string[] }[] };
  const urls = [...new Set(reg.sources.flatMap((s) => s.seed_urls ?? []))];
  const cap = Number(process.env.TAVILY_BUILD_CAP ?? 200);
  const pages: ExtractedPage[] = [];
  for (let i = 0; i < urls.length; i += 20) {
    const r = await extractPages(urls.slice(i, i + 20));
    pages.push(...r.pages);
    for (const f of r.failed) console.warn(`  failed: ${f.url} (${f.error})`);
    if (r.credits) console.log(`  batch ${i / 20 + 1}: ${r.credits} credits`);
    if (pages.length >= cap) break;
  }
  return { pages, sources: reg.sources.length };
}

function show(p: Program) {
  const q = (f: string) => p.evidence.find((e) => e.field === f);
  const a = q("amount");
  const s = q("status");
  const amt = p.amount ? `${p.amount.type} $${p.amount.value}${p.amount.unit ? "/" + p.amount.unit : ""}` : "no verified amount";
  console.log(`\n• ${p.program_id}  [${p.level}] ${p.name}`);
  console.log(`  amount: ${amt}${a ? `  ${a.verified ? "✓" : "✗"} "${a.quote.slice(0, 110)}"` : ""}`);
  console.log(`  status: ${p.status}${s ? `  ${s.verified ? "✓" : "✗"} "${s.quote.slice(0, 110)}"` : ""}`);
  console.log(`  contractor: ${p.contractor.required} · files: ${p.application.who_submits}`);
}

async function main() {
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("ANTHROPIC_API_KEY is not set. Add it to .env.local.");
    process.exit(1);
  }
  const started = Date.now();
  const { pages, sources } = await pagesToRead();
  console.log(`Reading ${pages.length} pages with ${"claude-sonnet-5-5"}…`);
  const indexedAt = new Date().toISOString();
  const raw = await extractFacts(pages, GOALS, { indexedAt, onError: (m) => console.error("  " + m) });
  const checked = quoteCheck(raw, pages);
  const stats = checked.stats;
  // Registry id per program (the pipeline matches programs to a ZIP's sources by source_id).
  const reg = JSON.parse(readFileSync(path.join(process.cwd(), "data/ca-sources.json"), "utf8")) as { sources: { id: string; domain: string; layer: string }[] };
  const sourceFor = (p: Program) => {
    const host = (() => { try { return new URL(p.evidence[0]?.url ?? "").hostname.replace(/^www\./, ""); } catch { return ""; } })();
    const hits = reg.sources.filter((x) => host === x.domain || host.endsWith("." + x.domain));
    if (hits.length > 1) return (hits.find((x) => (p.level === "utility") === x.layer.startsWith("utility")) ?? hits[0]).id;
    return hits[0]?.id;
  };
  // Programs limited to part of an agency's area (e.g. San Fernando Valley ZIPs) are left out until the index can match by area.
  const areaLimited = checked.programs.filter((p) => (p as Program & { area?: string }).area);
  for (const p of areaLimited) console.log(`  left out (area-limited: ${(p as Program & { area?: string }).area}): ${p.program_id}`);
  const programs = checked.programs.filter((p) => !areaLimited.includes(p)).map((p) => ({ ...p, source_id: sourceFor(p) }));
  programs.forEach(show);
  console.log(
    `\n${programs.length} programs · ${stats.verified}/${stats.quotes} quotes verified · ${stats.amounts_nulled} amounts nulled · ${stats.statuses_unknowned} statuses set to unknown · ${((Date.now() - started) / 1000).toFixed(1)} s`,
  );
  const index: ProgramIndex = { built_at: indexedAt, sources, programs };
  if (args.has("--dry")) return;
  writeFileSync(OUT, JSON.stringify(index, null, 2) + "\n");
  console.log(`Wrote ${path.relative(process.cwd(), OUT)}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
