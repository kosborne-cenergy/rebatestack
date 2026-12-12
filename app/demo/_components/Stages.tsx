"use client";
// Lily's application status legend + "path to approval" (rebate-finder/index.html, PR #23), driven by the
// user's own My Plan tracker (lib/ui/planStore, browser-only). No sample people, contractors or jobs.
import type { Report } from "@/lib/types";
import type { PlanStatus, TrackedRebate } from "@/lib/ui/planStore";
import { STATUS_LABEL } from "@/lib/ui/planStore";
import { programCards, type ProgramCard } from "@/lib/ui/viewModel";

export type Stage = "draft" | "submitted" | "review" | "info" | "resubmitted" | "approved" | "abandoned";

export const STAGE_LABEL: Record<Stage, string> = {
  draft: "Draft with contractor",
  submitted: "Submitted",
  review: "Under review",
  info: "More info requested",
  resubmitted: "Resubmitted",
  approved: "Approved",
  abandoned: "Abandoned",
};

// Lily's legend text, verbatim from her prototype.
export const LEGEND: [Stage, string][] = [
  ["draft", "Contractor is filling in the paperwork with you. Nothing has been sent yet."],
  ["submitted", "Sent to the program administrator and waiting in line."],
  ["review", "The administrator is checking documents and eligibility."],
  ["info", "Something is missing or wrong. Someone has to act before it can move."],
  ["resubmitted", "Fixed and sent back. It goes into review again."],
  ["approved", "Approved. The rebate is paid to you or taken off your invoice."],
  ["abandoned", "Closed without approval. You can usually start a new one."],
];

/** My Plan status -> Lily's stage. Pre-approved = the program reserved the money; the final claim is not sent yet. */
export const STAGE_OF: Record<PlanStatus, Stage> = {
  planned: "draft",
  contractor_booked: "draft",
  pre_approved: "review",
  submitted: "submitted",
  paid: "approved",
};

const STEP_INDEX: Record<PlanStatus, number> = { planned: 0, contractor_booked: 0, pre_approved: 2, submitted: 2, paid: 3 };

export function StageTag({ item }: { item: TrackedRebate }) {
  const stage = STAGE_OF[item.status];
  const label = STAGE_LABEL[stage] === STATUS_LABEL[item.status] ? STAGE_LABEL[stage] : `${STAGE_LABEL[stage]} · ${STATUS_LABEL[item.status]}`;
  return <span className={`tag st-${stage}`}>{label}</span>;
}

export function Legend({ open = true }: { open?: boolean }) {
  return (
    <details className="legend" open={open}>
      <summary>What the statuses mean</summary>
      <ul>
        {LEGEND.map(([k, t]) => (
          <li key={k}>
            <span>
              <span className={`tag st-${k}`}>{STAGE_LABEL[k]}</span>
            </span>
            <span>{t}</span>
          </li>
        ))}
      </ul>
    </details>
  );
}

export function Steps({ item }: { item: TrackedRebate }) {
  const i = STEP_INDEX[item.status];
  const names = ["Drafted", "Submitted", item.status === "pre_approved" ? "Pre-approved" : "Under review", item.status === "paid" ? "Paid" : "Decision"];
  return (
    <ol className="steps">
      {names.map((n, k) => (
        <li key={n} className={k < i || (item.status === "paid" && k === i) ? "dn" : k === i ? "cur" : ""}>
          {n}
        </li>
      ))}
    </ol>
  );
}

/** The program card for a tracked item, if the current report holds the same program (same ZIP). */
export function cardFor(item: TrackedRebate, report: Report | null): ProgramCard | null {
  if (!report || report.input.zip !== item.zip) return null;
  return programCards(report).find((c) => c.id === item.program_id) ?? null;
}

/** Numbered steps, each naming who acts. forPro = contractor's point of view. */
export function PathToApproval({ item, card, forPro = false }: { item: TrackedRebate; card: ProgramCard | null; forPro?: boolean }) {
  const you = forPro ? "Customer" : "You";
  const pro = forPro ? "You (contractor)" : "Your contractor";
  const admin = item.agency;
  const filer = card ? card.filing.who : "You or your contractor (the program page says which)";
  const missing = item.docs.filter((d) => !d.done).map((d) => d.label);
  const prereserve = card?.conditions.some((c) => c.startsWith("Reserve")) ?? false;
  const all: { key: string; who: string; text: string }[] = [
    { key: "book", who: you, text: card?.contractor.finderUrl ? "Pick a contractor from the program's own approved list" : "Pick a licensed contractor who meets the program rules" },
    ...(prereserve ? [{ key: "reserve", who: filer, text: `Reserve the rebate with ${admin} before installing` }] : []),
    { key: "install", who: pro, text: `Install the equipment and collect the documents${missing.length ? ` (${missing.length} checklist item${missing.length === 1 ? "" : "s"} still open)` : ""}` },
    { key: "submit", who: filer, text: `Submit the claim to ${admin}` },
    { key: "review", who: admin, text: "Reviews the application" },
  ];
  const startAt: Record<PlanStatus, string> = {
    planned: "book",
    contractor_booked: prereserve ? "reserve" : "install",
    pre_approved: "install",
    submitted: "review",
    paid: "done",
  };
  if (item.status === "paid") return null;
  const from = all.findIndex((s) => s.key === startAt[item.status]);
  const steps = all.slice(Math.max(0, from));
  return (
    <div className="path">
      <b>Path to approval</b>
      <ol>
        {steps.map((s, i) => (
          <li key={s.key} className={i === 0 ? "now" : ""}>
            <i>{i + 1}</i>
            <span>
              <small>
                {s.who}
                {i === 0 ? " · next step" : ""}
              </small>
              {s.text}
            </span>
          </li>
        ))}
        <li className="end">
          <i>✓</i>
          <span>Approved and paid</span>
        </li>
      </ol>
    </div>
  );
}

export function waitingOn(item: TrackedRebate, card: ProgramCard | null, forPro = false): string {
  switch (item.status) {
    case "planned":
      return forPro ? "Customer: choose a contractor" : "You: choose a contractor";
    case "contractor_booked":
    case "pre_approved":
      return forPro ? "You: install and collect documents" : "Your contractor";
    case "submitted":
      return item.agency;
    case "paid":
      return "Nobody, it's closed";
  }
  return card ? card.filing.who : "";
}

export const shortDate = (iso: string) =>
  new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "America/Los_Angeles" });
