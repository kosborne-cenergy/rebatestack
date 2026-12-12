// Program status pills: Open · Excluded / conflict · Closed / ended · New · Re-checked live ✓ (+ waitlisted, unknown).
import { colors, font } from "./tokens";

export type StatusKey = "open" | "excluded" | "closed" | "new" | "rechecked" | "waitlisted" | "unknown";

const STATUS: Record<StatusKey, { label: string; ink: string; bg: string; icon: string }> = {
  open: { label: "Open", ink: colors.ok, bg: colors.okBg, icon: "M3.5 8.5l3 3 6-7" }, // check
  excluded: { label: "Excluded / conflict", ink: colors.warn, bg: colors.warnBg, icon: "M4 4l8 8M12 4l-8 8" },
  closed: { label: "Closed / ended", ink: colors.bad, bg: colors.badBg, icon: "M3 8h10" },
  new: { label: "New", ink: colors.info, bg: colors.infoBg, icon: "M8 2v12M2 8h12M3.8 3.8l8.4 8.4M12.2 3.8l-8.4 8.4" }, // sparkle
  rechecked: { label: "Re-checked live ✓", ink: colors.ok, bg: colors.card, icon: "M13 8a5 5 0 11-1.5-3.5M13 2.5v3h-3" }, // refresh
  waitlisted: { label: "Waitlisted", ink: colors.warn, bg: colors.warnBg, icon: "M8 4v4l2.5 2M8 14A6 6 0 108 2a6 6 0 000 12z" }, // clock
  unknown: { label: "Status unknown", ink: colors.muted, bg: colors.mutedBg, icon: "M6 6a2 2 0 113 1.7c-.7.4-1 .9-1 1.6M8 12v.2" }, // ?
};

export function StatusBadge({ status, label, size = "md" }: { status: StatusKey; label?: string; size?: "sm" | "md" }) {
  const s = STATUS[status];
  const fs = size === "sm" ? 12 : 14;
  return (
    <span
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 5,
        padding: size === "sm" ? "1px 8px" : "3px 10px",
        borderRadius: 999,
        background: s.bg,
        color: s.ink,
        border: `1.5px solid ${status === "rechecked" ? s.ink : "transparent"}`,
        font: `700 ${fs}px/1.4 ${font}`,
        whiteSpace: "nowrap",
        verticalAlign: "middle",
      }}
    >
      {status !== "rechecked" && (
        <svg width={fs} height={fs} viewBox="0 0 16 16" aria-hidden="true">
          <path d={s.icon} fill="none" stroke={s.ink} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
      {label ?? s.label}
    </span>
  );
}

/** Map a Program.status / Excluded.reason onto a badge key. */
export function statusFor(x: string): StatusKey {
  if (x === "open") return "open";
  if (x === "closed") return "closed";
  if (x === "waitlisted") return "waitlisted";
  if (x === "conflict" || x === "ineligible" || x === "no_verified_amount") return "excluded";
  return "unknown";
}
