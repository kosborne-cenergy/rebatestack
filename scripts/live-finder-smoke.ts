// ONE live run of lib/liveFinder.ts. Prints program names, amounts, status and URLs only (never keys).
// Usage: npx tsx --env-file=<path to .env.local> scripts/live-finder-smoke.ts 92618 ev
import os from "node:os";
import path from "node:path";
import { findLivePrograms } from "../lib/liveFinder";
import { Budget } from "../lib/budget";
import { domainsFor, placeFor, sourcesFor } from "../lib/registry";
import type { Goal, RunInput } from "../lib/types";

process.env.LEDGER_PATH ??= path.join(os.tmpdir(), "rebatestack-live-finder-smoke-ledger.jsonl");

async function main() {
  const zip = process.argv[2] ?? "92618";
  const goal = (process.argv[3] ?? "ev") as Goal;
  const input: RunInput = { zip, goal, applicant: "property_owner", property_type: "single_family", tier: "standard" };
  const place = placeFor(zip);
  const domains = domainsFor(sourcesFor(place, input));
  const budget = new Budget({ runId: `live-finder-smoke-${Date.now()}`, kind: "query" });
  const t0 = Date.now();
  const r = await findLivePrograms(input, { city: place.city, county: place.county }, domains, budget, {
    onUrl: (u, ok) => console.log(`  [${Date.now() - t0} ms] read ${ok ? "ok  " : "FAIL"} ${u}`),
    onStage: (s) => console.log(`- [${Date.now() - t0} ms] ${s}`),
  });
  console.log(`\n${zip} ${goal}: ${r.candidates.length} candidates, ${r.pages.length} pages, ${r.programs.length} verified programs in ${Date.now() - t0} ms; Tavily credits ${budget.runCredits}`);
  for (const c of r.candidates) console.log(`  candidate ${c.domain}  ${c.url}`);
  for (const p of r.programs) {
    const amt = p.amount ? `${p.amount.type} ${p.amount.value}${p.amount.unit ? "/" + p.amount.unit : ""}${p.amount.cap ? " cap " + p.amount.cap : ""}` : "none";
    const src = p.evidence.find((e) => e.field === "amount" && e.verified)?.url ?? "";
    console.log(`  * ${p.name} (${p.agency}, ${p.level}, ${p.source_id}) amount=${amt} status=${p.status}${p.recheck ? " [confirmed live]" : ""}\n      ${src}`);
  }
}
main().catch((e) => {
  console.error("smoke failed:", e instanceof Error ? e.message : String(e));
  process.exit(1);
});
