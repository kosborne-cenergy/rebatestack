"use client";
// "My applications" view from Lily's prototype (PR #23). Shows ONLY the user's own tracked rebates
// (My Plan, saved in this browser), mapped onto her status legend. No sample applications.
import type { Report } from "@/lib/types";
import type { Plan, PlanStatus } from "@/lib/ui/planStore";
import { STATUS_LABEL, STATUS_ORDER } from "@/lib/ui/planStore";
import { money } from "@/lib/ui/viewModel";
import { Legend, PathToApproval, StageTag, Steps, cardFor, shortDate, waitingOn } from "./Stages";

export function ApplicationsHead({ plan }: { plan: Plan }) {
  const open = plan.items.filter((i) => i.status !== "paid").length;
  return (
    <div className="wrap pagehead">
      <div>
        <h1>My applications</h1>
        <p>Every rebate you&apos;re tracking, where it stands, and who has to act next.</p>
      </div>
      {plan.items.length > 0 && <span className="tag st-submitted bigtag">{open} in progress</span>}
    </div>
  );
}

export function Applications(props: {
  plan: Plan;
  report: Report | null;
  onStatus: (program_id: string, zip: string, s: PlanStatus) => void;
  onDoc: (program_id: string, zip: string, label: string) => void;
  onFind: () => void;
}) {
  const { plan, report, onStatus, onDoc, onFind } = props;
  const order = (s: PlanStatus) => (s === "paid" ? 1 : 0);
  const list = plan.items.slice().sort((a, b) => order(a.status) - order(b.status));
  return (
    <div className="stack">
      <p className="note" style={{ fontSize: 17 }}>
        Saved in this browser only. We can&apos;t see the program&apos;s own system, so each status is the one you set here.
      </p>
      <Legend />
      {list.length ? (
        <div className="grid">
          {list.map((item) => {
            const card = cardFor(item, report);
            const missing = item.docs.filter((d) => !d.done).length;
            return (
              <article className="card" key={`${item.program_id}-${item.zip}`}>
                <div className="tags">
                  <StageTag item={item} />
                  <span className="tag">ZIP {item.zip}</span>
                </div>
                <h3>{item.name}</h3>
                <div className="by">Run by {item.agency}</div>
                <Steps item={item} />
                <PathToApproval item={item} card={card} />
                <div className="kv">
                  <div className="k">
                    <span>Expected rebate</span>
                    <b>{money(item.value)}</b>
                  </div>
                  <div className="k">
                    <span>Contractor</span>
                    <b>{item.contractor.name || "Not booked yet"}</b>
                  </div>
                  <div className="k">
                    <span>Waiting on</span>
                    <b>{waitingOn(item, card)}</b>
                  </div>
                </div>
                <label>
                  Where it stands
                  <select
                    value={item.status}
                    onChange={(e) => onStatus(item.program_id, item.zip, e.target.value as PlanStatus)}
                    style={{ marginTop: 6 }}
                  >
                    {STATUS_ORDER.map((s) => (
                      <option key={s} value={s}>
                        {STATUS_LABEL[s]}
                      </option>
                    ))}
                  </select>
                </label>
                {item.docs.length > 0 && (
                  <details open={missing > 0}>
                    <summary>
                      Checklist and documents&nbsp;
                      {missing ? <span className="tag check">{missing} open</span> : <span className="tag open">Complete</span>}
                    </summary>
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
                  </details>
                )}
                <div className="acts">
                  {item.finderUrl && (
                    <a className="pri" href={item.finderUrl} target="_blank" rel="noreferrer">
                      Find an approved contractor
                    </a>
                  )}
                  {item.sourceUrl && (
                    <a href={item.sourceUrl} target="_blank" rel="noreferrer">
                      Official page
                    </a>
                  )}
                  <span>
                    Added {shortDate(item.addedAt)} · updated {shortDate(item.updatedAt)}
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="empty">
          No applications yet. Find a rebate and press <b>Track this rebate</b>.{" "}
          <button type="button" className="pri" onClick={onFind} style={{ marginLeft: 8 }}>
            Find rebates
          </button>
        </div>
      )}
    </div>
  );
}
