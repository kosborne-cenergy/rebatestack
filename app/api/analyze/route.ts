// Lane A. GET /api/analyze?zip=92805&goal=heat_pump&applicant=property_owner&property_type=single_family&tier=standard&mode=cached
// Today: streams the hybrid-flow trace with the sample report (fixtures/sample-report.json).
// Integration (1:20): replace the MOCK block with route -> index -> stack -> report(final=false) -> recheck + news -> report(final=true).
import { sseResponse, sleep } from "@/lib/events";
import type { Report, RunInput, TraceStage } from "@/lib/types";
import sampleAnaheim from "@/fixtures/sample-report.json";
import sampleIrvine from "@/fixtures/sample-report-92618.json";

// Until integration: 92618 gets the Irvine sample, every other ZIP the Anaheim one (marked sample: true).
const sampleFor = (zip: string) => (zip === "92618" ? sampleIrvine : sampleAnaheim) as unknown as Report;

// Next 16 (cacheComponents): no `runtime` / `dynamic` exports. Route handlers that read the request are dynamic, on Node, by default.

function parseInput(u: URL): RunInput | string {
  const zip = u.searchParams.get("zip") ?? "";
  if (!/^\d{5}$/.test(zip)) return "Enter a 5-digit ZIP code.";
  const n = Number(zip);
  if (n < 90001 || n > 96162) return "California only for now.";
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
  return sseResponse(async (emit) => {
    const t = () => Date.now();
    if (typeof input === "string") {
      emit({ type: "error", message: input, t: t() });
      return;
    }
    // ---- MOCK (replace at integration) ----
    const report = { ...sampleFor(input.zip), input };
    const step = async (stage: TraceStage, label: string, ms: number, count?: number) => {
      emit({ type: "stage_start", stage, label, t: t() });
      await sleep(ms);
      emit({ type: "stage_done", stage, label, count, ms, t: t() });
    };
    await step("route", `Finding who serves ${input.zip}`, 250, report.jurisdiction.length);
    await step("index", "Matching programs in the California index", 300, report.stack.length + report.excluded.length);
    await step("stack", "Stacking open programs", 150, report.stack.length);
    emit({ type: "report", report, final: false, t: t() });
    emit({ type: "stage_start", stage: "recheck", label: "Re-checking matched programs live on their official pages", t: t() });
    for (const s of report.stack) {
      const src = s.program.evidence[0]?.url;
      if (src) {
        await sleep(400);
        emit({ type: "url", stage: "recheck", url: src, ok: true, t: t() });
      }
    }
    emit({ type: "stage_done", stage: "recheck", label: "Re-check complete", count: report.stack.length, ms: 400 * report.stack.length, t: t() });
    await step("news", "Searching announcements from your sources", 500, report.new_for_you.length);
    if (report.meter) emit({ type: "meter", meter: report.meter, t: t() });
    emit({ type: "report", report, final: true, t: t() });
    // ---- END MOCK ----
  });
}
