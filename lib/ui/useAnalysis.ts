"use client";
// Lane E support. Client hook: runs /api/analyze over EventSource and exposes the reduced state.
//   const { state, run, cancel } = useAnalysis();
//   run({ zip, goal, applicant, property_type, tier }, { mode: "cached" });
import { useCallback, useEffect, useReducer, useRef } from "react";
import type { RunEvent, RunInput } from "../types";
import { analysisReducer, initialAnalysisState, isNoteMessage, type AnalysisState } from "./analysisReducer";

export type AnalysisMode = "hybrid" | "cached";

export interface RunOptions {
  mode?: AnalysisMode;
}

type Action =
  | { kind: "event"; event: RunEvent }
  | { kind: "reset"; startedAt: number }
  | { kind: "fail"; message: string }
  | { kind: "cancel" };

function hookReducer(state: AnalysisState, action: Action): AnalysisState {
  switch (action.kind) {
    case "event":
      return analysisReducer(state, action.event);
    case "reset":
      return initialAnalysisState(action.startedAt, "running");
    case "fail":
      return { ...state, status: "error", error: action.message };
    case "cancel":
      // Keep whatever arrived; a cancelled run is no longer running.
      return state.status === "running" ? { ...state, status: state.report ? "done" : "idle" } : state;
  }
}

export function buildAnalyzeQuery(input: RunInput, opts: RunOptions = {}): string {
  const q = new URLSearchParams({
    zip: input.zip,
    goal: input.goal,
    applicant: input.applicant,
    property_type: input.property_type,
    tier: input.tier,
  });
  if (opts.mode) q.set("mode", opts.mode);
  return `/api/analyze?${q.toString()}`;
}

export const CONNECTION_LOST = "Connection lost — try Cached mode.";

export function useAnalysis() {
  const [state, dispatch] = useReducer(hookReducer, undefined, () => initialAnalysisState());
  const esRef = useRef<EventSource | null>(null);

  const close = useCallback(() => {
    esRef.current?.close();
    esRef.current = null;
  }, []);

  const cancel = useCallback(() => {
    if (!esRef.current) return;
    close();
    dispatch({ kind: "cancel" });
  }, [close]);

  const run = useCallback(
    (input: RunInput, opts: RunOptions = {}) => {
      close(); // a new run cancels the previous one
      dispatch({ kind: "reset", startedAt: Date.now() });
      const es = new EventSource(buildAnalyzeQuery(input, opts));
      esRef.current = es;
      let sawReport = false;
      let finished = false;

      es.onmessage = (m) => {
        if (esRef.current !== es) return; // stale stream
        let event: RunEvent;
        try {
          event = JSON.parse(m.data) as RunEvent;
        } catch {
          return;
        }
        dispatch({ kind: "event", event });
        if (event.type === "report") {
          sawReport = true;
          if (event.final) {
            finished = true;
            close();
          }
        } else if (event.type === "error" && !sawReport && !isNoteMessage(event.message)) {
          finished = true; // fatal: reducer already set status "error"
          close();
        }
      };

      es.onerror = () => {
        if (esRef.current !== es) return;
        close();
        if (!finished) dispatch({ kind: "fail", message: CONNECTION_LOST });
      };
    },
    [close],
  );

  useEffect(() => close, [close]); // close the stream on unmount

  return { state, run, cancel };
}
