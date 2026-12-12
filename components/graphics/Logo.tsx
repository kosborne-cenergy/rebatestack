// RebateStack mark: three stacked rebate "bars" under a house roof. Generic shapes only, no agency marks.
import { colors, font } from "./tokens";

export function LogoMark({ size = 32, title = "RebateStack" }: { size?: number; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" role="img" aria-label={title}>
      <rect width="64" height="64" rx="14" fill={colors.hero} />
      <path d="M12 28 L32 12 L52 28" fill="none" stroke={colors.ink} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="18" y="31" width="28" height="7" rx="3.5" fill={colors.card} />
      <rect x="18" y="40.5" width="28" height="7" rx="3.5" fill={colors.sky} />
      <rect x="18" y="50" width="28" height="7" rx="3.5" fill={colors.ink} />
    </svg>
  );
}

export function Wordmark({ height = 36, tagline = false }: { height?: number; tagline?: boolean }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: height * 0.3, fontFamily: font, color: colors.ink, lineHeight: 1 }}>
      <LogoMark size={height} />
      <span style={{ display: "inline-flex", flexDirection: "column" }}>
        <span style={{ fontWeight: 800, fontSize: height * 0.62, letterSpacing: "-0.01em" }}>
          Rebate<span style={{ color: colors.info }}>Stack</span>
        </span>
        {tagline && <span style={{ fontWeight: 600, fontSize: height * 0.3, color: colors.soft }}>California rebates, checked today</span>}
      </span>
    </span>
  );
}
