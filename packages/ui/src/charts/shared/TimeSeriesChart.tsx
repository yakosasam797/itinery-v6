import { useCallback, useMemo } from "react";
import type { HTMLAttributes } from "react";
import { areaY, defineChart, lineY } from "@tanstack/charts";
import { crosshair } from "@tanstack/charts/crosshair";
import { decorative } from "@tanstack/charts/mark/decorative";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { scalePoint } from "@tanstack/charts/scales/point";
import { tooltip } from "@tanstack/charts/tooltip";
import { Chart } from "@tanstack/react-charts/tooltip";
import { ChartFrame, ChartLegend, ChartTooltipBody, useChartTitle } from "./ChartFrame";
import type { ChartTableData } from "./ChartFrame";
import { chartWarn } from "./dev";
import {
  MASKED_CELL,
  formatChartTick,
  formatChartValue,
  formatPeriod,
  formatPeriodRange,
  formatPeriodTick,
  periodKind,
  sortedPeriods,
  spansYears,
} from "./format";
import { AXIS_LINE_STYLE, CHART_THEME, FOCUS_RING, GRID_STYLE, MAX_SERIES, PERIOD_TICK_LABELS, TICK_LABELS, Y_TICKS, seriesColor } from "./palette";
import type { ChartHeight, ChartSeries, ChartValueFormat } from "./types";

/** What a LineChart / AreaChart `onSelect` reports: the activated period and series id. */
export interface TimeSeriesSelection {
  /** The period as passed in the data: "YYYY-MM" or "YYYY-MM-DD". */
  x: string;
  seriesId: string;
}

/** Props shared by LineChart and AreaChart. */
export interface TimeSeriesChartProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children" | "onSelect"> {
  /** Series in legend order; the first takes --pt-color-chart-1. At most 8 — fold the rest or split the chart. */
  data: ChartSeries[];
  /** money → "₹4.2L" ticks / "₹4,20,100" values; number; percent (percentage points). */
  valueFormat: ChartValueFormat;
  /** ISO 4217 code for money. Default INR. */
  currency?: string;
  /** sm 160 · md 240 (default) · lg 320. Width always fills the container. */
  height?: ChartHeight;
  /** Legend above the plot. Default: shown for 2+ series (one series is named by the card title). */
  showLegend?: boolean;
  /** Accessible name and data-table caption. Defaults to the enclosing ChartCard title. */
  title?: string;
  /** Extra context for assistive tech (units, source). A value summary is generated automatically. */
  description?: string;
  /** Skeleton in the plot area. */
  loading?: boolean;
  /** Shown when no series has a value. Default "No data for this period". */
  emptyText?: string;
  /**
   * Experimental. Drill-down: called when a point is clicked or Enter/Space is pressed on the keyboard-focused point.
   * The plot shows a pointer cursor and the description says points can be activated.
   */
  onSelect?: (selection: TimeSeriesSelection) => void;
  /**
   * Experimental. Privacy screen ("hide amounts"): the shape stays, but value-axis labels, tooltip values,
   * the data table and the spoken summary carry no numbers.
   */
  maskValues?: boolean;
}

interface Row {
  id: string;
  series: string;
  seriesLabel: string;
  x: string;
  /** The series' own value (tooltips/table). */
  value: number | null;
  /** Painted interval: 0 → value, or the stacked band. */
  y1: number | null;
  y2: number | null;
}

interface InternalProps extends TimeSeriesChartProps {
  variant: "line" | "area";
  stacked?: boolean;
  componentName: string;
}

function periodHeader(periods: readonly string[]): string {
  const kinds = new Set(periods.map(periodKind));
  if (kinds.size === 1 && kinds.has("month")) return "Month";
  if (kinds.size === 1 && kinds.has("day")) return "Date";
  return "Period";
}

