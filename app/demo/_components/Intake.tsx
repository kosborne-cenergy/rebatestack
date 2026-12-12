"use client";
import type { Goal, PropertyType, RunInput, Tier } from "@/lib/types";
import type { AnalysisMode } from "@/lib/ui/useAnalysis";

export const SAMPLES: { label: string; zip: string }[] = [
  { label: "Anaheim heat pump", zip: "92805" },
  { label: "Irvine heat pump", zip: "92618" },
];

const GOALS: [Goal, string][] = [
  ["heat_pump", "Heat pump (replace gas furnace + AC)"],
  ["ev", "EV charging"],
  ["solar_battery", "Solar + battery"],
];
const PROPS: [PropertyType, string][] = [
  ["single_family", "Single-family home"],
  ["multifamily", "Rental / multifamily"],
];
const TIERS: [Tier, string][] = [
  ["standard", "Standard"],
  ["income_qualified", "Income-qualified"],
];

export function Intake(props: {
  input: RunInput;
  mode: AnalysisMode;
  running: boolean;
  onChange: (next: RunInput) => void;
  onMode: (m: AnalysisMode) => void;
  onRun: (input?: RunInput) => void;
}) {
  const { input, mode, running, onChange, onMode, onRun } = props;
  const zipOk = /^\d{5}$/.test(input.zip);
  return (
    <form
      className="intake"
      onSubmit={(e) => {
        e.preventDefault();
        if (zipOk) onRun();
      }}
    >
      <div className="row">
        <div>
          <label htmlFor="rs-zip">ZIP code</label>
          <input
            id="rs-zip"
            type="text"
            inputMode="numeric"
            maxLength={5}
            value={input.zip}
            aria-invalid={!zipOk}
            onChange={(e) => onChange({ ...input, zip: e.target.value.replace(/\D/g, "").slice(0, 5) })}
          />
        </div>
        <div>
          <span className="lbl">Who you are</span>
          <div className="fixed">Property owner</div>
        </div>
        <div>
          <label htmlFor="rs-prop">Property type</label>
          <select id="rs-prop" value={input.property_type} onChange={(e) => onChange({ ...input, property_type: e.target.value as PropertyType })}>
            {PROPS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="rs-goal">What you want to upgrade</label>
          <select id="rs-goal" value={input.goal} onChange={(e) => onChange({ ...input, goal: e.target.value as Goal })}>
            {GOALS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="rs-tier">Tier</label>
          <select id="rs-tier" value={input.tier} onChange={(e) => onChange({ ...input, tier: e.target.value as Tier })}>
            {TIERS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
          </select>
        </div>
        <button className="pri go" type="submit" disabled={!zipOk}>
          {running ? "Checking…" : "Show my rebates"}
        </button>
      </div>
      <div className="samples">
        <span>Try:</span>
        {SAMPLES.map((s) => (
          <button
            key={s.zip}
            type="button"
            onClick={() => {
              const next = { ...input, zip: s.zip, goal: "heat_pump" as Goal };
              onChange(next);
              onRun(next);
            }}
          >
            {s.label} · {s.zip}
          </button>
        ))}
        <span style={{ marginLeft: "auto" }} id="rs-modeL">Sources:</span>
        <div className="seg" role="group" aria-labelledby="rs-modeL">
          <button type="button" aria-pressed={mode === "hybrid"} onClick={() => onMode("hybrid")}>
            Live
          </button>
          <button type="button" aria-pressed={mode === "cached"} onClick={() => onMode("cached")}>
            Cached
          </button>
        </div>
      </div>
    </form>
  );
}
