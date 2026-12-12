// Live finder: search -> extract -> facts -> quoteCheck. Offline: Tavily + Claude are injected mocks; fetch is counted.
import { test, before, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findLivePrograms, filterCandidates, type LiveDeps } from "../lib/liveFinder";
import { Budget } from "../lib/budget";
import type { ExtractedPage, Program, RunInput } from "../lib/types";

const input: RunInput = { zip: "92618", goal: "ev", applicant: "property_owner", property_type: "single_family", tier: "standard" };
const place = { city: "Irvine", county: "Orange" };
const REG = ["sce.com", "cityofirvine.org", "aqmd.gov"];

let fetchCalls = 0;
let savedFetch: typeof fetch;
before(() => {
  process.env.LEDGER_PATH = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "livefinder-")), "ledger.jsonl");
  delete process.env.TAVILY_FIXTURES;
});
beforeEach(() => {
  fetchCalls = 0;
  savedFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    fetchCalls++;
    throw new Error("network disabled in tests");
  }) as typeof fetch;
});
afterEach(() => {
  globalThis.fetch = savedFetch;
});

const budget = () => new Budget({ runId: `t-${Math.random()}`, kind: "query" });

const SCE_URL = "https://www.sce.com/residential/rebates/ev-charger";
const SCE_PAGE = "# EV Charger Rebate\n\nSCE customers can get a rebate of **$500** for a qualified Level 2 home charger.\n\nApplications are being accepted now through the online portal.";

function prog(over: Partial<Program> & { amountQuote: string; statusQuote?: string; url?: string }): Program {
  const url = over.url ?? SCE_URL;
  const evidence = [{ field: "amount", quote: over.amountQuote, url, verified: false }];
  if (over.statusQuote) evidence.push({ field: "status", quote: over.statusQuote, url, verified: false });
  return {
    program_id: "sce-ev-charger",
    name: "EV Charger Rebate",
    agency: "SCE",
    level: "utility",
    goal: "ev",
    amount: { type: "fixed", value: 500 },
    eligibility: { applicant: ["property_owner"], property_type: ["single_family"], income_qualified_only: false },
    status: over.statusQuote ? "open" : "unknown",
    status_as_of: null,
    deadline: null,
    requires_preapproval: false,
    contractor: { required: "unknown" },
    application: { who_submits: "unknown", documents: [] },
    cannot_combine_with: [],
    evidence,
    ...over,
  } as Program;
}

function deps(over: Partial<LiveDeps> & { programs?: Program[] }): Partial<LiveDeps> {
  return {
    search: async () => ({ ok: true, query: "q", results: [{ title: "SCE EV", url: SCE_URL, content: "EV rebate", score: 1 }], usage: { credits: 1 }, ms: 1 }),
    extract: async (p) => ({ ok: true, results: p.urls.map((u) => ({ url: u, raw_content: SCE_PAGE })), failed_results: [], usage: { credits: 2 }, ms: 1 }),
    facts: async () => over.programs ?? [],
    ...over,
  };
}

test("official-domain filter keeps .gov / .ca.gov / .ca.us / registry domains only", () => {
  const hits = [
    { url: "https://www.sce.com/rebates", title: "a" },
    { url: "https://energy.ca.gov/programs/ev", title: "b" },
    { url: "https://www.ci.irvine.ca.us/ev", title: "c" },
    { url: "https://www.epa.gov/ev", title: "d" },
    { url: "https://evrebates-blog.com/irvine", title: "e" },
    { url: "https://notsce.com/rebates", title: "f" },
  ];
  const got = filterCandidates(hits, REG).map((c) => c.url);
  assert.deepEqual(got, ["https://www.sce.com/rebates", "https://energy.ca.gov/programs/ev", "https://www.ci.irvine.ca.us/ev", "https://www.epa.gov/ev"]);
});

test("PDFs, non-https and duplicates are dropped", () => {
  const hits = [
    { url: "https://www.sce.com/ev" },
    { url: "https://sce.com/ev/" },
    { url: "https://www.sce.com/files/ev-rebate.pdf" },
    { url: "http://www.sce.com/other" },
    { url: "https://www.sce.com/ev#apply" },
  ];
  assert.deepEqual(filterCandidates(hits, REG).map((c) => c.url), ["https://www.sce.com/ev"]);
});

test("unverified amount quote -> program dropped", async () => {
  const r = await findLivePrograms(input, place, REG, budget(), undefined, {
    deps: deps({ programs: [prog({ amountQuote: "a rebate of $750 for any home charger installed this year" })] }),
  });
  assert.equal(r.pages.length, 1);
  assert.equal(r.programs.length, 0);
  assert.equal(fetchCalls, 0);
});