/** One-sentence value summary per series for aria-describedby: first → last, peak. Masked: the range only. */
function summarise(data: ChartSeries[], periods: string[], format: ChartValueFormat, currency?: string, masked = false): string {
  if (masked) {
    const names = data.length > 1 ? ` Series: ${data.map((s) => s.label).join(", ")}.` : "";
    return `${formatPeriodRange(periods)}, values hidden.${names}`;
  }
  const parts = data.map((s) => {
    const pts = s.points.filter((p): p is { x: string; y: number } => p.y != null).sort((a, b) => (a.x < b.x ? -1 : 1));
    if (pts.length === 0) return `${s.label}: no data`;
    const first = pts[0]!;
    const last = pts[pts.length - 1]!;
    const peak = pts.reduce((m, p) => (p.y > m.y ? p : m), first);
    const f = (v: number) => formatChartValue(v, format, currency);
    return `${s.label}: ${f(first.y)} in ${formatPeriod(first.x)} to ${f(last.y)} in ${formatPeriod(last.x)}, peak ${f(peak.y)} in ${formatPeriod(peak.x)}`;
  });
  return `${formatPeriodRange(periods)}. ${parts.join(". ")}.`;
}

export function TimeSeriesChart({
  variant,
  stacked = false,
  componentName,
  data: rawData,
  valueFormat,
  currency,
  height = "md",
  showLegend,
  title: titleProp,
  description: descriptionProp,
  loading,
  emptyText = "No data for this period",
  onSelect,
  maskValues = false,
  className,
  ...rest
}: InternalProps) {
  const { title, description: cardDescription, loading: cardLoading } = useChartTitle(titleProp, componentName);
  const description = descriptionProp ?? cardDescription;

  if (rawData.length > MAX_SERIES) {
    chartWarn(`${componentName} shows at most ${MAX_SERIES} series; fold the rest into "Other" or split the chart.`);
  }
  const data = rawData.slice(0, MAX_SERIES);

  const model = useMemo(() => {
    const periods = sortedPeriods(data.flatMap((s) => s.points.map((p) => p.x)));
    const multiYear = spansYears(periods);
    const running = new Map<string, number>();
    const rows: Row[] = [];
    for (const s of data) {
      const byX = new Map(s.points.map((p) => [p.x, p.y]));
      for (const x of periods) {
        if (!byX.has(x)) continue;
        const value = byX.get(x) ?? null;
        let y1: number | null = value == null ? null : 0;
        let y2: number | null = value;
        if (stacked && value != null) {
          const base = running.get(x) ?? 0;
          y1 = base;
          y2 = base + value;
          running.set(x, y2);
        }
        rows.push({ id: `${s.id}:${x}`, series: s.id, seriesLabel: s.label, x, value, y1, y2 });
      }
    }
    const painted = rows.flatMap((r) => (r.y2 == null ? [] : [r.y2, r.y1 ?? 0]));
    const empty = painted.length === 0;
    const lo = Math.min(0, ...painted);
    const hi = Math.max(0, ...painted);
    return { periods, multiYear, rows, empty, domain: [lo, hi > lo ? hi : lo + 1] as [number, number] };
  }, [data, stacked]);

  const definition = useMemo(() => {
    const { periods, multiYear, rows, domain } = model;
    const ids = data.map((s) => s.id);
    const colors = data.map((_, i) => seriesColor(i));
    const gradientId = (i: number) => `pt-area-${i}`;
    // Overlapping (non-stacked) areas: only the first series is filled so washes never mix;
    // later series are drawn as lines over it. Stacked bands are all filled.
    const areas =
      variant === "area"
        ? data.flatMap((s, i) =>
            stacked || i === 0
              ? [
                  decorative(
                    areaY(
                      rows.filter((r) => r.series === s.id),
                      {
                        id: `area-${s.id}`,
                        x: "x",
                        y1: "y1",
                        y2: "y2",
                        fill: stacked ? colors[i]! : `url(#${gradientId(i)})`,
                        fillOpacity: stacked ? 0.22 : 1,
                      },
                    ),
                  ),
                ]
              : [],
          )
        : [];
    return defineChart({
      marks: [
        crosshair({ x: { stroke: "var(--pt-color-chart-crosshair)", strokeWidth: 1 }, y: false }),
        ...areas,
        lineY(rows, { id: "lines", x: "x", y: "y2", z: "series", color: "series", strokeWidth: 2 }),
      ],
      scales: {
        x: {
          scale: () => scalePoint<string>().domain(periods).padding(0),
          axis: {
            line: AXIS_LINE_STYLE,
            ticks: { size: 0, padding: 8, format: (v: string) => formatPeriodTick(v, multiYear, v === periods[0]) },
            tickLabels: PERIOD_TICK_LABELS,
          },
        },
        y: {
          scale: scaleLinear().domain(domain),
          nice: true,
          grid: GRID_STYLE,
          axis: {
            line: false,
            ticks: { size: 0, padding: 8, count: Y_TICKS[height], format: (v: number) => formatChartTick(v, valueFormat, currency) },
            // maskValues: gridlines stay, the amounts on them go.
            tickLabels: maskValues ? false : TICK_LABELS,
          },
        },
      },
      color: { domain: ids, range: colors },
      gradients: data.map((_, i) => ({
        id: gradientId(i),
        stops: [
          { offset: 0, color: colors[i]!, opacity: 0 },
          { offset: 1, color: colors[i]!, opacity: 0.2 },
        ],
      })),
      theme: CHART_THEME,
      focus: "group-x",
      maxFocusDistance: Number.POSITIVE_INFINITY,
      focusRing: FOCUS_RING,
      svgAnimation: true,
      tooltip: {
        use: tooltip,
        className: "pt-chart-tooltip",
        anchor: { x: "value", y: "plot-top" },
        placement: ["right", "left"],
        offset: 12,
        sort: "color-domain",
        sticky: false,
      },
    });
  }, [model, data, variant, stacked, valueFormat, currency, height, maskValues]);

  const legend =
    (showLegend ?? data.length > 1) ? (
      <ChartLegend items={data.map((s, i) => ({ id: s.id, label: s.label, color: seriesColor(i) }))} />
    ) : undefined;

  const table: ChartTableData = useMemo(() => {
    const byKey = new Map(model.rows.map((r) => [r.id, r.value]));
    return {
      head: [periodHeader(model.periods), ...data.map((s) => s.label)],
      rows: model.periods.map((x) => ({
        key: x,
        cells: [
          formatPeriod(x),
          ...data.map((s) => {
            const v = byKey.get(`${s.id}:${x}`);
            return v == null ? "—" : maskValues ? MASKED_CELL : formatChartValue(v, valueFormat, currency);
          }),
        ],
      })),
    };
  }, [model, data, valueFormat, currency, maskValues]);

  const summary = model.empty ? "" : summarise(data, model.periods, valueFormat, currency, maskValues);

  const handleSelect = useCallback(
    (point: { datum: Row } | null) => {
      // Decorative marks (areas, crosshair) are not interactive, so a point is always a series row.
      if (point && onSelect && point.datum.value != null) onSelect({ x: point.datum.x, seriesId: point.datum.series });
    },
    [onSelect],
  );

  return (
    <ChartFrame
      kind={variant}
      title={title}
      height={height}
      loading={loading ?? cardLoading}
      empty={model.empty}
      emptyText={emptyText}
      legend={legend}
      table={table}
      className={className}
      data-selectable={onSelect ? "true" : undefined}
      {...rest}
    >
      <Chart
        definition={definition}
        ariaLabel={title}
        ariaDescription={[summary, description, onSelect ? "Press Enter to open the focused period." : ""].filter(Boolean).join(" ")}
        onSelect={onSelect ? handleSelect : undefined}
        className="pt-chart__host"
        // The plot box owns the height (--pt-size-chart-*); the host fills it.
        style={{ height: "100%" }}
        renderTooltipBody={({ points, primaryPoint }) => {
          const first = points[0];
          if (!first) return null;
          const rows = points.map((p) => ({
            key: p.key,
            label: p.datum.seriesLabel,
            value: p.datum.value == null ? "—" : maskValues ? "" : formatChartValue(p.datum.value, valueFormat, currency),
            color: p.color,
            active: points.length > 1 && p === primaryPoint,
          }));
          const total =
            stacked && points.length > 1
              ? maskValues
                ? ""
                : formatChartValue(points.reduce((sum, p) => sum + (p.datum.value ?? 0), 0), valueFormat, currency)
              : undefined;
          return <ChartTooltipBody title={formatPeriod(first.datum.x)} rows={rows} total={total} masked={maskValues} />;
        }}
      />
    </ChartFrame>
  );
}
