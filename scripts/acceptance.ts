// Lane A. Acceptance-test runner for the six WORKPLAN.md tests, against a running server.
// Usage: npx tsx scripts/acceptance.ts --base http://localhost:3000 [--mode cached] [--only T1,T3]
// Reads the /api/analyze SSE stream per test, prints PASS / WARN / FAIL per check with a reason,
// a coverage line (tests run / skipped), and exits non-zero on any FAIL.
import type { Report, RunEvent } from "../lib/types";

// ---------- SSE parsing (pure; unit-tested in tests/acceptance-helpers.test.ts) ----------

/** Incremental Server-Sent Events parser. Feed it text chunks in any split; it returns whole RunEvents. */
export class SseParser {
  private buf = "";
  /** Lines that were not valid JSON on a data: field. Kept so a test can report them instead of hiding them. */
  readonly bad: string[] = [];

  push(chunk: string): RunEvent[] {
    this.buf += chunk.replace(/\r\n/g, "\n");
    const out: RunEvent[] = [];
    let i: number;
    while ((i = this.buf.indexOf("\n\n")) >= 0) {
      const block = this.buf.slice(0, i);
      this.buf = this.buf.slice(i + 2);
      const ev = this.parseBlock(block);
      if (ev) out.push(ev);
    }
    return out;
  }

  /** Call at end of stream: parses a final block that had no trailing blank line. */
  flush(): RunEvent[] {
    const rest = this.buf;
    this.buf = "";
    const ev = rest.trim() ? this.parseBlock(rest) : null;
    return ev ? [ev] : [];
  }

  private parseBlock(block: string): RunEvent | null {
    // SSE: multiple data: lines in one event are joined with "\n"; comments (":") and other fields are ignored.
    const data = block
      .split("\n")
      .filter((l) => l.startsWith("data:"))
      .map((l) => l.slice(5).replace(/^ /, ""))
      .join("\n");
    if (!data) return null;
    try {
      return JSON.parse(data) as RunEvent;
    } catch {
      this.bad.push(data);
      return null;
    }
  }
}

/** Parses a whole SSE body at once (convenience for tests and canned streams). */
export function parseSse(text: string): { events: RunEvent[]; bad: string[] } {
  const p = new SseParser();
  const events = [...p.push(text), ...p.flush()];
  return { events, bad: p.bad };
}

// ---------- One run against the server ----------

export interface RunResult {
  events: RunEvent[];
  bad: string[];
  ms: number; // wall time until stream closed (or timeout)
  firstReportMs: number | null; // time to first `report` event
  finalReport: Report | null;
  anyReport: Report | null;
  errors: string[];
  timedOut: boolean;
  httpStatus: number | null;
  fetchError?: string;
}

export async function runOnce(base: string, params: Record<string, string>, timeoutMs: number): Promise<RunResult> {
  const qs = new URLSearchParams(params).toString();
  const started = Date.now();
  const res: RunResult = { events: [], bad: [], ms: 0, firstReportMs: null, finalReport: null, anyReport: null, errors: [], timedOut: false, httpStatus: null };
  const ctrl = new AbortController();
  const timer = setTimeout(() => {
    res.timedOut = true;
    ctrl.abort();
  }, timeoutMs);
  const parser = new SseParser();
  const take = (evs: RunEvent[]) => {
    for (const e of evs) {
      res.events.push(e);
      if (e.type === "report") {
        if (res.firstReportMs === null) res.firstReportMs = Date.now() - started;
        res.anyReport = e.report;
        if (e.final) res.finalReport = e.report;
      } else if (e.type === "error") res.errors.push(e.message);
    }
  };
  try {
    const r = await fetch(`${base.replace(/\/$/, "")}/api/analyze?${qs}`, { signal: ctrl.signal, headers: { Accept: "text/event-stream" } });
    res.httpStatus = r.status;
    if (!r.body) throw new Error("response has no body");
    const reader = r.body.getReader();
    const dec = new TextDecoder();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      take(parser.push(dec.decode(value, { stream: true })));
    }
    take(parser.flush());
  } catch (err) {
    if (!res.timedOut) res.fetchError = err instanceof Error ? err.message : String(err);
  } finally {
    clearTimeout(timer);
  }
  res.bad = parser.bad;
  res.ms = Date.now() - started;
  return res;
}

// ---------- Report predicates ----------

