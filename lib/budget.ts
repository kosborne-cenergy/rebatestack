// Credit budget + run modes (PRD §11a). SERVER-ONLY: import this module only from server code
// (route handlers, scripts). It reads env and writes the ledger file with node:fs.
// "server-only" is deliberately not imported so node:test can load this file directly.
import fs from "node:fs";
import path from "node:path";
import type { CreditMeter, RunMode } from "./types";

type Kind = "query" | "build";
type Reason = "run_cap" | "daily_cap";

function num(name: string, def: number): number {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && process.env[name] !== "" && process.env[name] != null ? v : def;
}

// Read at call time so env changes (tests, hot reload) take effect.
export function budgetConfig() {
  const m = process.env.RUN_MODE;
  const runMode: RunMode = m === "index" || m === "live" || m === "hybrid" ? m : "hybrid";
  return {
    runMode,
    runCap: num("TAVILY_RUN_CAP", 6),
    dailyCap: num("TAVILY_DAILY_CAP", 1500),
    buildCap: num("TAVILY_BUILD_CAP", 200),
    recheckTtlMin: num("RECHECK_TTL_MIN", 30),
    ledgerPath: path.resolve(process.cwd(), process.env.LEDGER_PATH || "data/credit-ledger.jsonl"),
  };
}

function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// Per-process cache of today's total, keyed by ledger path; refreshed on record() and on date change.
const todayCache = new Map<string, { date: string; total: number }>();

export function todayCredits(): number {
  const { ledgerPath } = budgetConfig();
  const today = localDate(new Date());
  const hit = todayCache.get(ledgerPath);
  if (hit && hit.date === today) return hit.total;
  let total = 0;
  if (fs.existsSync(ledgerPath)) {
    for (const line of fs.readFileSync(ledgerPath, "utf8").split("\n")) {
      if (!line.trim()) continue;
      try {
        const e = JSON.parse(line) as { t?: string; credits?: number };
        if (e.t && localDate(new Date(e.t)) === today) total += Number(e.credits) || 0;
      } catch {
        /* skip malformed line */
      }
    }
  }
  todayCache.set(ledgerPath, { date: today, total });
  return total;
}

export class Budget {
  readonly runId: string;
  readonly kind: Kind;
  private runTotal = 0;
  private refused?: Reason;

  constructor(opts: { runId: string; kind: Kind }) {
    this.runId = opts.runId;
    this.kind = opts.kind;
  }

  private cap(): number {
    const c = budgetConfig();
    return this.kind === "build" ? c.buildCap : c.runCap;
  }

  /** Why a spend of `estimate` would be refused, or undefined if it fits. */
  check(estimate: number): Reason | undefined {
    if (todayCredits() + estimate > budgetConfig().dailyCap) return "daily_cap";
    if (this.runTotal + estimate > this.cap()) return "run_cap";
    return undefined;
  }

  canSpend(estimate: number): boolean {
    const r = this.check(estimate);
    if (r) this.refused = r;
    return !r;
  }

  record(endpoint: string, credits: number): void {
    const { ledgerPath } = budgetConfig();
    const now = new Date();
    fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
    const line = { t: now.toISOString(), runId: this.runId, kind: this.kind, endpoint, credits };
    fs.appendFileSync(ledgerPath, JSON.stringify(line) + "\n");
    this.runTotal += credits;
    const today = localDate(now);
    const hit = todayCache.get(ledgerPath);
    if (hit && hit.date === today) hit.total += credits;
    else todayCache.delete(ledgerPath); // next todayCredits() re-reads the ledger, new line included
  }

  get runCredits(): number {
    return this.runTotal;
  }

  mode(): RunMode {
    const c = budgetConfig();
    return todayCredits() >= c.dailyCap ? "index" : c.runMode;
  }

  meter(): CreditMeter {
    const c = budgetConfig();
    const today = todayCredits();
    const m: CreditMeter = { mode: this.mode(), run_credits: this.runTotal, today_credits: today, daily_cap: c.dailyCap };
    if (today >= c.dailyCap) m.stepped_down_reason = "daily_cap";
    else if (this.refused) m.stepped_down_reason = this.refused;
    return m;
  }
}

// Reuse before re-reading: last re-check result per URL, honoured for RECHECK_TTL_MIN.
const recheckStore = new Map<string, { at: number; value: unknown }>();
export const recheckCache = {
  getFresh(url: string, now: number = Date.now()): { at: number; value: unknown } | undefined {
    const e = recheckStore.get(url);
    if (!e) return undefined;
    if (now - e.at > budgetConfig().recheckTtlMin * 60_000) {
      recheckStore.delete(url);
      return undefined;
    }
    return e;
  },
  put(url: string, value: unknown, now: number = Date.now()): void {
    recheckStore.set(url, { at: now, value });
  },
  clear(): void {
    recheckStore.clear();
  },
};

export async function withBudget<T>(
  b: Budget,
  endpoint: string,
  estimate: number,
  call: () => Promise<T & { usage?: { credits?: number } }>,
): Promise<{ ok: true; value: T } | { ok: false; reason: Reason }> {
  const reason = b.check(estimate);
  if (reason) {
    b.canSpend(estimate); // records the refusal for meter()
    return { ok: false, reason };
  }
  const value = await call();
  b.record(endpoint, value?.usage?.credits ?? estimate);
  return { ok: true, value };
}
