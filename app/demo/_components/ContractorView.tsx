"use client";
// "Contractor portal" view from Lily's prototype (PR #23): jobs by stage, a job pane, and a quick view on
// hover. Honest version: jobs = the user's own tracked rebates (My Plan, this browser); the rest is what an
// installer needs for THIS report from the live stream. No fake contractors, customers, ratings or prices.
import { useState } from "react";
import type { Report } from "@/lib/types";
import type { Plan, TrackedRebate } from "@/lib/ui/planStore";
import { money, programCards, trapCards } from "@/lib/ui/viewModel";
import { LevelBadge, StatusBadge, statusFor } from "@/components/graphics";
import { LEGEND, Legend, PathToApproval, STAGE_OF, StageTag, Steps, cardFor, shortDate, waitingOn, type Stage } from "./Stages";

const FILTERS: [string, string, (s: Stage) => boolean][] = [
  ["all", "All jobs", () => true],
  ["info", "More info requested", (s) => s === "info"],
  ["draft", "Drafts", (s) => s === "draft"],
  ["waiting", "With administrator", (s) => s === "submitted" || s === "review" || s === "resubmitted"],
  ["approved", "Approved", (s) => s === "approved"],
  ["abandoned", "Abandoned", (s) => s === "abandoned"],
];

const keyOf = (i: TrackedRebate) => `${i.program_id}-${i.zip}`;

export function ContractorHead({ report }: { report: Report | null }) {
  return (
    <div className="wrap pagehead">
      <div>
        <h1>Contractor portal</h1>
        <p>{report ? `What an installer needs for ZIP ${report.input.zip}, from the official program pages.` : "Run a ZIP on Find rebates to fill this in."}</p>
      </div>
      <p>For contractors the program administrator has trained and certified.</p>
    </div>
  );
}

