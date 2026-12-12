// Lane A. One live Claude step after the re-check: Haiku reads each stacked program's re-read page and says whether
// it is open, closed or waitlisted RIGHT NOW, with a verbatim quote. Our code then checks the quote is on that page;
// an unverified answer counts as "unknown". Any error, timeout or missing key returns [] and the run goes on as before.
// "server-only" is deliberately not imported so node:test can load this file directly; never import it from a client component.
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import type { Program } from "./types";
import { canonUrl, normalize } from "./quoteCheck";

export const CLAUDE_VERIFY_MODEL = "claude-haiku-5-5";
const TIMEOUT_MS = Number(process.env.CLAUDE_VERIFY_TIMEOUT_MS ?? 8_000);
const PAGE_CHARS = 6_000;
const MAX_PROGRAMS = 3;
const MAX_PAGES_PER_PROGRAM = 2;

export type ClaudeStatus = "open" | "closed" | "waitlisted" | "unknown";
export interface ClaudeVerdict {
  program_id: string;
  status: ClaudeStatus;
  quote: string | null;
  url: string | null;
}
export interface VerifyPage {
  url: string;
  markdown: string;
}

const Out = z.object({
  programs: z.array(
    z.object({
      program_id: z.string(),
      status: z.enum(["open", "closed", "waitlisted", "unknown"]),
      quote: z.string(), // "" when there is no supporting sentence
    }),
  ),
});
type Raw = z.infer<typeof Out>;

/** The parse call, injectable for tests. Must honour `signal`. */
export type ParseFn = (body: { system: string; user: string }, signal: AbortSignal) => Promise<Raw | null>;

const SYSTEM =
  "You check whether home-energy rebate programs are taking applications right now. " +
  "For each program you get its name and text from its official page, read just now. " +
  "Decide its CURRENT application status from the page text only: open, closed, waitlisted, or unknown. " +
  "Return a verbatim quote (copied exactly from the page, at most 30 words) that supports the status. " +
  'If the page does not clearly state the current status, return status "unknown" and quote "". Never guess, never paraphrase.';

/** ~PAGE_CHARS of the page, centred on the first of the program's own quotes found in it. Exported for tests. */
export function trimAround(markdown: string, quotes: string[], max = PAGE_CHARS): string {
  if (markdown.length <= max) return markdown;
  const lower = markdown.toLowerCase();
  let at = -1;
  for (const q of quotes) {
    const probe = q.trim().toLowerCase().slice(0, 60);
    if (probe.length >= 8 && (at = lower.indexOf(probe)) >= 0) break;
  }
  if (at < 0) return markdown.slice(0, max);
  const start = Math.max(0, Math.min(at - Math.floor(max / 2), markdown.length - max));
  return markdown.slice(start, start + max);
}

function pagesFor(p: Program, pages: VerifyPage[]): VerifyPage[] {
  const mine = new Set(p.evidence.map((e) => canonUrl(e.url)));
  return pages.filter((pg) => mine.has(canonUrl(pg.url)) && pg.markdown.trim()).slice(0, MAX_PAGES_PER_PROGRAM);
}

let client: Anthropic | null = null;
const defaultParse: ParseFn = async ({ system, user }, signal) => {
  client ??= new Anthropic({ maxRetries: 0 });
  const res = await client.messages.parse(
    {
      model: CLAUDE_VERIFY_MODEL,
      max_tokens: 1500,
      system,
      messages: [{ role: "user", content: user }],
      output_config: { format: zodOutputFormat(Out) },
    },
    { signal },
  );
  if (res.stop_reason === "max_tokens") return null;
  return res.parsed_output ?? null;
};

export async function claudeVerify(
  programs: Program[],
  pages: VerifyPage[],
  opts: { parse?: ParseFn; timeoutMs?: number } = {},
): Promise<ClaudeVerdict[]> {
  if (!process.env.ANTHROPIC_API_KEY) return [];
  const todo = programs.map((p) => ({ p, pages: pagesFor(p, pages) })).filter((x) => x.pages.length > 0).slice(0, MAX_PROGRAMS);
  if (todo.length === 0) return [];

  const user = todo
    .map(({ p, pages: pg }) =>
      [
        `## program_id: ${p.program_id}`,
        `Program name: ${p.name} (${p.agency})`,
        ...pg.map((x) => `--- Page ${x.url} ---\n${trimAround(x.markdown, p.evidence.map((e) => e.quote))}`),
      ].join("\n"),
    )
    .join("\n\n");

  const ac = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const timeout = new Promise<null>((resolve) => {
      timer = setTimeout(() => {
        ac.abort();
        resolve(null);
      }, opts.timeoutMs ?? TIMEOUT_MS);
    });
    const raw = await Promise.race([(opts.parse ?? defaultParse)({ system: SYSTEM, user }, ac.signal), timeout]);
    if (!raw) return [];
    const out: ClaudeVerdict[] = [];
    for (const { p, pages: pg } of todo) {
      const r = raw.programs.find((x) => x.program_id === p.program_id);
      const quote = r?.quote?.trim() ?? "";
      const status = (r?.status?.toLowerCase() ?? "unknown") as ClaudeStatus;
      // Verify in code: the quote must appear in that program's re-read page. Otherwise it is "unknown".
      const n = normalize(quote);
      const page = quote && n.length >= 8 && quote.split(/\s+/).length <= 40 ? pg.find((x) => normalize(x.markdown).includes(n)) : undefined;
      if (!page || status === "unknown" || !["open", "closed", "waitlisted"].includes(status)) {
        out.push({ program_id: p.program_id, status: "unknown", quote: null, url: null });
      } else {
        out.push({ program_id: p.program_id, status, quote, url: page.url });
      }
    }
    return out;
  } catch {
    return [];
  } finally {
    clearTimeout(timer);
  }
}

/** Apply Claude's verified verdicts. closed/waitlisted -> recheck "changed" + that status (stack() then excludes it);
 *  open -> add a verified status quote; unknown -> unchanged. */
export function applyVerdicts(programs: Program[], verdicts: ClaudeVerdict[], at = new Date().toISOString()): Program[] {
  const by = new Map(verdicts.map((v) => [v.program_id, v]));
  return programs.map((p) => {
    const v = by.get(p.program_id);
    if (!v || v.status === "unknown" || !v.quote || !v.url) return p;
    const ev = { field: "status", quote: v.quote, url: v.url, verified: true };
    if (v.status === "open") {
      if (p.evidence.some((e) => e.field === "status" && e.quote === v.quote)) return p;
      return { ...p, evidence: [...p.evidence, ev] };
    }
    // A "closed/waitlisted" read is ADVISORY: pages often keep history ("Phase 1 ... closed on Sep 4") next to a newer
    // opening, and Claude can mistake the old line for current status. Flag it on the card for a person to check,
    // but never silently drop money on one model read.
    return {
      ...p,
      recheck: { at, result: p.recheck?.result ?? "confirmed", note: `Check: Claude read this line on the page as ${v.status} — "${v.quote}"` },
    };
  });
}
