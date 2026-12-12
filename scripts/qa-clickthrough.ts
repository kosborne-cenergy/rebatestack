// QA lane: manual-style click-through of /demo against a running server (does NOT start one).
// Usage: npx tsx scripts/qa-clickthrough.ts --base http://localhost:3000 [--out test-results/qa/clickthrough.json]
// Records, per ZIP: total, stacked programs, traps, hero sub-line, level strip, time-to-final-report;
// then "Try the neighbor", Cached rerun of 92805, link status for citations + contractor finders,
// bad inputs, a light a11y smoke, and every console error/warning + failed request seen in the session.
// Prints a JSON summary and exits 0 (it records; docs/QA_REPORT.md grades).
import { chromium, type Page } from "@playwright/test";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";

function arg(name: string, def: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : def;
}
const BASE = arg("base", "http://localhost:3000").replace(/\/$/, "");
const OUT = arg("out", path.join("test-results", "qa", "clickthrough.json"));

interface RunRec {
  label: string;
  zip: string;
  mode: string;
  ms_to_final: number | null;
  total: string;
  hero_sub: string;
  level_strip: string;
  stacked: string[];
  traps: string[];
  citations: string[];
  contractor_links: string[];
  error?: string;
}

const consoleMsgs: string[] = [];
const failedReqs: string[] = [];
const pageErrors: string[] = [];

async function setMode(page: Page, mode: "Live" | "Cached") {
  const b = page.getByRole("button", { name: mode, exact: true });
  if ((await b.getAttribute("aria-pressed")) !== "true") await b.click();
}

async function readRun(page: Page, label: string, zip: string, mode: string, t0: number): Promise<RunRec> {
  const rec: RunRec = { label, zip, mode, ms_to_final: null, total: "", hero_sub: "", level_strip: "", stacked: [], traps: [], citations: [], contractor_links: [] };
  try {
    await page.waitForFunction(
      (z) => {
        const sub = document.querySelector(".hero .sub")?.textContent ?? "";
        const ready = document.body.innerText.includes(z);
        return sub.trim().startsWith("✓") && ready;
      },
      zip,
      { timeout: 90_000, polling: 100 },
    );
    rec.ms_to_final = Date.now() - t0;
  } catch (e) {
    rec.error = `no final report within 90 s: ${(e as Error).message.split("\n")[0]}`;
  }
  rec.total = ((await page.locator(".hero .big").first().textContent().catch(() => "")) ?? "").trim();
  rec.hero_sub = ((await page.locator(".hero .sub").first().textContent().catch(() => "")) ?? "").trim();
  rec.level_strip = ((await page.locator("section[aria-label='By government level']").first().innerText().catch(() => "")) ?? "").replace(/\s+/g, " ").trim();
  const money = page.locator("section", { has: page.locator("h2", { hasText: /you can apply for/ }) }).first();
  rec.stacked = (await money.locator("article.card h3").allTextContents().catch(() => [])).map((s) => s.trim());
  rec.citations = await money.locator("a.cite").evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href)).catch(() => []);
  rec.contractor_links = await money
    .locator("a", { hasText: "Find an approved contractor" })
    .evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href))
    .catch(() => []);
  rec.traps = (await page.locator("section.dim article.card h3").allTextContents().catch(() => [])).map((s) => s.trim());
  return rec;
}

async function runZip(page: Page, zip: string, mode: "Live" | "Cached", label = zip): Promise<RunRec> {
  await setMode(page, mode);
  await page.locator("#rs-zip").fill(zip);
  const t0 = Date.now();
  await page.getByRole("button", { name: /Show my rebates/ }).click();
  return readRun(page, label, zip, mode, t0);
}

