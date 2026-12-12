// Lane F design tokens. Values match Lane E's /demo palette (app/demo/_components/DemoStyles.tsx, `.rs` vars)
// so graphics and UI read as one system. Change colors here, not inside components.
export const colors = {
  bg: "#fffaf3",
  ink: "#3a2116",
  soft: "#6b4a38",
  hero: "#ff8a4c",
  heroLight: "#ffb25c",
  sky: "#ffe7b0",
  card: "#ffffff",
  line: "#f1dccb",
  panel: "#fff0e1",
  ok: "#0b6b42",
  okBg: "#e3f6ec",
  warn: "#7a4f00",
  warnBg: "#fff2d1",
  bad: "#a3271b",
  badBg: "#fde5e2",
  info: "#8a3d12",
  infoBg: "#ffe4d1",
  muted: "#7d6a5f",
  mutedBg: "#f3ece6",
} as const;

export const font = 'Nunito, "Trebuchet MS", system-ui, sans-serif';

// One color per government level. Ordered bottom-to-top in the money stack (biggest-tent last).
// Each pair passes WCAG AA for the label text on its fill.
export const levelColors = {
  federal: { fill: "#3d5a80", ink: "#ffffff", soft: "#e4ebf3" },
  state: { fill: "#2a7f62", ink: "#ffffff", soft: "#e1f2ea" },
  regulator: { fill: "#6a4c93", ink: "#ffffff", soft: "#ece6f5" }, // CPUC
  program_administrator: { fill: "#8a5a9e", ink: "#ffffff", soft: "#f1e7f5" },
  county: { fill: "#b5651d", ink: "#ffffff", soft: "#f8e9da" },
  city: { fill: "#c8442b", ink: "#ffffff", soft: "#fbe3dd" },
  utility: { fill: "#e0701f", ink: "#3a2116", soft: "#ffe8d4" },
  cca: { fill: "#d99a1e", ink: "#3a2116", soft: "#fff1d1" },
  air_district: { fill: "#3f8fa6", ink: "#ffffff", soft: "#dff0f4" },
  utility_air: { fill: "#e0701f", ink: "#3a2116", soft: "#ffe8d4" }, // Report.by_level bucket
} as const;