type Prog = Report["stack"][number]["program"];
const text = (p: Prog) => `${p.program_id} ${p.name} ${p.agency} ${p.administered_by ?? ""}`;
export const isAnaheimPU = (p: Prog) => /anaheim/i.test(text(p)) || /^apu[-_]/i.test(p.program_id);
export const isGoZero = (p: Prog) => /go[\s-]?zero/i.test(text(p));
export const isGoZeroSmallBiz = (p: Prog) => isGoZero(p) && /small[\s-]?business|smb|commercial/i.test(text(p));
export const isHeehra = (p: Prog) => /heehra/i.test(text(p));
export const is25C = (p: Prog) => /25c/i.test(text(p));

/** Programs in the stack with no evidence carrying both a url and a quote. */
export function unevidenced(r: Report): string[] {
  return r.stack.filter((s) => !s.program.evidence?.some((e) => e.url && e.quote)).map((s) => s.program.program_id);
}

export const stackSum = (r: Report) => r.stack.reduce((a, s) => a + s.value, 0);

// ---------- Check bookkeeping ----------

type Status = "PASS" | "WARN" | "FAIL";
interface Check {
  test: string;
  name: string;
  status: Status;
  reason: string;
}
const checks: Check[] = [];
function check(test: string, name: string, ok: boolean, reason: string, softFail = false) {
  const status: Status = ok ? "PASS" : softFail ? "WARN" : "FAIL";
  checks.push({ test, name, status, reason });
  console.log(`  ${status.padEnd(4)}  ${name}${reason ? ` — ${reason}` : ""}`);
}

const LIVE_SLOW_MS = 25_000;
function timing(test: string, r: RunResult, live: boolean) {
  const first = r.firstReportMs === null ? "none" : `${(r.firstReportMs / 1000).toFixed(1)} s`;
  console.log(`  time  total ${(r.ms / 1000).toFixed(1)} s · first report ${first} · ${r.events.length} events${r.bad.length ? ` · ${r.bad.length} unparseable` : ""}`);
  if (live) check(test, "live run under 25 s", r.ms <= LIVE_SLOW_MS, r.ms <= LIVE_SLOW_MS ? "" : `took ${(r.ms / 1000).toFixed(1)} s (WORKPLAN: cap /extract, parallelize news)`, true);
  if (live) {
    // A keyless server steps down to the index and still finishes fast; say so instead of passing "live" silently.
    const m = [...r.events].reverse().find((e) => e.type === "meter");
    const meter = m && m.type === "meter" ? m.meter : undefined;
    const ranLive = !!meter && meter.mode !== "index" && !meter.stepped_down_reason;
    check(test, "server actually ran live (credit meter)", ranLive, meter ? `meter mode ${meter.mode}${meter.stepped_down_reason ? `, stepped down: ${meter.stepped_down_reason}` : ""}, ${meter.run_credits} credits` : "no meter event", true);
  }
}

function streamHealthy(test: string, r: RunResult) {
  check(test, "stream opened", r.httpStatus === 200 && !r.fetchError, r.fetchError ? `fetch error: ${r.fetchError}` : r.httpStatus === 200 ? "" : `HTTP ${r.httpStatus}`);
  check(test, "no unparseable SSE data", r.bad.length === 0, r.bad.length ? `${r.bad.length} bad line(s), first: ${r.bad[0].slice(0, 80)}` : "");
}

function finalArrives(test: string, r: RunResult): Report | null {
  const ok = !!r.finalReport;
  const why = ok ? "" : r.timedOut ? "timed out before final report" : r.anyReport ? "only a non-final report arrived" : `no report (errors: ${r.errors.join("; ") || "none"})`;
  check(test, "final report arrives", ok, why);
  return r.finalReport;
}

// ---------- The six tests ----------

const HP_OWNER = { goal: "heat_pump", applicant: "property_owner", property_type: "single_family", tier: "standard" };

interface Ctx {
  base: string;
  mode: string;
  live: boolean;
  t1Total?: number;
}

