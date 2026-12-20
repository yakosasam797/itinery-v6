/**
 * Chart paints are CSS custom properties, not resolved colours: the default SVG renderer
 * writes them into presentation attributes (fill="var(--pt-color-chart-1)"), so light/dark
 * theme changes repaint without rebuilding a chart definition.
 */
export const CHART_COLORS = [
  "var(--pt-color-chart-1)",
  "var(--pt-color-chart-2)",
  "var(--pt-color-chart-3)",
  "var(--pt-color-chart-4)",
  "var(--pt-color-chart-5)",
  "var(--pt-color-chart-6)",
  "var(--pt-color-chart-7)",
  "var(--pt-color-chart-8)",
] as const;

export const CHART_OTHER_COLOR = "var(--pt-color-chart-other)";

/** Most series a categorical chart shows before the rest must be folded or split into small multiples. */
export const MAX_SERIES = CHART_COLORS.length;

/** Colour for the nth series (0-based). Order is the colour-blind safety mechanism: never cycle. */
export function seriesColor(index: number): string {
  return CHART_COLORS[Math.min(index, CHART_COLORS.length - 1)]!;
}

/** Shared scene theme: muted ink for guides, token grid, the Paryatech palette. */
export const CHART_THEME = {
  foreground: "var(--pt-color-text-secondary)",
  muted: "var(--pt-color-chart-label)",
  grid: "var(--pt-color-chart-grid)",
  background: "transparent",
  palette: CHART_COLORS,
} as const;

export const GRID_STYLE = { stroke: "var(--pt-color-chart-grid)", strokeOpacity: 1, strokeWidth: 1 } as const;
export const AXIS_LINE_STYLE = { stroke: "var(--pt-color-chart-axis)", strokeOpacity: 1, strokeWidth: 1 } as const;
export const FOCUS_RING = { radius: 4.5, fill: "var(--pt-color-bg-surface)", strokeWidth: 2 } as const;

/** Tick label typography: Public Sans (inherited) 12px, full-strength muted ink (the library default is translucent). */
export const TICK_LABELS = { fontSize: 12, fontWeight: 400, opacity: 1 } as const;

/** Period axis labels: same type, thinned with a readable gap and the first/last label kept. */
export const PERIOD_TICK_LABELS = { ...TICK_LABELS, thin: { minGap: 14, priority: "ends" } } as const;

/** Target value-axis tick counts per plot height (the scale may nice to one more or less). */
export const Y_TICKS = { sm: 3, md: 4, lg: 5 } as const;

const ORDINAL = [
  "var(--pt-color-chart-ordinal-1)",
  "var(--pt-color-chart-ordinal-2)",
  "var(--pt-color-chart-ordinal-3)",
  "var(--pt-color-chart-ordinal-4)",
  "var(--pt-color-chart-ordinal-5)",
] as const;

/** Most steps an ordinal (one-hue) ramp can show. */
export const MAX_ORDINAL = ORDINAL.length;

/** n ordinal steps spread evenly over the 5-step ramp (first = lightest/least, last = strongest/most). */
export function ordinalColors(count: number): string[] {
  if (count <= 1) return [ORDINAL[2]];
  const n = Math.min(count, ORDINAL.length);
  return Array.from({ length: n }, (_, i) => ORDINAL[Math.round((i * (ORDINAL.length - 1)) / (n - 1))]!);
}

/** Series colours for a colour scheme: categorical slots in order, or the ordinal ramp. */
export function schemeColors(scheme: "categorical" | "ordinal", count: number): string[] {
  return scheme === "ordinal" ? ordinalColors(count) : Array.from({ length: count }, (_, i) => seriesColor(i));
}
