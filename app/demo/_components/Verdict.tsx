"use client";
import type { AnalysisMode } from "@/lib/ui/useAnalysis";
import { useState } from "react";
import type { Report } from "@/lib/types";
import {
  addressNotice,
  footerLine,
  heroLine,
  jurisdictionStrip,
  levelRows,
  money,
  newForYouGroups,
  programCards,
  timeLabel,
  trapCards,
  AGENCY_LEVEL_LABEL,
  type NewItem,
  type ProgramCard,
  type TrapLabel,
} from "@/lib/ui/viewModel";
import { Discovered } from "./Discovered";

const TRAP_TAG: Record<TrapLabel, string> = {
  "No cost / financing": "check",
  "Closed / ended": "closed",
  Conflict: "closed",
  "Not eligible": "check",
  "Status unknown": "check",
  "Amount not verified": "check",
};

export function Hero({ report, final, recorded = false }: { report: Report; final: boolean; recorded?: boolean }) {
  const h = heroLine(report, final);
  // Cached mode replays a recorded run: its re-check happened when it was recorded, not now. Say when.
  if (recorded && h.sub.endsWith("re-checked live")) {
    const at = report.stack.map((x) => x.program.recheck?.at).filter((a): a is string => !!a).sort().pop();
    h.sub = `${h.sub}${at ? ` at ${timeLabel(at)}` : ""} (recorded run)`;
  }
  return (
    <section className="hero" aria-live="polite">
      <div className="big">{h.text}</div>
      <p className="sub">
        {final ? "✓ " : "… "}
        {h.sub}
      </p>
    </section>
  );
}

export function LevelStrip({ report }: { report: Report }) {
  return (
    <section aria-label="By government level">
      <div className="where">
        {levelRows(report).map((r) => (
          <div key={r.key} className={r.total > 0 ? "" : "zero"}>
            <span>{r.label}</span>
            <b>{r.display}</b>
          </div>
        ))}
      </div>
    </section>
  );
}

