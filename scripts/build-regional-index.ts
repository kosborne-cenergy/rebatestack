// Lane C. Regional program index for the five big-city ZIPs routed in PR #43 (LA, SF, San Diego, Fresno, Riverside).
// Reads the registry seed_urls of the regional sources with Tavily /extract (basic, markdown), plus a few pages found
// with one domain-restricted /map or /search per thin source, then runs the facts pipeline (lib/facts.ts) and quoteCheck.
//
//   npx tsx --env-file=<.env.local> scripts/build-regional-index.ts read      # /extract seed URLs -> .scratch/regional/pages.json
//   npx tsx --env-file=<.env.local> scripts/build-regional-index.ts find      # one /map or /search per thin source (see THIN)
//   npx tsx --env-file=<.env.local> scripts/build-regional-index.ts extra     # /extract the pages `find` picked (see EXTRA)
//   npx tsx --env-file=<.env.local> scripts/build-regional-index.ts facts     # facts + quoteCheck -> data/program-index.regional.json + report
//   npx tsx scripts/build-regional-index.ts finish                             # re-apply REVIEW + keep rules to the saved model output (0 calls)
//
// Every Tavily call goes through withBudget (lib/budget.ts) so credits land in the ledger; the per-step credits are
// also kept in .scratch/regional/credits.json for the report.
import fs from "node:fs";
import path from "node:path";
import { extract, map, search } from "../lib/tavily";
import { Budget, withBudget } from "../lib/budget";
import { extractFacts } from "../lib/facts";
import { quoteCheck, canonUrl, normalize, quoteOnPage } from "../lib/quoteCheck";
import { placeFor, sourceById, sourcesFor, SOURCES } from "../lib/registry";
import { buildReport } from "../lib/stack";
import type { ExtractedPage, Goal, Program, ProgramIndex, RunInput } from "../lib/types";

const ROOT = process.cwd();
const WORK = path.join(ROOT, ".scratch/regional");
const PAGES = path.join(WORK, "pages.json");
const CREDITS = path.join(WORK, "credits.json");
const FOUND = path.join(WORK, "found.json");
const OUT = path.join(ROOT, "data/program-index.regional.json");
const REPORT = path.join(ROOT, "data/program-index.regional.report.md");
const CITED = path.join(ROOT, "fixtures/regional/cited-pages.json");

export const REGIONAL_SOURCES = ["ladwp", "pge", "sdge", "bayren", "valleyair", "riverside-pu", "cleanpowersf", "sd-community-power", "sdapcd"];
export const ZIPS = ["90012", "94103", "92101", "93721", "92501"];
const GOALS: Goal[] = ["heat_pump", "ev", "solar_battery"];

// Seed URLs left out of the read to stay inside 25 pages: hub pages whose links duplicate the other seeds.
const SKIP_SEEDS = new Set(["https://www.ladwp.com/who-we-are/all-programs-and-rebates", "https://www.bayren.org/programs-rebates"]);

