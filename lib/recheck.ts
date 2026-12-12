// Lane C. Live re-check at query time (PRD §7b Path 2): re-read the matched programs' pages in ONE /extract batch
// and re-verify each amount and status quote. Sets Program.recheck; Lane D decides what a "changed" or "failed" program does to the total.
import type { Emit } from "./events";
import type { Program } from "./types";
import { extractPages, offlineMode } from "./extract";
import { withBudget, type Budget } from "./budget";
import { canonUrl, normalize, quoteCheck } from "./quoteCheck";

const MAX_PAGES = Number(process.env.RECHECK_MAX_PAGES ?? 8);

// Plain statements that a program has stopped taking applications. Conditional wording ("may be paused") does not count.
const CLOSURE = /\b(funding (has been |is )?(exhausted|depleted)|fully (reserved|subscribed)|no longer accepting|not (currently )?accepting (new )?applications|wait ?list(ed)?|(is|are|has been|have been) (paused|suspended)|closed to new)\b/i;

/** First sentence on the page that announces a closure and is not one of the program's own quotes. Exported for tests. */
export function closureSentence(markdown: string, ownQuotesNormalized: Set<string>): string | null {
  for (const raw of markdown.split(/(?<=[.!?])\s+|\n+/)) {
    const sentence = raw.replace(/[*_#>`|]/g, " ").replace(/\s+/g, " ").trim();
    if (sentence.length < 12 || !CLOSURE.test(sentence)) continue;
    const n = normalize(sentence);
    if ([...ownQuotesNormalized].some((q) => q.includes(n) || n.includes(q))) continue;
    return sentence.length > 220 ? sentence.slice(0, 217) + "..." : sentence;
  }
  return null;
}

/** The pages that back a program's amount and status, then any other evidence page. */
function keyUrls(p: Program): string[] {
  const first = p.evidence.filter((e) => e.field === "amount" || e.field === "status").map((e) => e.url);
  return [...new Set([...first, ...p.evidence.map((e) => e.url)])];
}

export async function recheckPrograms(programs: Program[], emit: Emit): Promise<Program[]> {
  return (await recheckProgramsWithPages(programs, emit)).programs;
}

/** Same as recheckPrograms, and also returns the page text it re-read (for the Claude status step). */
export async function recheckProgramsWithPages(
  programs: Program[],
  emit: Emit,
  budget?: Budget,
): Promise<{ programs: Program[]; pages: { url: string; markdown: string }[] }> {
  const t = () => Date.now();
  const t0 = t();
  // Pick up to MAX_PAGES URLs, taking each program's most important page first.
  const urls: string[] = [];
  for (let round = 0; urls.length < MAX_PAGES; round++) {
    let added = false;
    for (const p of programs) {
      const u = keyUrls(p)[round];
      if (u && !urls.some((x) => canonUrl(x) === canonUrl(u)) && urls.length < MAX_PAGES) {
        urls.push(u);
        added = true;
      }
    }
    if (!added) break;
  }

  emit({ type: "stage_start", stage: "recheck", label: `Re-checking ${programs.length} matched programs live on ${urls.length} official pages`, t: t0 });
  // With a Budget (and a live Tavily key), the /extract goes through withBudget: the run cap is checked first and the
  // actual credits from Tavily's include_usage land in the ledger (estimate: 2 credits per 5 pages, advanced).
  let read: Awaited<ReturnType<typeof extractPages>>;
  if (budget && !offlineMode()) {
    const r = await withBudget(budget, "extract(advanced, lane C recheck)", Math.ceil(urls.length / 5) * 2, async () => {
      const x = await extractPages(urls);
      // Tavily charges nothing for failed URLs: if no page came back live, record 0 instead of the estimate.
      const bad = new Set(x.failed.map((f) => canonUrl(f.url)));
      const liveOk = x.pages.filter((p) => !bad.has(canonUrl(p.url))).length;
      const credits = x.credits ?? (liveOk === 0 ? 0 : undefined);
      return { ...x, usage: credits != null ? { credits } : undefined };
    });
    if (!r.ok) {
      const at = new Date().toISOString();
      const note = r.reason === "daily_cap" ? "Daily credit limit reached; showing the indexed facts." : "Credit limit for this search reached; showing the indexed facts.";
      emit({ type: "stage_done", stage: "recheck", label: "Live re-check skipped: credit limit", count: 0, ms: t() - t0, t: t() });
      return { programs: programs.map((p) => ({ ...p, recheck: { at, result: "failed" as const, note } })), pages: [] };
    }
    read = r.value;
  } else {
    read = await extractPages(urls);
  }
  const { pages, failed, fromFixture } = read;
  const failedSet = new Set(failed.map((f) => canonUrl(f.url)));
  const livePages = fromFixture ? pages : pages.filter((p) => !failedSet.has(canonUrl(p.url)));
  for (const u of urls) emit({ type: "url", stage: "recheck", url: u, ok: !failedSet.has(canonUrl(u)), t: t() });

  const at = new Date().toISOString();
  const readable = new Set(livePages.map((p) => canonUrl(p.url)));
  const out = programs.map((p) => {
    const mine = keyUrls(p).filter((u) => readable.has(canonUrl(u)));
    if (mine.length === 0) {
      return { ...p, recheck: { at, result: "failed" as const, note: "Official page could not be re-read just now; showing the indexed facts." } };
    }
    // Re-verify only the evidence whose page we re-read; keep the rest as indexed.
    const reread = { ...p, evidence: p.evidence.filter((e) => readable.has(canonUrl(e.url))) };
    const { programs: [checked] } = quoteCheck([reread], livePages);
    const amountLost = !!p.amount && !checked.amount && reread.evidence.some((e) => e.field === "amount");
    const statusLost = p.status !== "unknown" && checked.status === "unknown" && reread.evidence.some((e) => e.field === "status");
    const evidence = p.evidence.map((e) => checked.evidence.find((c) => c.field === e.field && c.url === e.url && c.quote === e.quote) ?? e);
    if (amountLost || statusLost) {
      const what = [amountLost && `amount quote ("${p.evidence.find((e) => e.field === "amount")?.quote ?? ""}")`, statusLost && "status quote"].filter(Boolean).join(" and ");
      return {
        ...p,
        evidence,
        amount: amountLost ? null : p.amount,
        status: statusLost ? ("unknown" as const) : p.status,
        recheck: { at, result: "changed" as const, note: `The ${what} is no longer on the official page.` },
      };
    }
    // Closure-notice guard (Kevin, issue #3): the old quotes can still be on the page under a new "fully reserved" banner.
    if (p.status !== "closed" && p.status !== "waitlisted") {
      const own = new Set(p.evidence.map((e) => normalize(e.quote)));
      for (const u of mine) {
        const page = livePages.find((x) => canonUrl(x.url) === canonUrl(u));
        const hit = page && closureSentence(page.markdown, own);
        if (hit) {
          return { ...p, evidence, amount: null, recheck: { at, result: "changed" as const, note: `Page now says: "${hit}" Left out of the total until a person checks.` } };
        }
      }
    }
    return { ...p, evidence, recheck: { at, result: "confirmed" as const } };
  });

  const confirmed = out.filter((p) => p.recheck?.result === "confirmed").length;
  emit({
    type: "stage_done",
    stage: "recheck",
    label: `${confirmed}/${out.length} confirmed live${fromFixture ? " (saved pages)" : ""}`,
    count: confirmed,
    failed: failed.length,
    ms: t() - t0,
    t: t(),
  });
  return { programs: out, pages: livePages.map((p) => ({ url: p.url, markdown: p.markdown })) };
}
