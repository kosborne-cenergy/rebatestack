"use client";
import { STATUS_LABEL, STATUS_ORDER, type Plan, type PlanStatus, type PlanTotals } from "@/lib/ui/planStore";
import { money } from "@/lib/ui/viewModel";

export function PlanDrawer(props: {
  plan: Plan;
  totals: PlanTotals;
  onClose: () => void;
  onStatus: (program_id: string, zip: string, s: PlanStatus) => void;
  onRemove: (program_id: string, zip: string) => void;
}) {
  const { plan, totals, onClose, onStatus, onRemove } = props;
  return (
    <aside className="drawer" aria-label="My plan">
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <h2 style={{ marginRight: "auto", marginBottom: 0, fontSize: 26 }}>My plan</h2>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="totals">
        <div>
          <b>{money(totals.targeted)}</b>targeted
        </div>
        <div>
          <b>{money(totals.inProgress)}</b>in progress
        </div>
        <div>
          <b>{money(totals.paid)}</b>paid
        </div>
      </div>
      {plan.items.length === 0 && <p className="empty">Nothing tracked yet. Press Track this rebate on a card.</p>}
      {plan.items.map((it) => (
        <div className="item" key={`${it.program_id}-${it.zip}`}>
          <b>{it.name}</b>
          <span style={{ fontSize: 15, color: "var(--soft)" }}>
            {it.agency} · ZIP {it.zip} · {money(it.value)}
          </span>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <label htmlFor={`st-${it.program_id}-${it.zip}`} style={{ margin: 0 }}>
              Status
            </label>
            <select
              id={`st-${it.program_id}-${it.zip}`}
              value={it.status}
              onChange={(e) => onStatus(it.program_id, it.zip, e.target.value as PlanStatus)}
            >
              {STATUS_ORDER.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABEL[s]}
                </option>
              ))}
            </select>
            <button type="button" onClick={() => onRemove(it.program_id, it.zip)}>
              Remove
            </button>
          </div>
        </div>
      ))}
      <p style={{ fontSize: 14, color: "var(--soft)", margin: 0 }}>Saved in this browser only.</p>
    </aside>
  );
}
