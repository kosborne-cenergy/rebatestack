// Lane E support. Browser smoke test for whichever UI is live: Lily's "/" or the fallback "/demo".
// Usage: npm run ui-smoke -- --base http://localhost:3000 [--path /demo | --path demo] [--timeout 40]
// With no --path it runs BOTH "/" and "/demo" (either may be the primary page on Build Day).
// Residential only: no business/commercial UI flow is driven; one API check confirms
// applicant=business_owner is refused with the "Residential only" message.
// Does NOT start or stop a server. Text-based selectors only, so it works on any layout that shows
// the right words. Prints PASS / WARN / FAIL per check, a coverage line, and exits 1 on any FAIL.
// Screenshots (1440x900 viewport, not full page) -> test-results/ui-smoke/<root|demo>/<zip>.png
import { chromium, type Locator, type Page } from "@playwright/test";
import { mkdirSync } from "node:fs";
import path from "node:path";

type Status = "PASS" | "WARN" | "FAIL";
interface Row {
  where: string;
  zip: string;
  check: string;
  status: Status;
  detail: string;
}

function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

const BASE = arg("base", "http://localhost:3000").replace(/\/$/, "");
// Git Bash rewrites a bare "/demo" argument to "C:/Program Files/Git/demo"; undo that. "--path demo" also works.
const unMsys = (p: string) => (/^\/?[A-Za-z]:[\\/]/.test(p) ? p.replace(/\\/g, "/").replace(/^.*?\/Git(?=\/)/i, "") : p);
const PATH_ARG = process.argv.includes("--path") ? unMsys(arg("path", "/")) : null;
const PATHS = PATH_ARG === null ? ["/", "/demo"] : [PATH_ARG.startsWith("/") ? PATH_ARG : `/${PATH_ARG}`];
let PATH = PATHS[0];
const TIMEOUT_MS = Number(arg("timeout", "40")) * 1000;
const OUT_DIR = path.join("test-results", "ui-smoke");
const OFFICIAL = /^https?:\/\/([a-z0-9-]+\.)*(aqmd\.gov|anaheim\.net|techcleanca\.com|irs\.gov)(\/|$)/i;
const BAD_TEXT = /\b(error|exception|undefined|NaN)\b/;

const rows: Row[] = [];
const add = (zip: string, check: string, status: Status, detail: string) => rows.push({ where: PATH, zip, check, status, detail });
const slug = (p: string) => p.replace(/^\/+|\/+$/g, "").replace(/[^a-z0-9]+/gi, "-") || "root";

/** First input whose label / placeholder / aria-label matches /zip/i, else the first text input. */
async function findZipInput(page: Page): Promise<{ loc: Locator; how: string } | null> {
  const candidates: [Locator, string][] = [
    [page.getByLabel(/zip/i), "label"],
    [page.getByPlaceholder(/zip/i), "placeholder"],
    [page.locator("input[aria-label*='zip' i], input[name*='zip' i], input[id*='zip' i]"), "aria-label/name/id"],
    [page.locator("input[type='text'], input:not([type]), input[type='search'], input[type='tel'], input[inputmode='numeric']"), "first text input"],
  ];
  for (const [loc, how] of candidates) {
    const n = await loc.count();
    for (let i = 0; i < n; i++) {
      const el = loc.nth(i);
      const tag = await el.evaluate((e) => e.tagName.toLowerCase()).catch(() => "");
      if ((tag === "input" || tag === "textarea") && (await el.isVisible())) return { loc: el, how };
    }
  }
  return null;
}

async function bodyText(page: Page): Promise<string> {
  return page.evaluate(() => document.body?.innerText ?? "").catch(() => "");
}

/** Poll until every pattern matches the page text, or the timeout runs out. Returns the last text seen. */
async function waitForText(page: Page, patterns: RegExp[], timeoutMs: number): Promise<string> {
  const end = Date.now() + timeoutMs;
  let text = "";
  while (Date.now() < end) {
    text = await bodyText(page);
    if (patterns.every((p) => p.test(text))) return text;
    await page.waitForTimeout(500);
  }
  return text;
}

/** Text of the "money" section: from a heading matching /your money|you can get|stacked/ up to the traps heading. Falls back to the whole page. */
function moneySection(text: string): { text: string; scoped: boolean } {
  const start = text.search(/your money|you can get|stacked/i);
  if (start < 0) return { text, scoped: false };
  const rest = text.slice(start);
  const stop = rest.search(/traps|not eligible|excluded|closed|ended/i);
  return { text: stop > 0 ? rest.slice(0, stop) : rest, scoped: true };
}