test("verified amount -> kept with source_id live:<domain>, registry level, recheck only when status verified", async () => {
  const trace: [string, boolean][] = [];
  const r = await findLivePrograms(input, place, REG, budget(), { onUrl: (u, ok) => trace.push([u, ok]) }, {
    deps: deps({
      programs: [
        prog({ amountQuote: "SCE customers can get a rebate of $500 for a qualified Level 2 home charger", statusQuote: "Applications are being accepted now" }),
        prog({ amountQuote: "SCE customers can get a rebate of $500 for a qualified Level 2 home charger" }), // same agency+name -> deduped
        prog({ name: "Other", amountQuote: "SCE customers can get a rebate of $500 for a qualified Level 2 home charger", statusQuote: "applications closed last week entirely" }),
      ],
    }),
  });
  assert.equal(r.programs.length, 2);
  const [a, b] = r.programs;
  assert.equal(a.source_id, "live:sce.com");
  assert.equal(a.level, "utility");
  assert.equal(a.status, "open");
  assert.equal(a.recheck?.result, "confirmed");
  assert.equal(b.status, "unknown");
  assert.equal(b.recheck, undefined);
  assert.deepEqual(trace, [[SCE_URL, true]]);
});

test("non-registry official domain: level guessed, administered_by = domain", async () => {
  const url = "https://www.irvineca.gov/ev";
  const r = await findLivePrograms(input, place, REG, budget(), undefined, {
    deps: deps({
      search: async () => ({ ok: true, query: "q", results: [{ title: "x", url, content: "", score: 1 }], ms: 1 }),
      programs: [prog({ url, agency: "City of Irvine", amountQuote: "SCE customers can get a rebate of $500 for a qualified Level 2 home charger" })],
    }),
  });
  assert.equal(r.programs.length, 1);
  assert.equal(r.programs[0].source_id, "live:irvineca.gov");
  assert.equal(r.programs[0].administered_by, "irvineca.gov");
});

test("timeout -> returns partial (candidates + pages), never throws", async () => {
  const t0 = Date.now();
  const r = await findLivePrograms(input, place, REG, budget(), undefined, {
    timeoutMs: 4_000,
    deps: deps({ facts: (_p: ExtractedPage[], _g, signal) => new Promise((res) => signal.addEventListener("abort", () => res([]))) as Promise<Program[]> }),
  });
  assert.ok(Date.now() - t0 < 5_500);
  assert.equal(r.candidates.length, 1);
  assert.equal(r.pages.length, 1);
  assert.equal(r.programs.length, 0);
});

test("a throwing dependency -> empty-ish result, no throw", async () => {
  const r = await findLivePrograms(input, place, REG, budget(), undefined, {
    deps: deps({ facts: async () => { throw new Error("boom"); } }),
  });
  assert.equal(r.programs.length, 0);
  assert.equal(r.pages.length, 1);
});

test("no keys -> empty result and zero network calls", async () => {
  const savedT = process.env.TAVILY_API_KEY;
  const savedA = process.env.ANTHROPIC_API_KEY;
  delete process.env.TAVILY_API_KEY;
  delete process.env.ANTHROPIC_API_KEY;
  try {
    const b = budget();
    const r = await findLivePrograms(input, place, REG, b);
    assert.deepEqual(r, { programs: [], pages: [], candidates: [] });
    assert.equal(fetchCalls, 0);
    assert.equal(b.runCredits, 0);
    // Tavily key alone (no Claude key): still no spend
    process.env.TAVILY_API_KEY = "test-not-a-key";
    const r2 = await findLivePrograms(input, place, REG, b);
    assert.equal(r2.candidates.length, 0);
    assert.equal(fetchCalls, 0);
  } finally {
    if (savedT === undefined) delete process.env.TAVILY_API_KEY;
    else process.env.TAVILY_API_KEY = savedT;
    if (savedA !== undefined) process.env.ANTHROPIC_API_KEY = savedA;
  }
});

const IQ_PAGE = "# EV Charger Rebate\n\nStandard rebate: $500 for a qualified Level 2 home charger.\n\nIncome-qualified customers (CARE/FERA) receive $1,000 for a qualified Level 2 home charger.";

test("tiers: income-qualified amount is flagged income_qualified_only, never returned as standard", async () => {
  const r = await findLivePrograms(input, place, REG, budget(), undefined, {
    deps: deps({
      extract: async (p) => ({ ok: true, results: p.urls.map((u) => ({ url: u, raw_content: IQ_PAGE })), failed_results: [], ms: 1 }),
      programs: [
        prog({ amountQuote: "Standard rebate: $500 for a qualified Level 2 home charger" }),
        // model forgot to flag the tier: the quote itself gives it away
        prog({ program_id: "sce-ev-charger-income-qualified", amount: { type: "fixed", value: 1000 }, amountQuote: "Income-qualified customers (CARE/FERA) receive $1,000 for a qualified Level 2 home charger" }),
      ],
    }),
  });
  assert.equal(r.programs.length, 2);
  const std = r.programs.find((p) => p.amount?.value === 500)!;
  const iq = r.programs.find((p) => p.amount?.value === 1000)!;
  assert.equal(std.eligibility.income_qualified_only, false);
  assert.equal(iq.eligibility.income_qualified_only, true);
});