export function ContractorView(props: {
  plan: Plan;
  report: Report | null;
  onDoc: (program_id: string, zip: string, label: string) => void;
  onFind: () => void;
}) {
  const { plan, report, onDoc, onFind } = props;
  const [filter, setFilter] = useState("all");
  const [q, setQ] = useState("");
  const [leg, setLeg] = useState(false);
  const [sel, setSel] = useState<string | null>(null);
  const [qv, setQv] = useState<{ key: string; x: number; y: number } | null>(null);

  const jobs = plan.items;
  const f = FILTERS.find((x) => x[0] === filter)![2];
  const ql = q.toLowerCase();
  const list = jobs.filter((j) => f(STAGE_OF[j.status])).filter((j) => !ql || `${j.name} ${j.agency} ${j.zip}`.toLowerCase().includes(ql));
  const selected = jobs.find((j) => keyOf(j) === sel) ?? null;
  const quick = qv ? jobs.find((j) => keyOf(j) === qv.key) ?? null : null;

  const cards = report ? programCards(report) : [];
  const traps = report ? trapCards(report).flatMap((g) => g.items.map((t) => ({ ...t, group: g.label }))) : [];

  return (
    <div className="stack">
      <section>
        <h2>Your jobs</h2>
        <p className="subline">The rebates tracked in My plan on this browser, by stage. No customer list is stored anywhere else.</p>
        <div className="stats">
          {FILTERS.map(([k, n, fn]) => (
            <button key={k} type="button" aria-pressed={filter === k} className={k === "info" ? "hot" : ""} onClick={() => setFilter(k)}>
              <b>{jobs.filter((j) => fn(STAGE_OF[j.status])).length}</b>
              <span>{n}</span>
            </button>
          ))}
        </div>
        <div className="toolbar">
          <input type="text" placeholder="Search program, administrator or ZIP" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search jobs" />
          <button type="button" aria-pressed={leg} onClick={() => setLeg((v) => !v)} className={leg ? "pri" : ""}>
            {leg ? "Hide" : "Show"} status legend
          </button>
        </div>
        {leg && <Legend />}
        <div className={`cd${selected ? " sel" : ""}`}>
          <div className="jobs">
            {list.length ? (
              list.map((j) => (
                <button
                  key={keyOf(j)}
                  type="button"
                  className="job"
                  aria-current={keyOf(j) === sel}
                  onClick={() => setSel(keyOf(j))}
                  onMouseMove={(e) => setQv({ key: keyOf(j), x: e.clientX, y: e.clientY })}
                  onMouseLeave={() => setQv(null)}
                  onFocus={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    setQv({ key: keyOf(j), x: r.right - 8, y: r.top });
                  }}
                  onBlur={() => setQv(null)}
                >
                  <span className="r">
                    <b>{j.name}</b>
                    <StageTag item={j} />
                  </span>
                  <small>
                    {j.agency} · ZIP {j.zip} · {money(j.value)}
                  </small>
                  <small>updated {shortDate(j.updatedAt)}</small>
                </button>
              ))
            ) : (
              <div className="empty">
                {jobs.length ? "No jobs match." : "No jobs yet. On Find rebates, press Track this rebate and it shows up here."}
                {!jobs.length && (
                  <div style={{ marginTop: 10 }}>
                    <button type="button" className="pri" onClick={onFind}>
                      Find rebates
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
          <div className="pane">
            {selected ? (
              <JobDetail item={selected} report={report} onDoc={onDoc} onBack={() => setSel(null)} />
            ) : (
              <p className="subline" style={{ margin: 0 }}>
                Pick a job to see its documents, next step and who acts.
              </p>
            )}
          </div>
        </div>
      </section>

      {report && (
        <section>
          <h2>What this report needs from an installer · ZIP {report.input.zip}</h2>
          <p className="subline">For each open program: where to find the approved-contractor list, who files, the documents and the install window.</p>
          {cards.length ? (
            <div className="grid">
              {cards.map((c, i) => {
                const docs = c.conditions.find((x) => x.startsWith("Documents: "))?.slice(11);
                const windowText = c.conditions.find((x) => x.startsWith("Window: "))?.slice(8);
                const reserve = c.conditions.some((x) => x.startsWith("Reserve"));
                return (
                  <article className="card" key={c.id}>
                    <div className="tags">
                      <StatusBadge status="open" size="sm" />
                      {report.stack[i] && <LevelBadge level={report.stack[i].program.level} size="sm" />}
                    </div>
                    <h3>{c.title}</h3>
                    <div className="by">Run by {c.agency}</div>
                    <div className="kv">
                      <div className="k">
                        <span>Contractor rule</span>
                        <b>{c.contractor.text}</b>
                      </div>
                      <div className="k">
                        <span>Who files</span>
                        <b>{c.filing.who}</b>
                      </div>
                      <div className="k">
                        <span>Install window</span>
                        <b>{windowText ?? "Not stated"}</b>
                      </div>
                      <div className="k">
                        <span>Reserve first?</span>
                        <b>{reserve ? "Yes, before installing" : "Not stated"}</b>
                      </div>
                    </div>
                    <p>
                      <b>Documents:</b> {docs ?? "Not stated on the official page"}
                    </p>
                    <div className="acts">
                      {c.contractor.finderUrl ? (
                        <a className="pri" href={c.contractor.finderUrl} target="_blank" rel="noreferrer">
                          Official contractor finder
                        </a>
                      ) : (
                        <span>No contractor finder published</span>
                      )}
                      {c.filing.portalUrl && (
                        <a href={c.filing.portalUrl} target="_blank" rel="noreferrer">
                          Application portal
                        </a>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty">No open programs for this ZIP and upgrade.</div>
          )}
        </section>
      )}

      {report && traps.length > 0 && (
        <section className="dim">
          <h2>Don&apos;t promise these</h2>
          <p className="subline">Closed or not a fit for this ZIP, each with the clause that rules it out.</p>
          <div className="grid">
            {traps.map((t) => (
              <article className="card" key={t.id}>
                <div className="tags">
                  <StatusBadge status={statusFor(report.excluded.find((e) => e.program.program_id === t.id)?.reason ?? "")} label={t.group} size="sm" />
                </div>
                <h3>{t.title}</h3>
                <p>{t.detail}</p>
                {t.clause && (
                  <p className="clause">
                    “{t.clause.quote}”{" "}
                    <a href={t.clause.url} target="_blank" rel="noreferrer">
                      Read the clause
                    </a>
                  </p>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      {quick && qv && <QuickView item={quick} report={report} x={qv.x} y={qv.y} />}
    </div>
  );
}

function JobDetail({ item, report, onDoc, onBack }: { item: TrackedRebate; report: Report | null; onDoc: (p: string, z: string, l: string) => void; onBack: () => void }) {
  const card = cardFor(item, report);
  const missing = item.docs.filter((d) => !d.done).length;
  return (
    <>
      <button type="button" className="back" onClick={onBack}>
        Back to jobs
      </button>
      <div className="tags">
        <StageTag item={item} />
        <span className="tag">ZIP {item.zip}</span>
      </div>
      <h2 style={{ fontSize: 26, margin: 0 }}>{item.name}</h2>
      <Steps item={item} />
      <PathToApproval item={item} card={card} forPro />
      <div className="kv">
        <div className="k">
          <span>Program</span>
          <b>{item.agency}</b>
        </div>
        <div className="k">
          <span>Expected rebate</span>
          <b>{money(item.value)}</b>
        </div>
        <div className="k">
          <span>Waiting on</span>
          <b>{waitingOn(item, card, true)}</b>
        </div>
        <div className="k">
          <span>Who files</span>
          <b>{card ? card.filing.who : "See the official page"}</b>
        </div>
      </div>
      <div>
        <h3 style={{ fontSize: 18, marginBottom: 6 }}>
          Checklist and documents {missing ? <span className="tag check">{missing} open</span> : <span className="tag open">Complete</span>}
        </h3>
        <ul className="docs">
          {item.docs.map((d) => (
            <li key={d.label}>
              <label>
                <input type="checkbox" checked={d.done} onChange={() => onDoc(item.program_id, item.zip, d.label)} />
                {d.label}
              </label>
            </li>
          ))}
        </ul>
      </div>
      <p className="subline" style={{ margin: 0 }}>
        Added {shortDate(item.addedAt)} · updated {shortDate(item.updatedAt)}
      </p>
    </>
  );
}

function QuickView({ item, report, x, y }: { item: TrackedRebate; report: Report | null; x: number; y: number }) {
  const stage = STAGE_OF[item.status];
  const meaning = LEGEND.find((l) => l[0] === stage)![1];
  const missing = item.docs.filter((d) => !d.done).map((d) => d.label);
  const card = cardFor(item, report);
  const w = 340;
  const vw = typeof window !== "undefined" ? window.innerWidth : 1440;
  const vh = typeof window !== "undefined" ? window.innerHeight : 900;
  const left = x + 18 + w > vw - 12 ? x - w - 18 : x + 18;
  // Open upward near the bottom so the pinned footer never covers it.
  const pos = y > vh - 300 ? { bottom: vh - y + 18 } : { top: y + 18 };
  return (
    <div className="qv" role="tooltip" style={{ left: Math.max(12, left), ...pos }}>
      <div className="tags">
        <StageTag item={item} />
      </div>
      <p className="m">{meaning}</p>
      {item.status === "paid" ? (
        <p className="gd">Done. {money(item.value)} paid.</p>
      ) : (
        <p className="nx">Next step: {waitingOn(item, card, true)}</p>
      )}
      {missing.length > 0 && item.status !== "paid" && (
        <p>
          <b>Still open:</b> {missing.length} checklist item{missing.length === 1 ? "" : "s"}
        </p>
      )}
      <p className="m">Last update {shortDate(item.updatedAt)}</p>
    </div>
  );
}
