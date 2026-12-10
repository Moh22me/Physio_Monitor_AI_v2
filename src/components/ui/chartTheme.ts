/** Shared Recharts styling so every chart in the app looks the same. */
export const CHART_COLORS = {
  normal: "#34D399",
  abnormal: "#F2586C",
  pink: "#E4698A",
  purple: "#8B9DF2",
  cyan: "#2ED9C3",
  electric: "#4A90F0",
  teal: "#23C9A4",
  amber: "#EAB04D",
  grid: "var(--chart-grid)",
  axis: "var(--color-muted)",
} as const;

export const CHART_TOOLTIP = {
  backgroundColor: "var(--chart-tooltip-bg)",
  border: "1px solid rgba(46,217,195,0.26)",
  borderRadius: 10,
  boxShadow: "0 18px 40px -22px rgba(0,0,0,0.85)",
  color: "var(--color-ink)",
  fontSize: 12,
  padding: "8px 10px",
};

export const CHART_GRID = CHART_COLORS.grid;
export const CHART_AXIS = { fill: CHART_COLORS.axis, fontSize: 10.5, letterSpacing: 0.2 };
export const CHART_LEGEND = { fontSize: 11.5, color: CHART_COLORS.axis };

/** Cursor highlight behind a hovered bar. */
export const CHART_CURSOR = { fill: "rgba(46,217,195,0.07)" };