async function startRun(page: Page, zip: string): Promise<boolean> {
  await page.goto(`${BASE}${PATH}`, { waitUntil: "load", timeout: 30_000 });
  // Wait for hydration: a click before React attaches its handlers is silently dropped (seen on "/" 92805, first run).
  await page.waitForLoadState("networkidle", { timeout: 15_000 }).catch(() => undefined);
  const input = await findZipInput(page);
  if (!input) {
    add(zip, "zip input found", "FAIL", "no input matched /zip/i and no text input on the page");
    return false;
  }
  await input.loc.fill(zip);
  add(zip, "zip input found", "PASS", `via ${input.how}`);
  const btn = page.getByRole("button", { name: /run|analy[sz]e|check|search/i }).first();
  if ((await btn.count()) > 0 && (await btn.isVisible())) {
    const name = ((await btn.innerText().catch(() => "")) || "").trim();
    await btn.click();
    add(zip, "run button clicked", "PASS", `"${name.slice(0, 30)}"`);
  } else if ((await page.locator("form button[type='submit']:visible").count()) > 0) {
    const sub = page.locator("form button[type='submit']:visible").first();
    const name = ((await sub.innerText().catch(() => "")) || "").trim();
    await sub.click();
    add(zip, "run button clicked", "PASS", `submit button "${name.slice(0, 30)}" (no /run|analyze|check|search/ label)`);
  } else {
    await input.loc.press("Enter");
    add(zip, "run button clicked", "WARN", "no button matched /run|analyze|check|search/i; pressed Enter instead");
  }
  return true;
}

async function shot(page: Page, zip: string) {
  mkdirSync(path.join(OUT_DIR, slug(PATH)), { recursive: true });
  const file = path.join(OUT_DIR, slug(PATH), `${zip}.png`);
  await page.screenshot({ path: file, fullPage: false }).catch(() => undefined);
  return file;
}

async function checkBadText(page: Page, zip: string) {
  const text = await bodyText(page);
  const m = text.match(BAD_TEXT);
  add(zip, "no error/undefined/NaN text", m ? "WARN" : "PASS", m ? `saw "${context(text, m.index ?? 0)}"` : "clean");
}

function context(text: string, i: number): string {
  return text.slice(Math.max(0, i - 25), i + 35).replace(/\s+/g, " ").trim();
}

async function officialLinks(page: Page): Promise<string[]> {
  const links = await page
    .locator("a[href]")
    .evaluateAll((as) => as.map((a) => ({ href: (a as HTMLAnchorElement).href, target: a.getAttribute("target") ?? "" })));
  return links.filter((l) => OFFICIAL.test(l.href) && l.target === "_blank").map((l) => l.href);
}

async function happyPath(page: Page, zip: string, expectAmount: RegExp, opts: { anaheim: boolean }) {
  if (!(await startRun(page, zip))) return;
  const want = [/\$\d/, /GO ZERO/i, /HEEHRA|25C/i, ...(opts.anaheim ? [/Anaheim/i, expectAmount] : [expectAmount])];
  const t0 = Date.now();
  const text = await waitForText(page, want, TIMEOUT_MS);
  const secs = ((Date.now() - t0) / 1000).toFixed(1);

  if (expectAmount.test(text)) add(zip, `amount ${expectAmount.source}`, "PASS", `within ${secs}s`);
  else if (/\$\d/.test(text)) {
    const m = text.match(/\$[\d,]+(\.\d+)?/);
    add(zip, `amount ${expectAmount.source}`, "WARN", `a $ amount shows (${m?.[0]}) but not the expected one`);
  } else add(zip, `amount ${expectAmount.source}`, "FAIL", `no $ amount within ${TIMEOUT_MS / 1000}s`);

  add(zip, "GO ZERO", /GO ZERO/i.test(text) ? "PASS" : "FAIL", /GO ZERO/i.test(text) ? "shown" : "not shown");
  if (opts.anaheim) add(zip, "Anaheim", /Anaheim/i.test(text) ? "PASS" : "FAIL", /Anaheim/i.test(text) ? "shown" : "not shown");
  const trap = text.match(/HEEHRA|25C/i);
  add(zip, "traps HEEHRA|25C", trap ? "PASS" : "FAIL", trap ? `"${trap[0]}" shown` : "neither shown");

  const links = await officialLinks(page);
  add(
    zip,
    "official link target=_blank",
    links.length ? "PASS" : "FAIL",
    links.length ? `${links.length} (e.g. ${new URL(links[0]).hostname})` : "no aqmd.gov|anaheim.net|techcleanca.com|irs.gov link with target=_blank",
  );

  if (!opts.anaheim) {
    const sec = moneySection(text);
    const apu = /Anaheim Public Utilities/i.test(sec.text);
    add(
      zip,
      "no APU in money section",
      apu ? "WARN" : "PASS",
      `${apu ? "Anaheim Public Utilities appears" : "absent"} (${sec.scoped ? "scoped to money section" : "heuristic: whole page, no money heading found"})`,
    );
  }
  await checkBadText(page, zip);
  add(zip, "screenshot", "PASS", await shot(page, zip));
}