export function WhoServes({ report }: { report: Report }) {
  const strip = jurisdictionStrip(report);
  const notice = addressNotice(report);
  return (
    <section>
      <h2>{strip.title}</h2>
      {strip.items.length > 0 ? (
        <div className="where">
          {strip.items.map((j, i) => (
            <div key={`${j.name}-${i}`}>
              <span>{j.role ?? AGENCY_LEVEL_LABEL[j.level]}</span>
              <b>{j.name}</b>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">No agencies listed for this ZIP yet.</div>
      )}
      {notice && (
        <p className="notice" style={{ marginTop: 12 }}>
          Heads up: {notice}
        </p>
      )}
    </section>
  );
}

function MoneyCard({ c, tracked, onTrack }: { c: ProgramCard; tracked: boolean; onTrack: () => void }) {
  return (
    <article className="card">
      <h3>{c.title}</h3>
      <div className="by">Run by {c.agency}</div>
      <div className="tags">
        <span className="tag open">✓ Open</span>
        <span className="tag">{c.levelLabel}</span>
        {c.recheck && <span className={`tag ${c.recheck.startsWith("Changed") ? "check" : "open"}`}>{c.recheck}</span>}
        {c.foundLive && (
          <span className="tag info" title="Read live from the official page in this run (Tavily + Claude); the amount quote was checked against the page">
            Found live this run
          </span>
        )}
      </div>
      <div className="amt">+ {money(c.value)}</div>
      <div className="math">{c.amountText}</div>
      {c.whyQualify && (
        <p className="ll">
          <b>Why you qualify:</b> <q>{c.whyQualify}</q>
        </p>
      )}
      {c.conditions.length > 0 && (
        <ul>
          {c.conditions.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
      )}
      <p className="how">
        <b>Contractor:</b> {c.contractor.text}
      </p>
      <p className="how">
        <b>Who files:</b> {c.filing.who}
      </p>
      <p className="how">
        <b>Funds:</b> {c.funds}
      </p>
      {c.citations.length > 0 && (
        <div className="cites">
          <span>Sources:</span>
          {c.citations.map((ci, i) => (
            <a
              key={`${ci.url}-${i}`}
              className={`cite${ci.verified ? " v" : ""}`}
              href={ci.url}
              target="_blank"
              rel="noopener noreferrer"
              title={`${ci.field}: "${ci.quote}"${ci.verified ? " (quote found on page)" : " (quote not yet verified)"}`}
            >
              <img
                className="fav"
                src={`https://www.google.com/s2/favicons?domain=${encodeURIComponent(ci.label)}&sz=32`}
                alt=""
                width={14}
                height={14}
                loading="lazy"
                onError={(e) => {
                  e.currentTarget.style.display = "none";
                }}
              />
              {ci.label} · {ci.field}
            </a>
          ))}
        </div>
      )}
      <div className="acts">
        {c.contractor.finderUrl && (
          <a className="pri" href={c.contractor.finderUrl} target="_blank" rel="noopener noreferrer">
            Find an approved contractor
          </a>
        )}
        {c.filing.portalUrl && (
          <a href={c.filing.portalUrl} target="_blank" rel="noopener noreferrer">
            Application portal
          </a>
        )}
        <button type="button" onClick={onTrack} disabled={tracked} aria-pressed={tracked}>
          {tracked ? "✓ In my plan" : "Track this rebate"}
        </button>
      </div>
    </article>
  );
}

export function YourMoney({
  report,
  isTracked,
  onTrack,
}: {
  report: Report;
  isTracked: (programId: string) => boolean;
  onTrack: (index: number) => void;
}) {
  const cards = programCards(report);
  return (
    <section>
      <h2>
        {cards.length} you can apply for{cards.length ? ` · ${money(report.total)}` : ""}
      </h2>
      <p className="subline">Your money: open programs that stack, with the math and the official page behind every number.</p>
      {cards.length ? (
        <div className="grid">
          {cards.map((c, i) => (
            <MoneyCard key={c.id} c={c} tracked={isTracked(c.id)} onTrack={() => onTrack(i)} />
          ))}
        </div>
      ) : (
        <div className="empty">No open program stacks for this choice yet. Check the traps below for why.</div>
      )}
    </section>
  );
}

export function Traps({ report }: { report: Report }) {
  const groups = trapCards(report);
  if (!groups.length) return null;
  const n = groups.reduce((a, g) => a + g.items.length, 0);
  return (
    <section className="dim">
      <h2>Traps we caught · {n}</h2>
      <p className="subline">Listed so you don&apos;t waste a trip: closed, conflicting or not a fit, each with the clause that rules it out.</p>
      <div className="grid">
        {groups.flatMap((g) =>
          g.items.map((t) => (
            <article className="card" key={`${g.label}-${t.id}`}>
              <div className="tags">
                <span className={`tag ${TRAP_TAG[t.reasonLabel]}`}>{t.reasonLabel === "No cost / financing" ? "✓" : "✕"} {t.reasonLabel}</span>
              </div>
              <h3>{t.title}</h3>
              <p>{t.detail}</p>
              {t.clause && (
                <p className="clause">
                  <q>{t.clause.quote}</q>{" "}
                  <a href={t.clause.url} target="_blank" rel="noopener noreferrer" title={t.clause.quote}>
                    Read the clause
                  </a>
                </p>
              )}
            </article>
          )),
        )}
      </div>
    </section>
  );
}

function NewList({ title, tag, items }: { title: string; tag: string; items: NewItem[] }) {
  return (
    <div>
      <h3 style={{ fontSize: 22, marginBottom: 8 }}>
        <span className={`tag ${tag}`}>{title}</span>
      </h3>
      {items.length ? (
        <ul>
          {items.map((it, i) => (
            <li key={`${it.url}-${i}`}>
              <a href={it.url} target="_blank" rel="noopener noreferrer" title={it.quote ?? undefined}>
                {it.title}
              </a>
              <small>
                {it.date ?? "date not stated"}
                {it.discovered ? " · found by live search" : ""}
              </small>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty" style={{ margin: 0, padding: 10 }}>
          Nothing right now.
        </p>
      )}
    </div>
  );
}

export function NewForYou({ report }: { report: Report }) {
  const g = newForYouGroups(report);
  return (
    <>
    <section>
      <h2>New for you</h2>
      <p className="subline">Changes on this ZIP&apos;s official sources since the last refresh.</p>
      <div className="nfy">
        <NewList title="Just opened" tag="open" items={g.justOpened} />
        <NewList title="Coming soon" tag="info" items={g.comingSoon} />
        <NewList title="Closed" tag="closed" items={g.closed} />
        {g.other.length > 0 && <NewList title="Other updates" tag="" items={g.other} />}
      </div>
    </section>
    <Discovered report={report} />
    </>
  );
}

export function YourPlan({ report }: { report: Report }) {
  const [copied, setCopied] = useState(false);
  const text = report.checklist.map((s, i) => `${i + 1}. ${s}`).join("\n");
  return (
    <section className="panel">
      <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
        <h2 style={{ marginRight: "auto", marginBottom: 0 }}>Your plan</h2>
        <button
          type="button"
          onClick={() => {
            navigator.clipboard?.writeText(text).then(
              () => setCopied(true),
              () => setCopied(false),
            );
          }}
        >
          {copied ? "✓ Copied" : "Copy plan"}
        </button>
      </div>
      {report.checklist.length ? (
        <ol className="plan">
          {report.checklist.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
      ) : (
        <p className="empty">No steps yet.</p>
      )}
      {report.warnings?.map((w, i) => (
        <p className="notice" key={i}>
          Watch out: {w}
        </p>
      ))}
    </section>
  );
}

// Lily's approval-cadence graphic (PR #21, rebate-finder/art/approval-cadence.png, downscaled to 2000 px).
export function ApprovalCadence() {
  return (
    <figure className="panel" style={{ margin: 0 }}>
      <h2 style={{ marginBottom: 0 }}>How long approval takes</h2>
      <p className="subline" style={{ margin: 0 }}>
        A contractor list saved last month can already be wrong, so check the program’s own finder before you book.
      </p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/lane-e/approval-cadence.png"
        width={2000}
        height={1605}
        loading="lazy"
        style={{ width: "100%", height: "auto", borderRadius: 12 }}
        alt="How rebate programs approve contractors and retailers across one program year. Contractors are approved on a rolling basis, usually a few weeks after applying, re-certified every year, and can be dropped at any time, so a list saved last month can already be wrong. Retailers sign up once a year when the program year resets, and qualifying products change more often than the store list. When a program gets a new budget or a new administrator, contractors and retailers may have to sign up again. Timing differs by program."
      />
    </figure>
  );
}

export function Footer({
  report,
  mode,
  onMode,
}: {
  report: Report | null;
  mode?: AnalysisMode;
  onMode?: (m: AnalysisMode) => void;
}) {
  return (
    <footer className="band">
      <div className="wrap">
        <div className="foot-row">
          <p className="confirm">
            <b>Estimates only. Confirm with each program before you buy.</b> Not tax or legal advice.
          </p>
          {onMode && (
            <div className="foot-mode">
              <span id="rs-modeL">Sources:</span>
              <div className="seg" role="group" aria-labelledby="rs-modeL">
                <button type="button" aria-pressed={mode !== "cached"} onClick={() => onMode("hybrid")}>
                  Live
                </button>
                <button type="button" aria-pressed={mode === "cached"} onClick={() => onMode("cached")}>
                  Cached
                </button>
              </div>
            </div>
          )}
        </div>
        {report && <p>{footerLine(report)}</p>}
        <p>RebateStack · built with Claude + Tavily.</p>
      </div>
    </footer>
  );
}
