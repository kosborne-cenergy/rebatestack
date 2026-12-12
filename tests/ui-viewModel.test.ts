import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import type { Program, Report } from "../lib/types";
import {
  addressNotice,
  amountText,
  footerLine,
  fundsText,
  heroLine,
  hostOf,
  jurisdictionStrip,
  levelRows,
  money,
  newForYouGroups,
  NO_FUNDS_LINE,
  programCard,
  programCards,
  trapCards,
} from "../lib/ui/viewModel";

const root = path.join(__dirname, "..");
const load = (p: string): Report => JSON.parse(fs.readFileSync(path.join(root, p), "utf8"));
const anaheim = load("fixtures/sample-report.json");
const irvine = load("fixtures/sample-report-92618.json");

test("money and hostOf", () => {
  assert.equal(money(1600), "$1,600");
  assert.equal(money(0), "$0");
  assert.equal(money(12.5), "$12.50");
  assert.equal(hostOf("https://www.aqmd.gov/go-zero"), "aqmd.gov");
  assert.equal(hostOf("not a url"), "not a url");
});

test("Anaheim hero is $1,600; sub line depends on reportFinal", () => {
  const h = heroLine(anaheim, true);
  assert.equal(h.amount, 1600);
  assert.equal(h.text, "Up to $1,600 available now");
  assert.equal(h.sub, "10 official sources checked · re-checked live");
  assert.equal(heroLine(anaheim, false).sub, "From the index · re-checking live…");
});

test("levelRows: fixed order, federal shows $0 (checked), utility shows its total", () => {
  const rows = levelRows(anaheim);
  assert.deepEqual(rows.map((r) => r.label), ["Federal", "State", "County", "City", "Utility / air district"]);
  assert.equal(rows[0].display, "$0 (checked)");
  assert.equal(rows[4].display, "$1,600");
  const unchecked: Report = { ...anaheim, by_level: { ...anaheim.by_level, county: { total: 0, checked: false } } };
  assert.equal(levelRows(unchecked)[2].display, "not checked yet");
});

test("jurisdictionStrip and addressNotice", () => {
  const s = jurisdictionStrip(anaheim);
  assert.equal(s.title, "Who serves 92805");
  assert.equal(s.items.length, 8);
  assert.deepEqual(s.items[2], { name: "Anaheim Public Utilities", level: "utility", role: "electric" });
  assert.equal(s.items[0].role, null);
  assert.equal(addressNotice(anaheim), null);
  assert.equal(addressNotice({ ...anaheim, needs_address_check: true, address_note: "Check your city." }), "Check your city.");
  assert.match(addressNotice({ ...anaheim, needs_address_check: true }) ?? "", /92805/);
});

test("APU card shows the per-ton math and its facts", () => {
  const apu = anaheim.stack.find((s) => s.program.program_id === "apu-heat-pump")!;
  const c = programCard(apu.program, apu.value);
  assert.equal(c.amountText, "$200 per ton × 3 tons = $600");
  assert.equal(c.levelLabel, "Utility / air district");
  assert.equal(c.whyQualify, "Must be a replacement heating/cooling system");
  assert.deepEqual(c.conditions, ["Documents: invoice, equipment model number", "Window: within 1 year of purchase"]);
  assert.deepEqual(c.contractor, { text: "Contractor rule not stated", finderUrl: null });
  assert.deepEqual(c.filing, { who: "You file", portalUrl: "https://apu.conservationrebates.com/" });
  assert.equal(c.funds, NO_FUNDS_LINE);
  assert.match(c.recheck ?? "", /^Re-checked live ✓ Dec 12, 2026/);
  assert.equal(c.citations[0].label, "anaheim.net");
  assert.equal(c.citations.length, 4);
});

test("GO ZERO card: any licensed contractor + finder, filer not stated", () => {
  const [, go] = programCards(anaheim);
  assert.equal(go.amountText, "$1,000 per system (3+ tons; $500 under 3 tons)");
  assert.equal(go.contractor.text, "Any licensed contractor");
  assert.equal(go.contractor.finderUrl, "https://www.aqmd.gov/go-zero/go-zero-training");
  assert.equal(go.filing.who, "Not stated");
});

test("funds, recheck changed, percent and cap math", () => {
  const base = anaheim.stack[0].program;
  const funded: Program = { ...base, funding: { published: true, remaining: 4_100_000, total: 20_000_000, as_of: "2026-12-10" } };
  assert.equal(fundsText(funded), "$4,100,000 of $20,000,000 left (as of 2026-12-10)");
  assert.equal(fundsText({ ...base, funding: { published: true } }), NO_FUNDS_LINE);
  const changed: Program = { ...base, recheck: { at: "2026-12-12T18:00:00Z", result: "changed", note: "now $250 per ton" } };
  assert.equal(programCard(changed, 600).recheck, "Changed since index: now $250 per ton");
  const pct: Program = { ...base, amount: { type: "percent_cost", value: 30, cap: 2000 } };
  assert.equal(amountText(pct, 2000, { assumed_project_cost: 15000 }), "30% of $15,000 assumed project cost = $2,000 (capped at $2,000)");
  assert.equal(amountText({ ...base, amount: null }, 0), "Amount not verified");
});

test("Irvine trapCards: TECH/SCE item under Closed / ended with its clause", () => {
  const groups = trapCards(irvine);
  const closed = groups.find((g) => g.label === "Closed / ended")!;
  const tech = closed.items.find((i) => i.id === "tech-sce-hvac")!;
  assert.ok(tech, "tech-sce-hvac under Closed / ended");
  assert.equal(tech.reasonLabel, "Closed / ended");
  assert.equal(tech.clause?.url, "https://techcleanca.com/incentives/sanfernandovalley/");
  assert.equal(closed.items.length, 3);
  assert.ok(groups.every((g) => g.items.length > 0), "empty groups dropped");
});

test("newForYouGroups: GO ZERO Phase 2 under justOpened", () => {
  const g = newForYouGroups(anaheim);
  assert.equal(g.justOpened.length, 1);
  assert.match(g.justOpened[0].title, /^GO ZERO Phase 2/);
  assert.equal(g.justOpened[0].discovered, false);
  assert.equal(g.comingSoon.length + g.closed.length + g.other.length, 0);
});

test("footerLine names both timestamps and the disclaimer", () => {
  const f = footerLine(irvine);
  assert.match(f, /^Estimates from official pages read at Dec 12, 2026, 10:00 AM PT\. Sources refreshed Dec 12, 2026, 10:00 AM PT\./);
  assert.match(f, /Confirm with each program before buying\. Not tax or legal advice\.$/);
});
