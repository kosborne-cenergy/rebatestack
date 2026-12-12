// Lane A. GET /api/analyze?zip=92805&goal=heat_pump&applicant=property_owner&property_type=single_family&tier=standard&mode=cached
// Streams the hybrid run (lib/pipeline.ts): route -> index -> stack -> report(final=false) -> recheck + news -> report(final=true).
// Lanes plug in by swapping one function in lib/pipeline.ts defaultDeps; this handler does not change.
import { sseResponse } from "@/lib/events";
import { recorder, replay } from "@/lib/cache";
import { runHybrid, defaultDeps } from "@/lib/pipeline";
import type { RunInput } from "@/lib/types";

// Next 16 (cacheComponents): no `runtime` / `dynamic` exports. Route handlers that read the request are dynamic, on Node, by default.
// maxDuration is still a supported route segment option under cacheComponents; Vercel reads it from the build output.
export const maxDuration = 60;

function parseInput(u: URL): RunInput | string {
  const zip = u.searchParams.get("zip") ?? "";
  if (!/^\d{5}$/.test(zip)) return "Enter a 5-digit ZIP code.";
  const n = Number(zip);
  if (n < 90001 || n > 96162) return "California only for now.";
  // Residential only for Build Day: property owners of homes and rental / multifamily buildings.
  if ((u.searchParams.get("applicant") ?? "property_owner") !== "property_owner" || u.searchParams.get("property_type") === "commercial")
    return "Residential only for now: homes and rental or multifamily buildings.";
  return {
    zip,
    goal: (u.searchParams.get("goal") ?? "heat_pump") as RunInput["goal"],
    applicant: (u.searchParams.get("applicant") ?? "property_owner") as RunInput["applicant"],
    property_type: (u.searchParams.get("property_type") ?? "single_family") as RunInput["property_type"],
    tier: (u.searchParams.get("tier") ?? "standard") as RunInput["tier"],
  };
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const input = parseInput(url);
  const mode = url.searchParams.get("mode") ?? process.env.RUN_MODE ?? "hybrid";
  return sseResponse(async (rawEmit) => {
    const t = () => Date.now();
    if (typeof input === "string") {
      rawEmit({ type: "error", message: input, t: t() });
      return;
    }
    // Cached demo mode: replay a recorded run (fixtures/runs/<zip>.jsonl). Falls through to the normal run if none exists.
    if (mode === "cached" && (await replay(input.zip, rawEmit))) return;
    // RECORD_RUNS=1 saves this run so it can be replayed offline.
    const rec = process.env.RECORD_RUNS === "1" ? recorder(input.zip, rawEmit) : null;
    const emit = rec ? rec.emit : rawEmit;
    try {
      await runHybrid(input, emit, defaultDeps);
    } finally {
      rec?.save();
    }
  });
}
