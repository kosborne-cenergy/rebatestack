// Lane A guardrails, live: run /api/analyze for a small ZIP × goal grid and check every final report.
// Usage: npm run invariants -- --base http://localhost:3000 --zips 92805,92618,95814 --goals heat_pump,ev [--mode hybrid]
// Prints PASS / WARN / FAIL per cell. Exits 1 on any hard violation or a cell with no final report.
import type { Report, RunEvent } from "../lib/types";
import { checkReport, hardViolations } from "../lib/invariants";

const args = process.argv.slice(2);
const arg = (name: string, dflt: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const BASE = arg("base", "http://localhost:3000").replace(/\/$/, "");
const ZIPS = arg("zips", "92805,92618,95814").split(",").map((s) => s.trim()).filter(Boolean);
const GOALS = arg("goals", "heat_pump,ev").split(",").map((s) => s.trim()).filter(Boolean);
const MODE = arg("mode", "hybrid");
const TIMEOUT = Number(arg("timeout", "90000"));

async function finalReport(zip: string, goal: string): Promise<Report> {
  const qs = new URLSearchParams({ zip, goal, applicant: "property_owner", property_type: "single_family", tier: "standard", mode: MODE });
  const res = await fetch(`${BASE}/api/analyze?${qs}`, { signal: AbortSignal.timeout(TIMEOUT), headers: { Accept: "text/event-stream" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const events = (await res.text())
    .split("\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => JSON.parse(l.slice(6)) as RunEvent);
  const finals = events.filter((e) => e.type === "report" && e.final) as Extract<RunEvent, { type: "report" }>[];
  const rep = finals.at(-1)?.report;
  if (!rep) {
    const err = events.find((e) => e.type === "error") as Extract<RunEvent, { type: "error" }> | undefined;
    throw new Error(`no final report${err ? ` (${err.message})` : ""}`);
  }
  return rep;
}

async function main() {
  console.log(`RebateStack invariants · base ${BASE} · mode ${MODE} · ${ZIPS.length} ZIPs × ${GOALS.length} goals`);
  let hard = 0;
  let cells = 0;
  for (const zip of ZIPS)
    for (const goal of GOALS) {
      cells++;
      const tag = `${zip} ${goal.padEnd(14)}`;
      try {
        const rep = await finalReport(zip, goal);
        const r = checkReport(rep);
        const h = hardViolations(r);
        const w = r.violations.filter((x) => x.startsWith("warn:"));
        const found = Array.isArray((rep as Report & { discovered?: unknown[] }).discovered) ? (rep as Report & { discovered: unknown[] }).discovered.length : 0;
        const summary = `total $${rep.total.toLocaleString("en-US")} · stacked ${rep.stack.length} · found ${found}`;
        console.log(`${h.length ? "FAIL" : w.length ? "WARN" : "PASS"} ${tag} ${summary}`);
        for (const x of [...h, ...w]) console.log(`       ${x}`);
        hard += h.length;
      } catch (e) {
        hard++;
        console.log(`FAIL ${tag} ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  console.log(`\n${cells} cells checked · ${hard} hard violation(s)`);
  process.exit(hard ? 1 : 0);
}

main();
