// Lane A. Coverage check: how much does RebateStack actually find across California?
// Runs ZIPs × upgrade types against a running server and prints a table:
//   verified programs stacked · total $ · traps · "found on official sites" cards · levels checked · seconds.
// Usage: npx tsx scripts/coverage-matrix.ts --base http://localhost:3000 [--mode hybrid|cached]
import type { Report, RunEvent } from "../lib/types";

const args = process.argv.slice(2);
const arg = (name: string, dflt: string) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : dflt;
};
const BASE = arg("base", "http://localhost:3000").replace(/\/$/, "");
const MODE = arg("mode", "hybrid");

// Spread across utilities / regions: Anaheim (APU), Irvine (SCE), Sacramento (SMUD), Los Angeles (LADWP),
// San Francisco (PG&E/CleanPowerSF), San Diego (SDG&E), Fresno (PG&E, Central Valley), Riverside (RPU).
const ZIPS = ["92805", "92618", "95814", "90012", "94103", "92101", "93721", "92501"];
const GOALS = ["heat_pump", "ev", "solar_battery", "smb_efficiency"] as const;

type Row = { zip: string; goal: string; stacked: number; total: number; traps: number; found: number; checked: string; secs: number; note: string };

async function runOnce(zip: string, goal: string): Promise<Row> {
  const url = `${BASE}/api/analyze?zip=${zip}&goal=${goal}&applicant=property_owner&property_type=single_family&tier=standard&mode=${MODE}`;
  const t0 = Date.now();
  const res = await fetch(url, { signal: AbortSignal.timeout(60_000) });
  const text = await res.text();
  const events = text
    .split("\n")
    .filter((l) => l.startsWith("data: "))
    .map((l) => JSON.parse(l.slice(6)) as RunEvent);
  const finals = events.filter((e) => e.type === "report" && e.final) as Extract<RunEvent, { type: "report" }>[];
  const rep: (Report & { discovered?: unknown[] }) | undefined = finals.at(-1)?.report;
  const err = events.find((e) => e.type === "error") as Extract<RunEvent, { type: "error" }> | undefined;
  const secs = (Date.now() - t0) / 1000;
  if (!rep) return { zip, goal, stacked: 0, total: 0, traps: 0, found: 0, checked: "-", secs, note: err?.message ?? "no report" };
  const checked = Object.entries(rep.by_level)
    .filter(([, v]) => v.checked)
    .map(([k]) => k.replace("utility_air", "util"))
    .join(",");
  return {
    zip,
    goal,
    stacked: rep.stack.length,
    total: rep.total,
    traps: rep.excluded.length,
    found: Array.isArray(rep.discovered) ? rep.discovered.length : 0,
    checked: checked || "none",
    secs,
    note: rep.stack.map((s) => s.program.name).join("; ").slice(0, 70),
  };
}

async function main() {
  const rows: Row[] = [];
  for (const zip of ZIPS) {
    // One ZIP at a time, its goals in parallel: keeps credit use and server load modest.
    rows.push(...(await Promise.all(GOALS.map((g) => runOnce(zip, g).catch((e) => ({ zip, goal: g, stacked: 0, total: 0, traps: 0, found: 0, checked: "-", secs: 0, note: String(e) }))))));
  }
  const pad = (s: string | number, n: number) => String(s).padEnd(n);
  console.log(`${pad("ZIP", 6)}${pad("upgrade", 15)}${pad("stacked", 8)}${pad("total", 9)}${pad("traps", 6)}${pad("found", 6)}${pad("checked", 22)}${pad("secs", 6)}programs`);
  for (const r of rows)
    console.log(`${pad(r.zip, 6)}${pad(r.goal, 15)}${pad(r.stacked, 8)}${pad("$" + r.total.toLocaleString("en-US"), 9)}${pad(r.traps, 6)}${pad(r.found, 6)}${pad(r.checked, 22)}${pad(r.secs.toFixed(1), 6)}${r.note}`);
  const withMoney = rows.filter((r) => r.total > 0).length;
  const withAnything = rows.filter((r) => r.total > 0 || r.found > 0).length;
  console.log(
    `\nCoverage: ${rows.length} ZIP×upgrade runs · ${withMoney} show verified money · ${withAnything} show verified money or live-found official pages · ${rows.length - withAnything} show nothing.`,
  );
}

main();