async function linkStatus(url: string, ctxPage: Page): Promise<{ url: string; head: string; get: string; browser?: string; verdict: string }> {
  const r: { url: string; head: string; get: string; browser?: string; verdict: string } = { url, head: "", get: "", verdict: "" };
  const ua = { "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36" };
  for (const method of ["HEAD", "GET"] as const) {
    try {
      const res = await fetch(url, { method, redirect: "follow", headers: ua, signal: AbortSignal.timeout(20_000) });
      r[method === "HEAD" ? "head" : "get"] = String(res.status);
    } catch (e) {
      r[method === "HEAD" ? "head" : "get"] = `ERR ${(e as Error).message}`;
    }
  }
  const ok = (s: string) => /^[23]\d\d$/.test(s);
  if (ok(r.get)) r.verdict = "PASS";
  else {
    try {
      const resp = await ctxPage.goto(url, { waitUntil: "domcontentloaded", timeout: 30_000 });
      r.browser = String(resp?.status() ?? "no response");
    } catch (e) {
      r.browser = `ERR ${(e as Error).message.split("\n")[0]}`;
    }
    r.verdict = r.browser && ok(r.browser) ? "WARN" : "FAIL";
  }
  return r;
}

// Passed as a string: tsx/esbuild wraps named inner functions in __name(), which does not exist in the page.
const A11Y_JS = `(() => {
  const nm = (el) => {
    const lab = (el.getAttribute("aria-label") || "").trim();
    if (lab) return lab;
    const by = el.getAttribute("aria-labelledby");
    if (by) return by.split(/\\s+/).map((id) => (document.getElementById(id) || {}).textContent || "").join(" ").trim();
    return (el.innerText || el.getAttribute("title") || "").trim();
  };
  const buttons = [...document.querySelectorAll("button, [role=button]")];
  const unnamed = buttons.filter((b) => !nm(b)).map((b) => b.outerHTML.slice(0, 120));
  const imgs = [...document.querySelectorAll("img")];
  const noAlt = imgs.filter((i) => !i.hasAttribute("alt")).map((i) => i.outerHTML.slice(0, 120));
  const text = document.body.innerText;
  const bad = [...text.matchAll(/\\b(undefined|NaN)\\b|\\[object Object\\]/g)].map((m) => text.slice(Math.max(0, m.index - 40), m.index + 40));
  return { buttons: buttons.length, unnamed, imgs: imgs.length, noAlt, badText: bad };
})()`;

async function a11y(page: Page, where: string) {
  const r = (await page.evaluate(A11Y_JS)) as Record<string, unknown>;
  return { where, ...r };
}

