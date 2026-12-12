"use client";
// React hook over planStore with window.localStorage. SSR-safe: empty plan until mounted.
import { useCallback, useEffect, useMemo, useState } from "react";
import type { Program } from "../types";
import * as store from "./planStore";
import type { Plan, PlanStatus, PlanStorage } from "./planStore";

function browserStorage(): PlanStorage | null {
  try {
    return typeof window !== "undefined" && window.localStorage ? window.localStorage : null;
  } catch {
    return null; // storage disabled
  }
}

export function usePlan() {
  const [plan, setPlan] = useState<Plan>(store.emptyPlan);

  useEffect(() => {
    const s = browserStorage();
    // Load the saved plan once on mount (localStorage only exists in the browser, so it can't be read during render).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (s) setPlan(store.load(s));
    const onStorage = (e: StorageEvent) => {
      if (e.key === store.STORAGE_KEY && s) setPlan(store.load(s));
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);

  const apply = useCallback((fn: (p: Plan) => Plan) => {
    setPlan((prev) => {
      const next = fn(prev);
      if (next !== prev) {
        const s = browserStorage();
        if (s) store.save(s, next);
      }
      return next;
    });
  }, []);

  const totals = useMemo(() => store.totals(plan), [plan]);

  return {
    plan,
    totals,
    track: useCallback(
      (program: Program, value: number, zip: string, checklist: string[] = []) =>
        apply((p) => store.track(p, program, value, zip, checklist)),
      [apply],
    ),
    untrack: useCallback((program_id: string, zip: string) => apply((p) => store.untrack(p, program_id, zip)), [apply]),
    setStatus: useCallback(
      (program_id: string, zip: string, status: PlanStatus) => apply((p) => store.setStatus(p, program_id, zip, status)),
      [apply],
    ),
    setContractor: useCallback(
      (program_id: string, zip: string, contractor: { name: string; phone: string }) =>
        apply((p) => store.setContractor(p, program_id, zip, contractor)),
      [apply],
    ),
    setNextDate: useCallback(
      (program_id: string, zip: string, nextDate: string | null) => apply((p) => store.setNextDate(p, program_id, zip, nextDate)),
      [apply],
    ),
    toggleDoc: useCallback(
      (program_id: string, zip: string, label: string) => apply((p) => store.toggleDoc(p, program_id, zip, label)),
      [apply],
    ),
  };
}
