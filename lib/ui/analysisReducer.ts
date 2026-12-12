// Lane E support. Pure reducer: folds the /api/analyze RunEvent stream into the state the UI renders.
// No React, no DOM — safe to unit-test in node and to import from client components.
import type { CreditMeter, Report, RunEvent, TraceStage } from "../types";

export type AnalysisStatus = "idle" | "running" | "done" | "error";

export interface StageUrl {
  url: string;
  host: string;
  ok: boolean;
}

export interface StageRow {
  stage: TraceStage;
  label: string;
  status: "running" | "done";
  count?: number;
  failed?: number;
  ms?: number;
  urls: StageUrl[];
}

export interface AnalysisState {
  status: AnalysisStatus;
  stages: StageRow[]; // one row per stage, in first-seen order
  report: Report | null;
  reportFinal: boolean;
  meter: CreditMeter | null;
  notices: string[]; // non-fatal error events (after a report, or messages starting "Note:")
  error: string | null; // fatal error (an error event before any report, or a lost connection)
  startedAt: number | null; // ms epoch; set by the hook at run(), else taken from the first event's t
  firstReportMs: number | null; // first report event's t minus startedAt
}

export function initialAnalysisState(startedAt: number | null = null, status: AnalysisStatus = "idle"): AnalysisState {
  return { status, stages: [], report: null, reportFinal: false, meter: null, notices: [], error: null, startedAt, firstReportMs: null };
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** A message the pipeline marks as informational never ends the run. */
export const isNoteMessage = (message: string) => /^note:/i.test(message.trim());

function upsertStage(stages: StageRow[], stage: TraceStage, patch: (row: StageRow) => StageRow, label = ""): StageRow[] {
  const i = stages.findIndex((s) => s.stage === stage);
  if (i === -1) return [...stages, patch({ stage, label, status: "running", urls: [] })];
  const next = stages.slice();
  next[i] = patch(stages[i]);
  return next;
}

export function analysisReducer(state: AnalysisState, event: RunEvent): AnalysisState {
  const startedAt = state.startedAt ?? event.t;
  const status: AnalysisStatus = state.status === "idle" ? "running" : state.status;
  const base = { ...state, startedAt, status };

  switch (event.type) {
    case "stage_start":
      return {
        ...base,
        stages: upsertStage(base.stages, event.stage, (r) => ({ ...r, label: event.label, status: "running" }), event.label),
      };
    case "stage_done":
      return {
        ...base,
        stages: upsertStage(
          base.stages,
          event.stage,
          (r) => ({ ...r, label: event.label, status: "done", count: event.count, failed: event.failed, ms: event.ms }),
          event.label,
        ),
      };
    case "url":
      return {
        ...base,
        stages: upsertStage(base.stages, event.stage, (r) => ({ ...r, urls: [...r.urls, { url: event.url, host: hostOf(event.url), ok: event.ok }] })),
      };
    case "report":
      return {
        ...base,
        report: event.report,
        reportFinal: event.final,
        meter: event.report.meter ?? base.meter,
        firstReportMs: base.firstReportMs ?? event.t - startedAt,
        status: event.final ? "done" : base.status === "error" ? "error" : "running",
      };
    case "meter":
      return { ...base, meter: event.meter };
    case "error":
      if (base.report || isNoteMessage(event.message)) return { ...base, notices: [...base.notices, event.message] };
      return { ...base, status: "error", error: event.message };
    default:
      return base;
  }
}

/** Fold a whole recorded stream (e.g. fixtures/runs/<zip>.jsonl) — handy for tests and static previews. */
export function reduceEvents(events: RunEvent[], start: AnalysisState = initialAnalysisState()): AnalysisState {
  return events.reduce(analysisReducer, start);
}
