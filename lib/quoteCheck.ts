// Lane C. Quote check: every Evidence quote must appear in the extracted text of its own URL.
// Pure code, no network. A dollar amount whose quote is not found on its page becomes null (never enters the total).
// "server-only" is deliberately not imported so scripts/build-index.ts and node:test can load this file directly.
import type { Evidence, ExtractedPage, Program } from "./types";

/** Normalizes page text and quotes the same way: lower case, plain quotes/dashes, no markdown punctuation, single spaces. */
export function normalize(s: string): string {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1") // [text](url) -> text
    .replace(/[‘’‚‛′]/g, "'")
    .replace(/[“”„‟″]/g, '"')
    .replace(/[‐-―−]/g, "-")
    .replace(/ /g, " ")
    .replace(/[*_`#>|\\]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Splits a quote on ellipses so "A … B" passes when A and B both appear, in order. */
function segments(quote: string): string[] {
  return normalize(quote)
    .split(/\s*(?:\.\.\.|…|\[\.\.\.\])\s*/)
    .map((x) => x.replace(/^["'\s]+|["'\s]+$/g, "").trim())
    .filter((x) => x.length > 0);
}

/** True when every segment of the quote is found in the page text, in order. Segments under 8 characters alone never pass. */
export function quoteOnPage(quote: string, pageNorm: string): boolean {
  const segs = segments(quote);
  if (segs.length === 0 || segs.join(" ").length < 8) return false;
  let from = 0;
  for (const seg of segs) {
    const i = pageNorm.indexOf(seg, from);
    if (i < 0) return false;
    from = i + seg.length;
  }
  return true;
}

/** Digits of a dollar figure, e.g. 1000 -> "1000"; quotes are compared with commas removed so "$1,000" matches. */
function amountInQuote(value: number, quote: string): boolean {
  const q = quote.replace(/(\d),(\d)/g, "$1$2");
  const v = String(value);
  return new RegExp(`(^|[^0-9.])${v.replace(".", "\\.")}([^0-9]|$)`).test(q);
}

export interface QuoteCheckStats {
  quotes: number;
  verified: number;
  amounts_nulled: number;
  statuses_unknowned: number;
}

/**
 * Sets Evidence.verified on every program, then downgrades any fact whose quote did not verify:
 * amount -> null, status -> "unknown", contractor.required -> "unknown", application.who_submits -> "unknown".
 * An amount is also nulled when its verified quote does not contain the amount's number.
 */
export function quoteCheck(programs: Program[], pages: ExtractedPage[]): { programs: Program[]; stats: QuoteCheckStats } {
  const byUrl = new Map<string, string>();
  for (const p of pages) byUrl.set(canonUrl(p.url), normalize(p.markdown));
  const stats: QuoteCheckStats = { quotes: 0, verified: 0, amounts_nulled: 0, statuses_unknowned: 0 };

  const out = programs.map((prog) => {
    const evidence: Evidence[] = prog.evidence.map((e) => {
      const page = byUrl.get(canonUrl(e.url));
      const verified = !!page && quoteOnPage(e.quote, page);
      stats.quotes++;
      if (verified) stats.verified++;
      return { ...e, verified };
    });
    const ok = (field: string) => evidence.some((e) => e.field === field && e.verified);
    const p: Program = { ...prog, evidence };

    if (p.amount) {
      const amountQuotes = evidence.filter((e) => e.field === "amount" && e.verified);
      const numberSeen = amountQuotes.some((e) => amountInQuote(p.amount!.value, e.quote));
      if (amountQuotes.length === 0 || !numberSeen) {
        p.amount = null;
        stats.amounts_nulled++;
      }
    }
    if (p.status !== "unknown" && !ok("status")) {
      p.status = "unknown";
      p.status_as_of = null;
      stats.statuses_unknowned++;
    }
    if (p.contractor.required !== "unknown" && !ok("contractor")) p.contractor = { ...p.contractor, required: "unknown" };
    if (p.application.who_submits !== "unknown" && !ok("application")) p.application = { ...p.application, who_submits: "unknown" };
    if (p.funding?.published && !ok("funding")) p.funding = { published: false };
    return p;
  });
  return { programs: out, stats };
}

/** Matches URLs that differ only by scheme, "www.", trailing slash or fragment. */
export function canonUrl(u: string): string {
  return u
    .trim()
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/#.*$/, "")
    .replace(/\/+$/, "")
    .toLowerCase();
}