async function main() {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") consoleMsgs.push(`[${m.type()}] ${m.text().slice(0, 300)}`);
  });
  page.on("pageerror", (e) => pageErrors.push(e.message.slice(0, 300)));
  page.on("requestfailed", (r) => {
    const f = r.failure()?.errorText ?? "";
    // An EventSource closed by the app after its final event shows as net::ERR_ABORTED; record it but tag it.
    failedReqs.push(`${r.method()} ${r.url().slice(0, 160)} — ${f}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) failedReqs.push(`HTTP ${r.status()} ${r.request().method()} ${r.url().slice(0, 160)}`);
  });

  await page.goto(`${BASE}/demo`, { waitUntil: "networkidle" });
  const title = await page.title();
  const runs: RunRec[] = [];
  for (const z of ["92805", "92618", "95814"]) runs.push(await runZip(page, z, "Live"));
  mkdirSync(path.join("test-results", "qa"), { recursive: true });
  await page.screenshot({ path: path.join("test-results", "qa", "95814-live.png") });
  const a11yAfterRun = await a11y(page, "/demo after 95814 live");

  // Neighbor: from 92805, the button should offer Irvine 92618.
  await runZip(page, "92805", "Live", "92805 (before neighbor)");
  const nb = page.getByRole("button", { name: /Try the neighbor/ });
  let neighbor: RunRec | { error: string };
  if (await nb.count()) {
    const nbText = ((await nb.first().textContent()) ?? "").trim();
    const t0 = Date.now();
    await nb.first().click();
    neighbor = await readRun(page, `neighbor click "${nbText}"`, "92618", "Live", t0);
    const zipVal = await page.locator("#rs-zip").inputValue();
    (neighbor as RunRec).label += ` · zip field now ${zipVal}`;
  } else neighbor = { error: "no 'Try the neighbor' button after 92805" };
  const a11yNeighbor = await a11y(page, "/demo after neighbor");

  // Cached rerun of 92805.
  const cached = await runZip(page, "92805", "Cached", "92805 cached");
  await page.screenshot({ path: path.join("test-results", "qa", "92805-cached.png") });
  await setMode(page, "Live");

  // Links: first 3 citations seen + every contractor finder link (unique).
  const cites = [...new Set(runs.flatMap((r) => r.citations))].slice(0, 3);
  const finders = [...new Set([...runs, cached].flatMap((r) => r.contractor_links))];
  const linkPage = await ctx.newPage();
  const links = [];
  for (const u of [...cites, ...finders]) links.push({ kind: cites.includes(u) ? "citation" : "contractor", ...(await linkStatus(u, linkPage)) });
  await linkPage.close();

  // Bad inputs.
  const bad: Record<string, string> = {};
  await page.locator("#rs-zip").fill("10001");
  await page.getByRole("button", { name: /Show my rebates/ }).click();
  await page.waitForTimeout(3000);
  bad["demo 10001"] = ((await page.locator("[role=alert], .errcard").first().innerText().catch(() => "(no alert element)")) ?? "").replace(/\s+/g, " ").trim();
  await page.locator("#rs-zip").fill("");
  await page.locator("#rs-zip").pressSequentially("abcde");
  bad["demo abcde"] = `field value "${await page.locator("#rs-zip").inputValue()}", submit disabled=${await page.getByRole("button", { name: /Show my rebates/ }).isDisabled()}`;
  bad["demo business_owner"] = `UI offers no applicant choice: "${((await page.locator(".fixed").first().textContent().catch(() => "")) ?? "").trim()}"`;
  for (const q of ["zip=abcde&applicant=property_owner&building=single_family&goal=heat_pump", "zip=10001&applicant=property_owner&building=single_family&goal=heat_pump", "zip=92805&applicant=business_owner&building=single_family&goal=heat_pump"]) {
    const res = await fetch(`${BASE}/api/analyze?${q}`, { signal: AbortSignal.timeout(15_000) });
    const body = await res.text();
    bad[`api ${q.split("&").slice(0, 2).join("&")}`] = `HTTP ${res.status} · ${body.replace(/\s+/g, " ").slice(0, 200)}`;
  }
  const rootPage = await ctx.newPage();
  rootPage.on("pageerror", (e) => pageErrors.push(`[/] ${e.message.slice(0, 300)}`));
  await rootPage.goto(`${BASE}/`, { waitUntil: "networkidle" });
  const rootTitle = await rootPage.title();
  for (const z of ["abcde", "10001"]) {
    await rootPage.getByLabel("ZIP code").fill(z);
    await rootPage.getByRole("button", { name: /run/i }).first().click();
    await rootPage.waitForTimeout(3000);
    bad[`root / ${z}`] = (await rootPage.evaluate(() => document.body.innerText)).replace(/\s+/g, " ").slice(0, 300);
  }
  const a11yRoot = await a11y(rootPage, "/ after bad inputs");
  const a11yDemo = await a11y(page, "/demo after bad inputs");

  const out = { base: BASE, at: new Date().toISOString(), title, rootTitle, runs, neighbor, cached, links, bad, a11y: [a11yAfterRun, a11yNeighbor, a11yDemo, a11yRoot], consoleMsgs, pageErrors, failedReqs };
  mkdirSync(path.dirname(OUT), { recursive: true });
  writeFileSync(OUT, JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
}
void main();