test("known programs: matching URL is not extracted; matching agency+name is dropped", async () => {
  const extracted: string[][] = [];
  const urls = ["https://www.sce.com/a", "https://www.sce.com/b", "https://www.sce.com/c", "https://www.sce.com/d", "https://www.sce.com/e"];
  const r = await findLivePrograms(input, place, REG, budget(), undefined, {
    known: [
      { program_id: "x", agency: "Somebody", name: "Else", urls: ["https://sce.com/a/"] },
      { program_id: "y", agency: "SCE", name: "EV Charger Rebate", urls: [] },
    ],
    deps: deps({
      search: async () => ({ ok: true, query: "q", results: urls.map((url) => ({ title: "t", url, content: "", score: 1 })), ms: 1 }),
      extract: async (p) => {
        extracted.push(p.urls);
        return { ok: true, results: p.urls.map((u) => ({ url: u, raw_content: SCE_PAGE })), failed_results: [], ms: 1 };
      },
      programs: [
        prog({ url: "https://www.sce.com/b", amountQuote: "SCE customers can get a rebate of $500 for a qualified Level 2 home charger" }),
        prog({ url: "https://www.sce.com/b", name: "New Charger Bonus", amountQuote: "SCE customers can get a rebate of $500 for a qualified Level 2 home charger" }),
      ],
    }),
  });
  assert.deepEqual(extracted, [["https://www.sce.com/b", "https://www.sce.com/c", "https://www.sce.com/d"]]);
  assert.equal(r.candidates.length, 5); // unverified links stay in candidates
  assert.deepEqual(r.programs.map((p) => p.name), ["New Charger Bonus"]);
});

test("search and extract run at basic depth", async () => {
  const seen: string[] = [];
  await findLivePrograms(input, place, REG, budget(), undefined, {
    deps: deps({
      search: async (p) => { seen.push(`search:${p.search_depth}`); return { ok: true, query: "q", results: [{ title: "t", url: SCE_URL, content: "", score: 1 }], ms: 1 }; },
      extract: async (p) => { seen.push(`extract:${p.extract_depth}`); return { ok: true, results: [], failed_results: [], ms: 1 }; },
    }),
  });
  assert.deepEqual(seen, ["search:basic", "extract:basic"]);
});

test("focusPage: long page -> <= 5,000 chars around the rebate/amount lines", async () => {
  const { focusPage, PAGE_CHARS } = await import("../lib/liveFinder");
  const filler = "Navigation menu item about the city council and parks.\n".repeat(400);
  const page = `${filler}# Heat Pump Rebate\nGet a rebate of $1,000 per heat pump. Incentive amount up to $3,000. Apply online.\n${filler}`;
  const out = focusPage(page);
  assert.ok(out.length <= PAGE_CHARS);
  assert.ok(out.includes("Get a rebate of $1,000 per heat pump"));
  assert.equal(focusPage("short page $5"), "short page $5");
});

test("CivicPlus slugs of one page id are read once", () => {
  const hits = [
    { url: "https://www.anaheim.net/593/Personal-EV-Charger-Rebate" },
    { url: "https://anaheim.net/593/Private-EV-Charger-Rebate" },
    { url: "https://www.anaheim.net/594/Other" },
  ];
  assert.deepEqual(filterCandidates(hits, ["anaheim.net"]).map((c) => c.url), ["https://www.anaheim.net/593/Personal-EV-Charger-Rebate", "https://www.anaheim.net/594/Other"]);
});

test("salvagePrograms: max_tokens cut -> keeps only the records that closed, schema-checked", async () => {
  const { salvagePrograms } = await import("../lib/liveFinder");
  const rec = (id: string) => ({
    program_id: id, name: "N", agency: "A", level: "utility", administered_by: "", goal: "ev", amount_type: "fixed", amount_value: 500,
    amount_unit: "", amount_cap: 0, applicants: ["property_owner"], property_types: ["single_family"], income_qualified_only: false,
    status: "open", status_as_of: "", deadline: "", requires_preapproval: false, contractor_required: "unknown", contractor_training_required: false,
    contractor_finder_url: "", who_submits: "unknown", portal_url: "", documents: [], window: "", funding_published: false, funding_total: 0,
    funding_remaining: 0, cannot_combine_with: [], area_limited: false, area: "", notes: "a } brace \" in a string",
    evidence: [{ field: "amount", quote: "q", url: "https://x.gov" }],
  });
  const whole = JSON.stringify({ programs: [rec("a"), rec("b")] });
  assert.deepEqual(salvagePrograms(whole).map((r) => r.program_id), ["a", "b"]);
  const cut = whole.slice(0, whole.length - 40);
  assert.deepEqual(salvagePrograms(cut).map((r) => r.program_id), ["a"]);
  assert.deepEqual(salvagePrograms(JSON.stringify({ programs: [{ program_id: "bad" }] })), []);
  assert.deepEqual(salvagePrograms("not json"), []);
});