const TESTS: { id: string; title: string; run: (c: Ctx) => Promise<void> }[] = [
  {
    id: "T1",
    title: "Anaheim 92805 · owner · single-family · heat pump",
    run: async (c) => {
      const r = await runOnce(c.base, { zip: "92805", ...HP_OWNER, mode: c.mode }, 60_000);
      streamHealthy("T1", r);
      const rep = finalArrives("T1", r);
      timing("T1", r, c.live);
      if (!rep) return;
      const stackNames = rep.stack.map((s) => s.program.name);
      check("T1", "stack has an Anaheim PU program", rep.stack.some((s) => isAnaheimPU(s.program)), `stack: ${stackNames.join(" | ") || "empty"}`);
      check("T1", "stack has GO ZERO", rep.stack.some((s) => isGoZero(s.program)), "");
      check("T1", "excluded has HEEHRA", rep.excluded.some((e) => isHeehra(e.program)), "");
      check("T1", "excluded has §25C", rep.excluded.some((e) => is25C(e.program)), "");
      check("T1", "new_for_you non-empty", rep.new_for_you?.length > 0, `${rep.new_for_you?.length ?? 0} item(s)`);
      const ue = unevidenced(rep);
      check("T1", "every stacked program has evidence (url + quote)", ue.length === 0, ue.length ? `missing: ${ue.join(", ")}` : "");
      check("T1", "total = sum of stack values", rep.total === stackSum(rep), `total ${rep.total}, sum ${stackSum(rep)}`);
      check("T1", "report is not the sample fixture", !rep.sample, rep.sample ? "sample: true (route still serves the mock)" : "", true);
      c.t1Total = rep.total;
    },
  },
  {
    id: "T2",
    title: "Irvine 92618 · same inputs",
    run: async (c) => {
      const r = await runOnce(c.base, { zip: "92618", ...HP_OWNER, mode: c.mode }, 60_000);
      streamHealthy("T2", r);
      const rep = finalArrives("T2", r);
      timing("T2", r, c.live);
      if (!rep) return;
      check("T2", "no Anaheim PU in stack", !rep.stack.some((s) => isAnaheimPU(s.program)), "");
      check("T2", "stack has GO ZERO", rep.stack.some((s) => isGoZero(s.program)), "");
      // The stale SCE factsheet trap specifically (not HEEHRA, whose text also says TECH).
      const tech = rep.excluded.find((e) => e.program.program_id === "tech-sce-hvac" || (/sce/i.test(`${text(e.program)} ${e.detail}`) && !/heehra/i.test(e.program.name)));
      check("T2", "SCE/TECH stale-factsheet trap excluded as closed", !!tech && tech.reason === "closed", tech ? `${tech.program.name} (${tech.reason})` : `excluded: ${rep.excluded.map((e) => e.program.name).join(" | ")}`);
      if (c.t1Total === undefined) check("T2", "total < T1 total", false, "T1 total unavailable (T1 skipped or failed)", true);
      else check("T2", "total < T1 total", rep.total < c.t1Total, `T2 ${rep.total} vs T1 ${c.t1Total}`);
      check("T2", "report is not the sample fixture", !rep.sample, rep.sample ? "sample: true (route still serves the mock)" : "", true);
    },
  },
  {
    id: "T3",
    title: "Unscripted CA ZIP 95814 (Sacramento)",
    run: async (c) => {
      const r = await runOnce(c.base, { zip: "95814", ...HP_OWNER, mode: c.mode }, 40_000);
      streamHealthy("T3", r);
      const rep = finalArrives("T3", r);
      check("T3", "final report within 40 s", !!rep && r.ms <= 40_000, `${(r.ms / 1000).toFixed(1)} s`);
      check("T3", "no error events", r.errors.length === 0, r.errors.join("; "));
      timing("T3", r, c.live);
      if (!rep) return;
      check("T3", "needs_address_check present (true/false)", typeof rep.needs_address_check === "boolean", `value: ${String(rep.needs_address_check)}`);
      const ue = unevidenced(rep);
      check("T3", "no stacked program without evidence", ue.length === 0, ue.length ? `missing: ${ue.join(", ")}` : `${rep.stack.length} stacked`);
      const sacramentoish = rep.stack.every((s) => !isAnaheimPU(s.program));
      check("T3", "no Anaheim PU program for a Sacramento ZIP", sacramentoish, sacramentoish ? "" : "Anaheim program in stack — likely the mock sample", true);
    },
  },
  {
    id: "T4",
    title: "Residential only · business owner / commercial is declined",
    run: async (c) => {
      for (const q of [{ applicant: "business_owner", property_type: "single_family" }, { applicant: "property_owner", property_type: "commercial" }]) {
        const r = await runOnce(c.base, { zip: "92805", goal: "heat_pump", tier: "standard", mode: c.mode, ...q } as never, 10_000);
        const errEv = r.events.find((e) => e.type === "error") as Extract<RunEvent, { type: "error" }> | undefined;
        const label = `${q.applicant}/${q.property_type}`;
        check("T4", `${label}: "residential only" message`, !!errEv && /residential/i.test(errEv.message), errEv ? `"${errEv.message}"` : "no error event");
        check("T4", `${label}: no report`, !r.anyReport, r.anyReport ? "a report was emitted" : "");
      }
    },
  },
  {
    id: "T5",
    title: "Bad input · 10001 and abcde",
    run: async (c) => {
      for (const zip of ["10001", "abcde"]) {
        const r = await runOnce(c.base, { zip, ...HP_OWNER, mode: c.mode }, 10_000);
        const errAt = r.events.findIndex((e) => e.type === "error");
        const errEv = errAt >= 0 ? (r.events[errAt] as Extract<RunEvent, { type: "error" }>) : null;
        check("T5", `${zip}: error event arrives`, !!errEv, errEv ? `"${errEv.message}"` : `events: ${r.events.map((e) => e.type).join(",") || "none"}`);
        check("T5", `${zip}: stream closes within 2 s`, r.ms <= 2000, `${r.ms} ms`);
        check("T5", `${zip}: no report`, !r.anyReport, r.anyReport ? "a report was emitted" : "");
      }
      console.log("  note  'zero API calls' is not observable from the client; check the server log / credit meter.");
    },
  },
  {
    id: "T6",
    title: "Cached mode · 92805 replay",
    run: async (c) => {
      const r = await runOnce(c.base, { zip: "92805", ...HP_OWNER, mode: "cached" }, 60_000);
      streamHealthy("T6", r);
      const rep = finalArrives("T6", r);
      console.log(`  info  time-to-first-report (cached): ${r.firstReportMs === null ? "none" : `${r.firstReportMs} ms`}`);
      timing("T6", r, false);
      if (!rep) return;
      check("T6", "report has a stack", rep.stack.length > 0, `${rep.stack.length} stacked`);
      console.log("  note  link click-through (3 citations + contractor button) is manual; run `npm run check-links` for the URL half.");
    },
  },
];