type Credits = { step: string; endpoint: string; credits: number; detail: string }[];
const readJson = <T>(f: string, d: T): T => (fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf8")) as T) : d);
const writeJson = (f: string, v: unknown) => {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  fs.writeFileSync(f, JSON.stringify(v, null, 2) + "\n", "utf8");
};
const budget = new Budget({ runId: `regional-${Date.now()}`, kind: "build" });

function logCredits(step: string, endpoint: string, credits: number, detail: string) {
  const c = readJson<Credits>(CREDITS, []);
  c.push({ step, endpoint, credits, detail });
  writeJson(CREDITS, c);
  console.log(`  ${endpoint} ${detail}: ${credits} credit(s)`);
}

async function extractInto(step: string, urls: string[]) {
  const pages = readJson<{ pages: ExtractedPage[]; failed: { url: string; error: string }[] }>(PAGES, { pages: [], failed: [] });
  for (let i = 0; i < urls.length; i += 20) {
    const batch = urls.slice(i, i + 20);
    const r = await withBudget(budget, "extract", Math.ceil(batch.length / 5), () =>
      extract({ urls: batch, extract_depth: "basic", format: "markdown" }, 60_000),
    );
    if (!r.ok) {
      console.error(`  refused by budget: ${r.reason}`);
      return;
    }
    const v = r.value;
    if (!v.ok) {
      console.error(`  extract failed: ${v.error}`);
      for (const u of batch) pages.failed.push({ url: u, error: v.error });
      continue;
    }
    logCredits(step, "extract", v.usage?.credits ?? Math.ceil(batch.length / 5), `${batch.length} URLs`);
    for (const res of v.results) {
      if ((res.raw_content ?? "").trim().length < 50) pages.failed.push({ url: res.url, error: "empty page" });
      else pages.pages.push({ url: res.url, markdown: res.raw_content });
    }
    for (const f of v.failed_results) pages.failed.push(f);
  }
  writeJson(PAGES, pages);
  for (const p of pages.pages) console.log(`  ok   ${p.markdown.length.toString().padStart(6)}  ${p.url}`);
  for (const f of pages.failed) console.log(`  FAIL ${f.url}: ${f.error}`);
}

async function stepRead() {
  const urls = REGIONAL_SOURCES.flatMap((id) => sourceById(id)!.seed_urls).filter((u) => !SKIP_SEEDS.has(u));
  console.log(`Reading ${urls.length} seed URLs`);
  await extractInto("seed", urls);
}

// One domain-restricted /map or /search per thin source. Filled in after reading the seed pages.
const THIN: { id: string; kind: "map" | "search"; arg: string; instructions?: string }[] = JSON.parse(process.env.REGIONAL_THIN ?? "[]");

async function stepFind() {
  const found = readJson<Record<string, string[]>>(FOUND, {});
  for (const t of THIN) {
    const s = sourceById(t.id)!;
    if (t.kind === "map") {
      const r = await withBudget(budget, "map", 1, () => map({ url: t.arg, instructions: t.instructions, limit: 30, max_depth: 2 }));
      if (!r.ok || !r.value.ok) {
        console.error(`  map ${t.id} failed: ${r.ok ? (r.value as { error: string }).error : r.reason}`);
        continue;
      }
      logCredits("find", "map", r.value.usage?.credits ?? 1, `${t.id} ${t.arg}`);
      found[t.id] = r.value.results;
    } else {
      const r = await withBudget(budget, "search", 1, () => search({ query: t.arg, include_domains: [s.domain], max_results: 8, search_depth: "basic" }));
      if (!r.ok || !r.value.ok) {
        console.error(`  search ${t.id} failed: ${r.ok ? (r.value as { error: string }).error : r.reason}`);
        continue;
      }
      logCredits("find", "search", r.value.usage?.credits ?? 1, `${t.id} "${t.arg}"`);
      found[t.id] = r.value.results.map((h) => `${h.url} | ${h.title}`);
    }
    console.log(`${t.id}:\n  ` + found[t.id].join("\n  "));
  }
  writeJson(FOUND, found);
}

async function stepExtra() {
  const urls: string[] = JSON.parse(process.env.REGIONAL_EXTRA ?? "[]");
  console.log(`Reading ${urls.length} extra URLs`);
  await extractInto("extra", urls);
}

// ---- facts ----

/** Registry id of the page a program's amount quote came from (else its first evidence URL). */
export function sourceIdFor(p: Program): string | undefined {
  const url = (p.evidence.find((e) => e.field === "amount" && e.verified) ?? p.evidence[0])?.url ?? "";
  let host = "";
  try {
    host = new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {}
  const hits = SOURCES.filter((s) => host === s.domain || host.endsWith("." + s.domain));
  return hits[0]?.id;
}

type Kept = Program & { source_id: string; area?: string; notes?: string };
type Dropped = { program_id: string; name: string; source?: string; goal: string; why: string };

function amountText(p: Program): string {
  const a = p.amount;
  if (!a) return "none";
  const unit = a.unit ? `/${a.unit}` : "";
  const cap = a.cap ? ` (cap $${a.cap.toLocaleString("en-US")})` : "";
  return a.type === "percent_cost" ? `${a.value}% of cost${cap}` : `${a.type} $${a.value.toLocaleString("en-US")}${unit}${cap}`;
}

async function stepFacts() {
  const { pages, failed } = readJson<{ pages: ExtractedPage[]; failed: { url: string; error: string }[] }>(PAGES, { pages: [], failed: [] });
  if (!pages.length) throw new Error("no pages: run `read` first");
  console.log(`Facts over ${pages.length} pages (${new Set(pages.map((p) => new URL(p.url).hostname)).size} hosts)`);
  const indexedAt = new Date().toISOString();
  const errors: string[] = [];
  const raw = await extractFacts(pages, GOALS, { indexedAt, onError: (m) => (errors.push(m), console.error("  " + m)) });
  writeJson(path.join(WORK, "raw-programs.json"), { errors, programs: raw });
  finish(raw, pages, failed, errors, indexedAt);
}

/** Re-applies the review and keep rules to the saved model output (no Claude call, no Tavily call). */
async function stepFinish() {
  const { pages, failed } = readJson<{ pages: ExtractedPage[]; failed: { url: string; error: string }[] }>(PAGES, { pages: [], failed: [] });
  const saved = readJson<{ errors: string[]; programs: Program[] }>(path.join(WORK, "raw-programs.json"), { errors: [], programs: [] });
  finish(saved.programs, pages, failed, saved.errors, saved.programs[0]?.indexed_at ?? new Date().toISOString());
}

function finish(raw: Program[], pages: ExtractedPage[], failed: { url: string; error: string }[], errors: string[], indexedAt: string) {
  const reviewed = applyReview(raw);
  const { programs: checked, stats } = quoteCheck(reviewed, pages);

  const prior = new Map<string, string>();
  for (const f of ["fixtures/program-index.seed.json", "data/program-index.wide.json", "data/program-index.json"]) {
    const j = readJson<ProgramIndex>(path.join(ROOT, f), { built_at: "", sources: 0, programs: [] });
    for (const p of j.programs) prior.set(p.program_id, f);
  }
  const priorAmounts = new Map<string, string>();
  for (const f of ["fixtures/program-index.seed.json", "data/program-index.wide.json", "data/program-index.json"]) {
    const j = readJson<ProgramIndex>(path.join(ROOT, f), { built_at: "", sources: 0, programs: [] });
    for (const p of j.programs as (Program & { source_id?: string })[])
      if (p.amount) priorAmounts.set(`${p.source_id}|${p.goal}|${p.amount.value}|${p.eligibility.property_type.join(",")}`, `${f}:${p.program_id}`);
  }

  const kept: Kept[] = [];
  const dropped: Dropped[] = [];
  for (const p of checked as (Program & { area?: string; notes?: string })[]) {
    const source_id = sourceIdFor(p);
    const d = (why: string) => dropped.push({ program_id: p.program_id, name: p.name, source: source_id, goal: p.goal, why });
    const amountEv = p.evidence.filter((e) => e.field === "amount");
    const review = REVIEW[p.program_id];
    if (review && "drop" in review) d(`review: ${review.drop}`);
    else if (review && "residential" in review && !p.evidence.some((e) => e.field === "eligibility" && e.verified && e.quote === review.residential.quote))
      d(`review: residential eligibility quote did not verify on ${review.residential.url}`);
    else if (!GOALS.includes(p.goal)) d(`goal ${p.goal} not in scope (heat_pump, ev, solar_battery)`);
    else if (!source_id || !sourceById(source_id)) d(`amount page is not on a registry domain`);
    else if (!REGIONAL_SOURCES.includes(source_id)) d(`page belongs to ${source_id}, not one of the regional sources`);
    else if (!p.amount) d(amountEv.length ? `amount quote did not verify on its page (or its number is not in the quote)` : `page states no dollar amount`);
    else if (!p.eligibility.applicant.includes("property_owner")) d(`not for property owners (${p.eligibility.applicant.join(", ")})`);
    else if (!p.eligibility.property_type.length || p.eligibility.property_type.some((t) => t === "commercial"))
      d(`not residential (property types: ${p.eligibility.property_type.join(", ") || "none stated"})`);
    else if (p.area) d(`area-limited: ${p.area}`);
    else if (prior.has(p.program_id)) d(`duplicate of ${prior.get(p.program_id)}`);
    else if (priorAmounts.has(`${source_id}|${p.goal}|${p.amount.value}|${p.eligibility.property_type.join(",")}`))
      d(`duplicate of ${priorAmounts.get(`${source_id}|${p.goal}|${p.amount.value}|${p.eligibility.property_type.join(",")}`)}`);
    else kept.push({ ...p, source_id });
  }

  const index: ProgramIndex & { note: string } = {
    built_at: indexedAt,
    sources: REGIONAL_SOURCES.length,
    note: "Regional index (LA 90012, SF 94103, San Diego 92101, Fresno 93721, Riverside 92501). Built by scripts/build-regional-index.ts; every amount quote verified verbatim on its page. See data/program-index.regional.report.md.",
    programs: kept,
  };
  writeJson(OUT, index);

  // Offline proof for the test: the text of every page a kept program cites.
  const cited = new Set(kept.flatMap((p) => p.evidence.map((e) => canonUrl(e.url))));
  writeJson(CITED, { recorded_at: indexedAt, pages: pages.filter((p) => cited.has(canonUrl(p.url))).map((p) => ({ url: p.url, markdown: p.markdown })) });

  writeReport({ kept, dropped, pages, failed, stats, errors, indexedAt });
  console.log(`kept ${kept.length}, dropped ${dropped.length}; quotes ${stats.verified}/${stats.quotes}`);
}

// ---- Human review of the model's records (2026-12-12), applied before quoteCheck ----
// The facts model leaves property_types empty when a page does not restrict housing type. Per the build brief, such a
// program is kept as single_family + multifamily only with a verbatim eligibility quote showing it is for residential
// customers; the quote is added as evidence and quoteCheck must verify it. Other entries drop records whose page is
// another agency's program, or fix a fact the model missed, each with the quote that shows it.
type Review =
  | { drop: string }
  | { residential: { quote: string; url: string; property_type?: ("single_family" | "multifamily")[] }; income_qualified?: { quote: string; url: string }; note: string };

const U = {
  ladwpUsedEv: "https://www.ladwp.com/residential-services/programs-and-rebates-residential/electric-vehicles/used-electric-vehicle-rebate-program",
  ladwpCharger: "https://www.ladwp.com/residential-services/programs-and-rebates-residential/electric-vehicles/residential-ev-charger-rebate-program",
  ladwpCrp: "https://www.ladwp.com/residential-services/assistance-programs/consumer-rebate-program",
  pgeCharging: "https://www.pge.com/en/clean-energy/electric-vehicles/getting-started-with-electric-vehicles/residential-electric-vehicle-charging-rebate.html",
  pgeUsedEv: "https://evrebates.pge.com/program-requirements",
  cpsfBattery: "https://www.cleanpowersf.org/news/residential-battery-storage-program",
  cpsfWater: "https://www.cleanpowersf.org/waterheater",
  rpuEv: "https://riversideca.gov/utilities/residents/rebates/ev-rebates",
  rpuHvac: "https://riversideca.gov/utilities/residents/rebates/energy-rebates/heat-pump-and-air-conditioning-rebates",
  rpuStorage: "https://riversideca.gov/utilities/residents/rebates/energy-rebates/energy-storage-rebate-program",
};
const UNRESTRICTED = "Page limits it to residential customers but states no housing type, so it is listed for single-family and multifamily.";

export const REVIEW: Record<string, Review> = {
  "ladwp-used-ev-rebate": { residential: { quote: "Anyone whose primary residence gets electricity from LADWP can qualify for rebates up to $1,500.", url: U.ladwpUsedEv }, note: UNRESTRICTED },
  "ladwp-residential-ev-charger-rebate": {
    residential: { quote: "with an active LADWP electric meter on a residential rate plan can apply for LADWP’s rebates on home EV chargers", url: U.ladwpCharger },
    note: UNRESTRICTED,
  },
  "ladwp-crp-heat-pump-hvac": {
    residential: { quote: "Homes or multi-residential dwellings may be eligible for a rebate on more than one unit if applied for at one time.", url: U.ladwpCrp },
    note: "Page names homes and multi-residential dwellings; the model's 'up to $2,500 per ton' is the mini-split top rate, counted once (not per ton).",
  },
  "ladwp-crp-heat-pump-water-heater": {
    residential: { quote: "Homes or multi-residential dwellings may be eligible for a rebate on more than one unit if applied for at one time.", url: U.ladwpCrp },
    note: "Page names homes and multi-residential dwellings.",
  },
  "ladwp-go-zero-heat-pump": { drop: "LADWP page only points to South Coast AQMD's GO ZERO, already in data/program-index.wide.json (aqmd-go-zero-*)" },
  "pge-residential-ev-charging-standard": {
    drop: "amount is 50% of the charger's purchase price with no dollar cap on the page; the stack engine would apply it to the $15,000 assumed project cost",
  },
  "pge-residential-ev-charging-rebate-plus": { residential: { quote: "Must be active PG&E residential electric customers.", url: U.pgeCharging }, note: UNRESTRICTED },
  "pge-pre-owned-ev-rebate": {
    residential: { quote: "Applicant must be an active PG&E residential electric customer.", url: U.pgeUsedEv },
    income_qualified: { quote: "Applicant must meet income requirements found in the Income Eligibility section.", url: U.pgeUsedEv },
    note: "Income-qualified only: the program requirements page lists income limits for every applicant. " + UNRESTRICTED,
  },
  "pge-generator-battery-rebate": { drop: "portable backup batteries/generators (not home solar or storage), limited to high fire-threat areas" },
  "bayren-cleanpowersf-water-heater": { drop: "BayREN page restating CleanPowerSF's offer; kept from CleanPowerSF's own page instead" },
  "bayren-svce-home-rebates": { drop: "BayREN page restating Silicon Valley Clean Energy's offer; SVCE serves none of the five ZIPs" },
  "rpu-myfirstev": { drop: "CARB's statewide program (administered by CARB) described on an RPU page, not an RPU rebate" },
  "cleanpowersf-ev-charge-sf": { drop: "EV charging-infrastructure financing for projects (up to $120,000), not a household rebate; no residential eligibility line" },
  "cleanpowersf-clean-cars-4-all": { drop: "Bay Area AQMD program restated on a CleanPowerSF page, limited to certain SF ZIP codes and low-income households" },
  "cleanpowersf-electrify-my-ride-evs": { drop: "page states no residential or income eligibility line for the EV discount, so it cannot be scoped to a property owner" },
  "cleanpowersf-residential-battery-storage": { residential: { quote: "Be a CleanPowerSF residential customer.", url: U.cpsfBattery }, note: UNRESTRICTED },
  "cleanpowersf-electrify-your-home-heat-pump-water-heater": {
    residential: { quote: "Be a residential customer of CleanPowerSF.", url: U.cpsfWater },
    note: "Paid as $50/month bill credits for 24 months. " + UNRESTRICTED,
  },
  "cleanpowersf-electrify-your-home-heat-pump-heating": {
    residential: { quote: "Be a residential customer of CleanPowerSF.", url: U.cpsfWater },
    note: "Paid as $50/month bill credits for 24 months. " + UNRESTRICTED,
  },
  "rpu-used-ev-rebate": { residential: { quote: "Must be a resident at the address on the application.", url: U.rpuEv }, note: UNRESTRICTED },
  "rpu-ev-level-2-charger": { residential: { quote: "The EV charger must be installed at applicant’s residence serviced under Riverside Public Utilities territory.", url: U.rpuEv }, note: UNRESTRICTED },
  "rpu-heat-pump-hvac": {
    residential: { quote: "This public benefit program offers rebates to residential electric customers when they purchase and install new energy-efficient heat pump or air conditioning systems in their homes.", url: U.rpuHvac },
    note: UNRESTRICTED,
  },
  "rpu-energy-storage-rebate": {
    residential: { quote: "This public benefit program offers rebates to residential electric customers who purchase and install a qualifying energy storage system for their home.", url: U.rpuStorage },
    note: UNRESTRICTED,
  },
};

function applyReview(programs: Program[]): Program[] {
  return programs.map((p) => {
    const r = REVIEW[p.program_id];
    if (!r || "drop" in r) return p;
    const evidence = [...p.evidence, { field: "eligibility", quote: r.residential.quote, url: r.residential.url, verified: false }];
    if (r.income_qualified) evidence.push({ field: "eligibility", quote: r.income_qualified.quote, url: r.income_qualified.url, verified: false });
    const prior = (p as Program & { notes?: string }).notes;
    return {
      ...p,
      eligibility: {
        ...p.eligibility,
        property_type: p.eligibility.property_type.length ? p.eligibility.property_type : (r.residential.property_type ?? ["single_family", "multifamily"]),
        income_qualified_only: p.eligibility.income_qualified_only || !!r.income_qualified,
      },
      evidence,
      notes: [prior, `Review: ${r.note}`].filter(Boolean).join(" "),
    } as Program;
  });
}

function writeReport(r: {
  kept: Kept[];
  dropped: Dropped[];
  pages: ExtractedPage[];
  failed: { url: string; error: string }[];
  stats: { quotes: number; verified: number; amounts_nulled: number; statuses_unknowned: number };
  errors: string[];
  indexedAt: string;
}) {
  const credits = readJson<Credits>(CREDITS, []);
  const total = credits.reduce((t, c) => t + c.credits, 0);
  const L: string[] = [];
  L.push("# Regional program index — build report", "");
  L.push(
    `Built ${r.indexedAt}. ${r.kept.length} programs kept from ${r.kept.length + r.dropped.length} extracted, from ${REGIONAL_SOURCES.length} regional registry sources (${REGIONAL_SOURCES.join(", ")}). Pages read: ${r.pages.length} (${r.failed.length} failed). Tavily credits: ${total}. Claude fact calls: one per site group (claude-sonnet-5-5, lib/facts.ts). Quote check: ${r.stats.verified}/${r.stats.quotes} quotes found verbatim on their pages; ${r.stats.amounts_nulled} amounts nulled, ${r.stats.statuses_unknowned} statuses set to unknown.`,
    "",
  );
  L.push(
    "Keep rule: goal heat_pump / ev / solar_battery; source_id = registry id of the page the verified amount quote came from, and one of the regional sources; amount quote verified on its page and containing the number; applicant includes property_owner; property types non-empty and residential only; not area-limited; not a duplicate (same program_id, or same source + goal + amount + property types) of a program in fixtures/program-index.seed.json, data/program-index.wide.json or data/program-index.json. Status stays only with a verified status quote, else unknown.",
    "",
  );

  L.push("## Per ZIP: what would stack (property owner, single-family, standard tier)", "");
  L.push("Only the regional index below. Statewide, federal and South Coast AQMD programs live in the seed/wide indexes and are not repeated here. A program stacks only when its status is open on a verified quote.", "");
  L.push("| ZIP | goal | stacks | total | listed, not counted |", "|---|---|---|---|---|");
  for (const zip of ZIPS) {
    const place = placeFor(zip);
    for (const goal of GOALS) {
      const input: RunInput = { zip, goal, applicant: "property_owner", property_type: "single_family", tier: "standard" };
      const src = new Set(sourcesFor(place, input));
      const mine = r.kept.filter((p) => src.has(p.source_id));
      const rep = buildReport(input, mine, { sources_checked: [...src] });
      const stack = rep.stack.map((s) => `${s.program.program_id} $${s.value.toLocaleString("en-US")}`).join("; ") || "—";
      const ex = rep.excluded.map((e) => `${e.program.program_id} (${e.reason})`).join("; ") || "—";
      L.push(`| ${zip} ${place.city} | ${goal} | ${stack} | $${rep.total.toLocaleString("en-US")} | ${ex} |`);
    }
  }
  L.push("");

  L.push(
    "How to read the totals:",
    "",
    "- Totals come from lib/stack.ts buildReport (Lane D), unchanged. `per_unit` amounts use its default of 3 units (written for tons), so the per-kWh battery rebates (CleanPowerSF $250/kWh, SD Community Power $350/kWh) are counted at 3 kWh: $750 and $1,050. A real 13.5 kWh battery earns more (CleanPowerSF caps at $3,750). Understated, never overstated.",
    "- The heat_pump goal adds every heat pump program the household could use, so LA (heat pump HVAC + heat pump water heater) and SF (heat pump heating + heat pump water heater) each sum two appliances. LADWP's HVAC figure is the top per-ton rate counted once, not per ton.",
    "- `unknown_status` = the page gave no quotable open/closed line, so the program is listed but not counted (CLAUDE.md: a dollar enters the total only on verified facts).",
    "- Fresno 93721: Valley Air's Drive Clean and wood-stove pages state no dollar amount on the pages read, and PG&E's two EV programs here are income-qualified with no quotable status, so the standard-tier total is $0. San Diego 92101: SDG&E's pages read hold only the income-qualified ESA program and a no-amount electrification guide; SDAPCD's residential page is a CARB Clean Cars 4 All pointer.",
    "",
  );
  L.push("## Per region: programs in the index", "");
  for (const zip of ZIPS) {
    const place = placeFor(zip);
    const src = new Set(GOALS.flatMap((g) => sourcesFor(place, { goal: g, applicant: "property_owner" })));
    const mine = r.kept.filter((p) => src.has(p.source_id));
    const regional = REGIONAL_SOURCES.filter((id) => src.has(id));
    L.push(`- **${zip} ${place.city}** (regional sources: ${regional.join(", ")}): ${mine.length} program(s)${mine.length ? "" : " — see dropped list for what each source's pages held"}`);
  }
  L.push("");

  L.push("## Programs", "");
  L.push("| id | goal | source | amount | status | IQ only | property | amount quote | URL |", "|---|---|---|---|---|---|---|---|---|");
  for (const p of r.kept) {
    const q = p.evidence.find((e) => e.field === "amount" && e.verified)!;
    L.push(
      `| ${p.program_id} | ${p.goal} | ${p.source_id} | ${amountText(p)} | ${p.status} | ${p.eligibility.income_qualified_only ? "yes" : ""} | ${p.eligibility.property_type.join(", ")} | "${q.quote.replace(/\|/g, "\\|").replace(/\s+/g, " ")}" | ${q.url} |`,
    );
  }
  L.push("");
  const withNotes = r.kept.filter((p) => p.notes);
  if (withNotes.length) {
    L.push("Notes from the pages:", "");
    for (const p of withNotes) L.push(`- ${p.program_id}: ${p.notes}`);
    L.push("");
  }

  L.push("## Dropped", "", "| id | goal | source | why |", "|---|---|---|---|");
  for (const d of r.dropped) L.push(`| ${d.program_id} | ${d.goal} | ${d.source ?? "?"} | ${d.why} |`);
  L.push("");

  L.push("## Pages read", "");
  for (const p of r.pages) L.push(`- ${p.url} (${p.markdown.length.toLocaleString("en-US")} chars)`);
  for (const f of r.failed) L.push(`- FAILED ${f.url}: ${f.error}`);
  if (r.errors.length) {
    L.push("", "Fact-call errors:", "");
    for (const e of r.errors) L.push(`- ${e}`);
  }
  L.push("");

  L.push("## Credits and calls", "", "| step | endpoint | detail | credits |", "|---|---|---|---|");
  for (const c of credits) L.push(`| ${c.step} | ${c.endpoint} | ${c.detail} | ${c.credits} |`);
  L.push(`| | | **total Tavily** | **${total}** |`, "");
  fs.writeFileSync(REPORT, L.join("\n"), "utf8");
}

// Kept so tests/regional-index.test.ts and this script agree on what "verified" means.
export const verifyQuote = (quote: string, markdown: string) => quoteOnPage(quote, normalize(markdown));

const step = process.argv[2];
if (step) {
  const run = { read: stepRead, find: stepFind, extra: stepExtra, facts: stepFacts, finish: stepFinish }[step];
  if (!run) {
    console.error("usage: build-regional-index.ts read|find|extra|facts|finish");
    process.exit(1);
  }
  run().catch((e) => {
    console.error(e);
    process.exit(1);
  });
}
