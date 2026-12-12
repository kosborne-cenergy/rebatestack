// Lane D: gap-fill stage (stub). Later: fill missing levels (e.g. a county with no program read yet)
// from the index or one restricted search. Today it returns the programs unchanged and emits the stage
// so the trace shows it ran.
import type { Program, RunEvent } from "./types";

export async function gapfill(programs: Program[], emit: (e: RunEvent) => void = () => {}): Promise<Program[]> {
  const t0 = Date.now();
  emit({ type: "stage_start", stage: "gapfill", label: "Checking for missing levels", t: t0 });
  emit({ type: "stage_done", stage: "gapfill", label: "No gaps filled (stub)", count: 0, ms: Date.now() - t0, t: Date.now() });
  return programs;
}
