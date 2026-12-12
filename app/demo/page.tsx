"use client";
// Fallback demo screen (Lane E support). Lily's "/" stays the primary page; this route ports her
// prototype's look (PR #16) and wires it to the real /api/analyze stream through the merged lib/ui helpers.
import { useEffect, useState } from "react";
import type { RunInput } from "@/lib/types";
import { useAnalysis, type AnalysisMode } from "@/lib/ui/useAnalysis";
import { usePlan } from "@/lib/ui/usePlan";
import { DemoStyles } from "./_components/DemoStyles";
import { Intake } from "./_components/Intake";
import { TraceRail } from "./_components/TraceRail";
import { Wordmark, MoneyStack } from "@/components/graphics";
import { ApprovalCadence, Footer, Hero, NewForYou, Traps, WhoServes, YourMoney, YourPlan } from "./_components/Verdict";
import { PlanDrawer } from "./_components/PlanDrawer";
import { Applications, ApplicationsHead } from "./_components/Applications";
import { ContractorHead, ContractorView } from "./_components/ContractorView";

type View = "find" | "applications" | "contractor";
const VIEWS: [View, string][] = [
  ["find", "Find rebates"],
  ["applications", "My applications"],
  ["contractor", "Contractor portal"],
];

const DEFAULT_INPUT: RunInput = {
  zip: "92805",
  goal: "heat_pump",
  applicant: "property_owner",
  property_type: "single_family",
  tier: "standard",
};

const NEIGHBOR: Record<string, string> = { "92805": "92618", "92618": "92805" };

export default function DemoPage() {
  const [input, setInput] = useState<RunInput>(DEFAULT_INPUT);
  const [mode, setMode] = useState<AnalysisMode>("hybrid");
  const [drawer, setDrawer] = useState(false);
  const { state, run } = useAnalysis();
  const { plan, totals, track, untrack, setStatus, toggleDoc } = usePlan();
  const [view, setView] = useState<View>("find");
  // Tabs follow the URL hash (#applications, #contractor) like Lily's prototype.
  useEffect(() => {
    const sync = () => {
      const h = window.location.hash.slice(1);
      setView(h === "applications" || h === "contractor" ? h : "find");
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const openView = (v: View) => {
    window.history.pushState(null, "", v === "find" ? window.location.pathname : `#${v}`);
    setView(v);
  };

  const [ranMode, setRanMode] = useState<AnalysisMode>(mode);
  const go = (next: RunInput = input, m: AnalysisMode = mode) => {
    setRanMode(m);
    run(next, { mode: m });
  };
  const report = state.report;
  const running = state.status === "running";
  // Input problems the API rejects (bad ZIP, outside California, not residential) are not connection failures:
  // show them under the ZIP field, and keep the "Try Cached mode" card for real live/connection errors only.
  const inputError =
    state.status === "error" && !report && /^(Enter a 5-digit ZIP|California only|Residential only)/.test(state.error ?? "") ? state.error : null;
  const neighbor = report ? NEIGHBOR[report.input.zip] : undefined;

  return (
    <div className="rs">
      <DemoStyles />
      <header>
        <nav>
          <div className="wrap">
            <Wordmark height={34} />
            {VIEWS.map(([v, label]) => (
              <a
                key={v}
                className="tab"
                href={v === "find" ? "#" : `#${v}`}
                aria-current={view === v ? "page" : undefined}
                onClick={(e) => {
                  e.preventDefault();
                  openView(v);
                }}
              >
                {label}
                {v === "applications" && plan.items.length > 0 && <span className="dot">{plan.items.length}</span>}
              </a>
            ))}
            <button type="button" className="pill" onClick={() => setDrawer((d) => !d)} aria-expanded={drawer}>
              My plan{plan.items.length ? ` (${plan.items.length})` : ""}
            </button>
          </div>
        </nav>
        {view === "applications" && (
          <div className="band">
            <ApplicationsHead plan={plan} />
          </div>
        )}
        {view === "contractor" && (
          <div className="band">
            <ContractorHead report={report} />
          </div>
        )}
        <div className="band" hidden={view !== "find"}>
          <div className="wrap">
            <h1>Find home rebates for your ZIP</h1>
            <p className="lede">
              California cities, counties, utilities, air districts and the state each pay part of the cost of a cleaner upgrade. Tell us where and
              what, and we&apos;ll show what stacks, what doesn&apos;t, and the official page behind every dollar.
            </p>
            <Intake input={input} mode={mode} running={running} onChange={setInput} onMode={setMode} onRun={(next) => go(next ?? input)} inputError={inputError} />
          </div>
        </div>
      </header>

      {view === "applications" && (
        <main className="band">
          <div className="wrap">
            <Applications plan={plan} report={report} onStatus={setStatus} onDoc={toggleDoc} onFind={() => openView("find")} />
          </div>
        </main>
      )}
      {view === "contractor" && (
        <main className="band">
          <div className="wrap">
            <ContractorView plan={plan} report={report} onDoc={toggleDoc} onFind={() => openView("find")} />
          </div>
        </main>
      )}

      <main className="band" id="results" hidden={view !== "find"}>
        <div className="wrap layout">
          <TraceRail state={state} />
          <div className="stack">
            {state.status === "error" && !report && !inputError && (
              <section className="errcard" role="alert">
                <h2>We couldn&apos;t finish the live check</h2>
                <p>{state.error ?? "Something interrupted the run."} The recorded run still has every source and quote.</p>
                <div>
                  <button
                    type="button"
                    className="pri"
                    onClick={() => {
                      setMode("cached");
                      go(input, "cached");
                    }}
                  >
                    Try Cached mode
                  </button>
                </div>
              </section>
            )}

            {!report && state.status === "idle" && (
              <section className="ready">
                <h2>Ready when you are</h2>
                <p className="subline" style={{ margin: 0 }}>
                  Pick a sample above, or enter a ZIP and press Show my rebates. Cached mode replays a recorded run if the network is slow.
                </p>
              </section>
            )}

            {!report && running && (
              <section className="ready" aria-live="polite">
                <h2>Reading official pages for {input.zip}…</h2>
                <p className="subline" style={{ margin: 0 }}>
                  The first answer comes from the program index in a couple of seconds, then each page is re-checked live. Follow along on the left.
                </p>
              </section>
            )}

            {report && (
              <>
                <Hero report={report} final={state.reportFinal} recorded={ranMode === "cached"} />
                <MoneyStack by_level={report.by_level} total={report.total} />
                <WhoServes report={report} />
                <YourMoney
                  report={report}
                  isTracked={(id) => plan.items.some((p) => p.program_id === id && p.zip === report.input.zip)}
                  onTrack={(i) => {
                    const s = report.stack[i];
                    if (!s) return;
                    track(s.program, s.value, report.input.zip, report.checklist);
                    setDrawer(true);
                  }}
                />
                <Traps report={report} />
                <NewForYou report={report} />
                <YourPlan report={report} />
                <ApprovalCadence />
                {neighbor && (
                  <div>
                    <button
                      type="button"
                      className="pri go"
                      onClick={() => {
                        const next = { ...report.input, zip: neighbor };
                        setInput(next);
                        go(next);
                      }}
                    >
                      Try the neighbor: {neighbor === "92618" ? "Irvine 92618" : "Anaheim 92805"} →
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      <Footer report={report} mode={mode} onMode={setMode} />

      {drawer && (
        <PlanDrawer plan={plan} totals={totals} onClose={() => setDrawer(false)} onStatus={setStatus} onRemove={untrack} />
      )}
    </div>
  );
}
