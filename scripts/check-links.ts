// Lane A. Link checker: every URL cited in docs/VERIFIED_FACTS.md, the sample report fixtures,
// and (if present) data/program-index*.json. HEAD first, GET fallback, 10 s timeout, browser-like UA.
// Usage: npx tsx scripts/check-links.ts   (exits non-zero on any FAIL; WARN does not fail)
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(__dirname, "..");
const TIMEOUT_MS = 10_000;
const CONCURRENCY = 6;
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36";
// Sites known to 403 automated clients while serving the page fine in a browser.
const BOT_BLOCKING = [/(^|\.)aqmd\.gov$/i];

function urlsInText(s: string): string[] {
  return (s.match(/https?:\/\/[^\s)<>"'`\]]+/g) ?? []).map((u) => u.replace(/[.,;:!?*_]+$/, ""));
}

function urlsInJson(v: unknown, out: string[] = []): string[] {
  if (typeof v === "string") out.push(...urlsInText(v));
  else if (Array.isArray(v)) v.forEach((x) => urlsInJson(x, out));
  else if (v && typeof v === "object") Object.values(v).forEach((x) => urlsInJson(x, out));
  return out;
}

function collect(): Map<string, Set<string>> {
  const found = new Map<string, Set<string>>(); // url -> source files
  const add = (urls: string[], src: string) => urls.forEach((u) => (found.get(u) ?? found.set(u, new Set()).get(u)!).add(src));
  const md = path.join(ROOT, "docs", "VERIFIED_FACTS.md");
  if (fs.existsSync(md)) add(urlsInText(fs.readFileSync(md, "utf8")), "docs/VERIFIED_FACTS.md");
  const jsonFiles = [
    ...fs.readdirSync(path.join(ROOT, "fixtures")).filter((f) => /^sample-report.*\.json$/.test(f)).map((f) => `fixtures/${f}`),
    ...(fs.existsSync(path.join(ROOT, "data")) ? fs.readdirSync(path.join(ROOT, "data")).filter((f) => /^program-index.*\.json$/.test(f)).map((f) => `data/${f}`) : []),
  ];
  for (const f of jsonFiles) add(urlsInJson(JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"))), f);
  return found;
}

type Status = "OK" | "WARN" | "FAIL";
interface Result {
  url: string;
  status: Status;
  code: number | null;
  method: string;
  note: string;
}

async function hit(url: string, method: "HEAD" | "GET"): Promise<{ code: number | null; challenged?: boolean; err?: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, { method, redirect: "follow", signal: ctrl.signal, headers: { "User-Agent": UA, Accept: "text/html,application/pdf,*/*;q=0.8" } });
    if (method === "GET") await r.body?.cancel().catch(() => {});
    // Cloudflare marks a bot challenge with `cf-mitigated: challenge`; the page itself may be fine in a browser.
    return { code: r.status, challenged: r.headers.get("cf-mitigated") === "challenge" };
  } catch (err) {
    return { code: null, err: ctrl.signal.aborted ? `timeout ${TIMEOUT_MS / 1000}s` : err instanceof Error ? (err.cause instanceof Error ? err.cause.message : err.message) : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

async function checkUrl(url: string): Promise<Result> {
  let method = "HEAD";
  let r = await hit(url, "HEAD");
  if (r.code === null || r.code >= 400) {
    method = "HEAD→GET";
    r = await hit(url, "GET");
  }
  const host = new URL(url).hostname;
  if (r.code !== null && r.code < 400) return { url, status: "OK", code: r.code, method, note: "" };
  if (r.code === 403 && r.challenged) return { url, status: "WARN", code: 403, method, note: "Cloudflare bot challenge (cf-mitigated); open in a browser" };
  if (r.code === 403 && BOT_BLOCKING.some((re) => re.test(host))) return { url, status: "WARN", code: 403, method, note: "known bot-blocking site; open in a browser" };
  return { url, status: "FAIL", code: r.code, method, note: r.err ?? `HTTP ${r.code}` };
}

async function main() {
  const found = collect();
  const urls = [...found.keys()].sort();
  console.log(`Checking ${urls.length} unique URLs (HEAD, GET fallback, ${TIMEOUT_MS / 1000}s timeout)`);
  const results: Result[] = [];
  let next = 0;
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < urls.length) {
        const u = urls[next++];
        results.push(await checkUrl(u));
      }
    }),
  );
  results.sort((a, b) => a.url.localeCompare(b.url));
  for (const r of results) console.log(`${r.status.padEnd(4)}  ${String(r.code ?? "---").padEnd(3)}  ${r.method.padEnd(8)}  ${r.url}${r.note ? `  (${r.note})` : ""}`);
  const n = (s: Status) => results.filter((r) => r.status === s).length;
  const fails = results.filter((r) => r.status === "FAIL");
  if (fails.length) {
    console.log("\nFailed URLs and where they are cited:");
    for (const f of fails) console.log(`  ${f.url}  ←  ${[...found.get(f.url)!].join(", ")}`);
  }
  const sources = new Set([...found.values()].flatMap((s) => [...s]));
  console.log(`\nSummary: ${results.length} URLs from ${sources.size} file(s) [${[...sources].join(", ")}]: ${n("OK")} OK, ${n("WARN")} WARN, ${n("FAIL")} FAIL`);
  if (results.length === 0) {
    console.log("No URLs found — not a pass.");
    process.exit(2);
  }
  process.exit(fails.length ? 1 : 0);
}

void main();