async function badInput(page: Page, zip: string) {
  if (!(await startRun(page, zip))) return;
  const t0 = Date.now();
  const text = await waitForText(page, [/California only|5-digit/i], 10_000);
  const ok = /California only|5-digit/i.test(text);
  add(zip, "rejects non-CA ZIP", ok ? "PASS" : "FAIL", ok ? `message within ${((Date.now() - t0) / 1000).toFixed(1)}s` : "no 'California only' / '5-digit' text within 10s");
  add(zip, "screenshot", "PASS", await shot(page, zip));
}

/** API-level check (no browser): a business applicant is refused with the residential-only message. */
async function residentialOnlyApi() {
  const zip = "92805";
  const url = `${BASE}/api/analyze?zip=${zip}&goal=heat_pump&applicant=business_owner&property_type=single_family&tier=standard`;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 10_000);
  try {
    const res = await fetch(url, { signal: ac.signal });
    const reader = res.body?.getReader();
    let text = "";
    const dec = new TextDecoder();
    while (reader && !/\n\n/.test(text)) {
      const { value, done } = await reader.read();
      if (done) break;
      text += dec.decode(value, { stream: true });
    }
    await reader?.cancel().catch(() => undefined);
    const ok = /Residential only/i.test(text);
    add(zip, "API applicant=business_owner", ok ? "PASS" : "FAIL", ok ? "refused: Residential only" : `first event: ${text.slice(0, 120).replace(/\s+/g, " ")}`);
  } catch (e) {
    add(zip, "API applicant=business_owner", "FAIL", `request failed: ${(e as Error).message}`);
  } finally {
    clearTimeout(timer);
  }
}

async function main() {
  mkdirSync(OUT_DIR, { recursive: true });
  console.log(`ui-smoke: ${BASE} paths ${PATHS.join(", ")}  (timeout ${TIMEOUT_MS / 1000}s per run)\n`);
  const browser = await chromium.launch();
  const ran: string[] = [];
  const skipped: string[] = [];
  try {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const runs: [string, () => Promise<void>][] = [
      ["92805", () => happyPath(page, "92805", /\$1,600/, { anaheim: true })],
      ["92618", () => happyPath(page, "92618", /\$1,000/, { anaheim: false })],
      ["10001", () => badInput(page, "10001")],
    ];
    for (const p of PATHS) {
      PATH = p;
      for (const [zip, fn] of runs) {
        try {
          await fn();
          ran.push(`${p} ${zip}`);
        } catch (e) {
          add(zip, "run", "FAIL", `threw: ${(e as Error).message.split("\n")[0]}`);
          skipped.push(`${p} ${zip}`);
        }
      }
    }
    PATH = "(api)";
    await residentialOnlyApi();
  } finally {
    await browser.close();
  }

  const w = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + "…" : s.padEnd(n));
  console.log(`${w("PATH", 7)} ${w("ZIP", 6)} ${w("CHECK", 32)} ${w("RESULT", 6)} DETAIL`);
  for (const r of rows) console.log(`${w(r.where, 7)} ${w(r.zip, 6)} ${w(r.check, 32)} ${w(r.status, 6)} ${r.detail}`);
  const count = (s: Status) => rows.filter((r) => r.status === s).length;
  console.log(
    `\nCovered: ${rows.length} checks; UI runs ${ran.join(", ") || "none"} on ${BASE}; plus 1 API check (business_owner refused)` +
      (skipped.length ? `; runs that threw: ${skipped.join(", ")}` : "") +
      `. PASS ${count("PASS")} · WARN ${count("WARN")} · FAIL ${count("FAIL")}.`,
  );
  console.log(`Screenshots: ${OUT_DIR}${path.sep}<root|demo>${path.sep}<zip>.png`);
  if (count("FAIL") > 0) process.exit(1);
}

main().catch((e) => {
  console.error("ui-smoke crashed:", e);
  process.exit(1);
});
