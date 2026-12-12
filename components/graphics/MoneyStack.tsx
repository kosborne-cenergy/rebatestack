// Hero "money stack": the report total split by level of government (Report.by_level).
// Only verified, stackable dollars are in by_level (Lane D computes it); this file does no arithmetic beyond layout.
import type { Report } from "@/lib/types";
import { LevelIcon, LEVEL_LABEL } from "./LevelBadge";
import { colors, font, levelColors } from "./tokens";

type ByLevel = Report["by_level"];
type Bucket = keyof ByLevel;

// Top of the stack = closest to home.
const ORDER: Bucket[] = ["city", "county", "utility_air", "state", "federal"];
const money = (n: number) => n.toLocaleString("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 });

export function MoneyStack({
  by_level,
  total,
  height = 220,
  title = "Your money stack",
}: {
  by_level: ByLevel;
  total?: number;
  height?: number;
  title?: string;
}) {
  const sum = total ?? ORDER.reduce((a, k) => a + (by_level[k]?.total ?? 0), 0);
  const minH = 30;
  const paid = ORDER.filter((k) => (by_level[k]?.total ?? 0) > 0);
  // Paid blocks share the height by amount; $0 rows get a thin fixed slot.
  const free = Math.max(height - (ORDER.length - paid.length) * minH, paid.length * minH);
  const h = (k: Bucket) => {
    const v = by_level[k]?.total ?? 0;
    if (v <= 0 || sum <= 0) return minH;
    return Math.max(minH, Math.round((v / sum) * free));
  };

  return (
    <figure
      aria-label={`${title}: ${money(sum)} total`}
      style={{ margin: 0, fontFamily: font, color: colors.ink, background: colors.card, border: `1px solid ${colors.line}`, borderRadius: 18, padding: 18 }}
    >
      <figcaption style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", gap: 12, marginBottom: 12 }}>
        <span style={{ fontWeight: 800, fontSize: 18 }}>{title}</span>
        <span style={{ fontWeight: 800, fontSize: 30, color: colors.ok }}>{money(sum)}</span>
      </figcaption>
      <div role="list">
        {ORDER.map((k, i) => {
          const b = by_level[k] ?? { total: 0, checked: false };
          const c = levelColors[k];
          const has = b.total > 0;
          const last = i === ORDER.length - 1;
          return (
            <div role="listitem" key={k} style={{ display: "grid", gridTemplateColumns: "minmax(90px, 140px) 1fr", alignItems: "stretch", gap: 14 }}>
              <div
                aria-hidden="true"
                style={{
                  height: h(k),
                  background: has ? c.fill : "transparent",
                  border: has ? "none" : `2px dashed ${colors.line}`,
                  borderRadius: 10,
                  marginBottom: last ? 0 : 3,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  boxSizing: "border-box",
                }}
              >
                {has && <LevelIcon level={k} size={16} color={c.ink} />}
              </div>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, borderBottom: last ? "none" : `1px solid ${colors.panel}` }}>
                <span style={{ fontWeight: 700, fontSize: 15, color: has ? colors.ink : colors.soft }}>{LEVEL_LABEL[k]}</span>
                <span style={{ fontWeight: 800, fontSize: 16, color: has ? colors.ink : colors.muted, whiteSpace: "nowrap" }}>
                  {has ? money(b.total) : b.checked ? "$0 (checked)" : "not checked"}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </figure>
  );
}
