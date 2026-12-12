"use client";
import type { AnalysisState } from "@/lib/ui/analysisReducer";

const MODE_LABEL: Record<string, string> = { hybrid: "Index + live re-check", index: "Index only", live: "Live" };
const STEP_DOWN: Record<string, string> = {
  run_cap: "stepped down: this run hit its credit cap",
  daily_cap: "stepped down: today's credit cap reached",
  offline: "stepped down: offline",
};

export function TraceRail({ state }: { state: AnalysisState }) {
  const { stages, meter, notices, status, firstReportMs } = state;
  return (
    <aside className="rail" aria-label="What we checked">
      <h2>What we checked</h2>
      {status === "idle" && <p className="subline" style={{ margin: 0 }}>Enter a ZIP and press Show my rebates. Each step appears here as it runs.</p>}
      {status === "running" && stages.length === 0 && (
        <div className="stage">
          <span className="spin" aria-hidden="true" />
          <div>
            <div className="l">Connecting to official sources…</div>
            <div className="m">Starting the run</div>
          </div>
        </div>
      )}
      <div role="list">
        {stages.map((s) => (
          <div className="stage" role="listitem" key={s.stage}>
            {s.status === "done" ? (
              <span className="ico done" aria-label="done">✓</span>
            ) : (
              <span className="spin" role="img" aria-label="running" />
            )}
            <div>
              <div className="l">{s.label || s.stage}</div>
              <div className="m">
                {s.status === "done" ? "Done" : "Running…"}
                {s.count !== undefined && ` · ${s.count} found`}
                {s.failed ? ` · ${s.failed} failed` : ""}
                {s.ms !== undefined && ` · ${s.ms} ms`}
              </div>
              {s.urls.length > 0 && (
                <div className="hosts">
                  {s.urls.map((u, i) => (
                    <a
                      key={`${u.url}-${i}`}
                      className={`host ${u.ok ? "ok" : "no"}`}
                      href={u.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      title={`${u.ok ? "Read OK" : "Could not read"}: ${u.url}`}
                    >
                      {u.ok ? "✓ " : "✕ "}
                      {u.host.replace(/^www\./, "")}
                    </a>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
      {firstReportMs !== null && <p className="meter">First answer in {(firstReportMs / 1000).toFixed(1)} s</p>}
      {meter && (
        <p className="meter">
          Mode: {MODE_LABEL[meter.mode] ?? meter.mode}
          {meter.stepped_down_reason ? ` (${STEP_DOWN[meter.stepped_down_reason]})` : ""} · {meter.run_credits} credits this run ·{" "}
          {meter.today_credits} of {meter.daily_cap} today
        </p>
      )}
      {notices.map((n, i) => (
        <p className="note" key={i}>
          Note: {n.replace(/^note:\s*/i, "")}
        </p>
      ))}
    </aside>
  );
}
