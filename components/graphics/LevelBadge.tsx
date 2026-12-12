// Small pill naming who pays: Federal · State · CPUC · County · City · Utility · Air district (lib/types.ts AgencyLevel).
// Generic icons only (no agency or utility logos).
import type { AgencyLevel } from "@/lib/types";
import { font, levelColors } from "./tokens";

export type LevelKey = AgencyLevel | "utility_air";

export const LEVEL_LABEL: Record<LevelKey, string> = {
  federal: "Federal",
  state: "State",
  regulator: "CPUC",
  program_administrator: "Program admin",
  county: "County",
  city: "City",
  utility: "Utility",
  cca: "Clean power (CCA)",
  air_district: "Air district",
  utility_air: "Utility & air district",
};

// 16x16 stroke icons.
const ICON: Record<LevelKey, string> = {
  federal: "M8 1.8l1.8 3.9 4.2.4-3.2 2.8 1 4.1L8 10.8 4.2 13l1-4.1L2 6.1l4.2-.4z", // star
  state: "M8 1.5c-2.6 0-4.5 2-4.5 4.5C3.5 9.5 8 14.5 8 14.5s4.5-5 4.5-8.5c0-2.5-1.9-4.5-4.5-4.5zm0 6.3a1.8 1.8 0 110-3.6 1.8 1.8 0 010 3.6z", // pin
  regulator: "M8 2v11M4 13.5h8M3 4.5h10M3 4.5L1.5 8.5a1.8 1.8 0 003 0zM13 4.5l-1.5 4a1.8 1.8 0 003 0z", // scales
  program_administrator: "M5 2.5h6M4 3.5h8v10H4zM6 7h4M6 9.5h4", // clipboard
  county: "M2 6l6-3.5L14 6M3 6.5v6M6 6.5v6M10 6.5v6M13 6.5v6M1.5 13.5h13", // columns
  city: "M2 14V7h4v7M6 14V3h5v11M11 14V8h3v6M1.5 14h13", // skyline
  utility: "M9 1.5L3.5 9H8l-1 5.5L12.5 7H8z", // bolt
  cca: "M3 13c0-6 4-9.5 10-10-0.5 6-4 10-10 10zM3 13l5-5", // leaf
  air_district: "M2 5.5h8a2 2 0 10-2-2M2 8.5h11a2 2 0 11-2 2M2 11.5h5", // wind
  utility_air: "M9 1.5L3.5 9H8l-1 5.5L12.5 7H8z",
};

export function LevelIcon({ level, size = 14, color = "currentColor" }: { level: LevelKey; size?: number; color?: string }) {
  const filled = level === "federal" || level === "utility" || level === "utility_air" || level === "state";
  return (
    <svg width={size} height={size} viewBox="0 0 16 16" aria-hidden="true" style={{ flex: "none" }}>
      <path
        d={ICON[level]}
        fill={filled ? color : "none"}
        fillRule="evenodd"
        stroke={color}
        strokeWidth={filled ? 0.8 : 1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LevelBadge({ level, label, size = "md" }: { level: LevelKey; label?: string; size?: "sm" | "md" }) {
  const c = levelColors[level] ?? levelColors.utility;
  const fs = size === "sm" ? 12 : 14;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: size === "sm" ? "1px 8px" : "3px 10px",
        borderRadius: 999,
        background: c.fill,
        color: c.ink,
        font: `700 ${fs}px/1.4 ${font}`,
        whiteSpace: "nowrap",
        verticalAlign: "middle",
      }}
    >
      <LevelIcon level={level} size={fs} color={c.ink} />
      {label ?? LEVEL_LABEL[level]}
    </span>
  );
}
