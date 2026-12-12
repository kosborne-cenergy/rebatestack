// Lane A. Cached demo mode: record a live run's events, replay them later with the same timing.
// Server code only. Recordings live in fixtures/runs/<zip>.jsonl (one RunEvent per line, `t` relative ms).
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import type { RunEvent } from "./types";
import type { Emit } from "./events";
import { sleep } from "./events";

// Replays read the bundled recordings (traced into the /api/analyze function via outputFileTracingIncludes in next.config.ts).
const dir = () => path.resolve(process.cwd(), "fixtures", "runs");
const file = (zip: string) => path.join(dir(), `${zip}.jsonl`);
// New recordings: on Vercel only the OS temp dir is writable (and ephemeral), so RECORD_RUNS should stay unset there.
const recordDir = () => (process.env.VERCEL ? path.join(os.tmpdir(), "rebatestack-runs") : dir());

export function hasRecording(zip: string): boolean {
  return /^\d{5}$/.test(zip) && fs.existsSync(file(zip));
}

/** Wraps an emitter so every event is also saved; call `save()` when the run ends. */
export function recorder(zip: string, emit: Emit): { emit: Emit; save: () => void } {
  const start = Date.now();
  const lines: string[] = [];
  return {
    emit: (e) => {
      lines.push(JSON.stringify({ ...e, t: Date.now() - start }));
      emit(e);
    },
    // Never throws: a failed save must not turn a finished run into an error.
    save: () => {
      try {
        fs.mkdirSync(recordDir(), { recursive: true });
        fs.writeFileSync(path.join(recordDir(), `${zip}.jsonl`), lines.join("\n") + "\n", "utf8");
      } catch (err) {
        console.warn(`[cache] could not save recording for ${zip}: ${String(err)}`);
      }
    },
  };
}

/** Replays a recorded run with its original pacing (speed > 1 plays faster). Returns false if nothing is recorded. */
export async function replay(zip: string, emit: Emit, speed = 1): Promise<boolean> {
  if (!hasRecording(zip)) return false;
  const events = fs.readFileSync(file(zip), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l) as RunEvent);
  let last = 0;
  for (const e of events) {
    await sleep(Math.max(0, (e.t - last) / speed));
    last = e.t;
    emit({ ...e, t: Date.now() } as RunEvent);
  }
  return true;
}