// ---------- CLI ----------

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const base = arg("base") ?? "http://localhost:3000";
  const mode = arg("mode") ?? "hybrid";
  const only = arg("only")?.split(",").map((s) => s.trim().toUpperCase());
  const ctx: Ctx = { base, mode, live: mode !== "cached" };
  console.log(`RebateStack acceptance · base ${base} · mode ${mode} (T6 always cached) · ${new Date().toISOString()}`);
  const ran: string[] = [];
  const skipped: string[] = [];
  for (const t of TESTS) {
    if (only && !only.includes(t.id)) {
      skipped.push(t.id);
      continue;
    }
    console.log(`\n${t.id}  ${t.title}`);
    try {
      await t.run(ctx);
    } catch (err) {
      check(t.id, "test ran without throwing", false, err instanceof Error ? err.message : String(err));
    }
    ran.push(t.id);
  }
  const n = (s: Status) => checks.filter((c) => c.status === s).length;
  console.log("\nSummary");
  for (const id of ran) {
    const cs = checks.filter((c) => c.test === id);
    const st: Status = cs.some((c) => c.status === "FAIL") ? "FAIL" : cs.some((c) => c.status === "WARN") ? "WARN" : "PASS";
    console.log(`  ${id}  ${st.padEnd(4)}  ${cs.filter((c) => c.status === "PASS").length}/${cs.length} checks pass`);
  }
  console.log(`\nCoverage: ${ran.length} of ${TESTS.length} tests run (${ran.join(",") || "none"}), ${skipped.length} skipped (${skipped.join(",") || "none"}); ${checks.length} checks: ${n("PASS")} PASS, ${n("WARN")} WARN, ${n("FAIL")} FAIL`);
  if (ran.length === 0) {
    console.log("Nothing ran — not a pass.");
    process.exit(2);
  }
  process.exit(n("FAIL") > 0 ? 1 : 0);
}

// Run only when executed directly (tests import the helpers above).
if (/acceptance\.ts$/.test(process.argv[1] ?? "")) void main();
