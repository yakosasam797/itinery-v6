import { useCallback, useMemo, useState } from "react";
import type { CSSProperties, HTMLAttributes } from "react";
import { barX, barY, defineChart, group } from "@tanstack/charts";
import type { ChartRenderContext } from "@tanstack/charts";
import { crosshair } from "@tanstack/charts/crosshair";
import { scaleBand } from "@tanstack/charts/scales/band";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { tooltip } from "@tanstack/charts/tooltip";
import { Chart } from "@tanstack/react-charts/tooltip";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { ChartFrame, ChartLegend, ChartTooltipBody, useChartTitle } from "../shared/ChartFrame";
import type { ChartTableData } from "../shared/ChartFrame";
import { chartWarn } from "../shared/dev";
import { MASKED_CELL, formatChartTick, formatChartValue } from "../shared/format";
import { AXIS_LINE_STYLE, CHART_THEME, GRID_STYLE, MAX_ORDINAL, MAX_SERIES, TICK_LABELS, Y_TICKS, schemeColors } from "../shared/palette";
import type { ChartHeight, ChartSeries, ChartValueFormat } from "../shared/types";

/** A bar position. Order is display order (sort by value before passing when ranking). */
export interface BarChartCategory {
  id: string;
  /** Axis label, sentence case ("Hotels", "0–30 days"). */
  label: string;
  /** Closed icon shown with the axis label, e.g. a service type's icon (SERVICE_TYPES[type].icon). */
  icon?: IconName;
}

/** What a BarChart `onSelect` reports: the activated bar's category and series ids. */
export interface BarChartSelection {
  categoryId: string;
  seriesId: string;
}

export interface BarChartProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children" | "onSelect"> {
  /** Positions along the category axis, in display order. */
  categories: BarChartCategory[];
  /** One series = single bars; 2–8 series = grouped or stacked. Each point's `x` is a category `id`. */
  data: ChartSeries[];
  valueFormat: ChartValueFormat;
  /** ISO 4217 code for money. Default INR. */
  currency?: string;
  /** vertical (default): categories along the bottom. horizontal: long labels or ranked lists. */
  orientation?: "vertical" | "horizontal";
  /** Multi-series only. grouped (default): compare series side by side. stacked: part-to-whole per category. */
  layout?: "grouped" | "stacked";
  /**
   * categorical (default): unrelated series (Domestic, International).
   * ordinal: ordered series such as ageing buckets (0–30 … 90+ days) — one teal ramp, light → strong. Max 5 series.
   */
  colorScheme?: "categorical" | "ordinal";
  /** sm 160 · md 240 (default) · lg 320. */
  height?: ChartHeight;
  /** Legend above the plot. Default: shown for 2+ series. */
  showLegend?: boolean;
  /** Accessible name and data-table caption. Defaults to the enclosing ChartCard title. */
  title?: string;
  /** Extra context for assistive tech. A value summary is generated automatically. */
  description?: string;
  loading?: boolean;
  /** Default "No data for this period". */
  emptyText?: string;
  /**
   * Experimental. Drill-down: called when a bar is clicked or Enter/Space is pressed on the keyboard-focused bar.
   * The plot shows a pointer cursor and the description says bars can be activated.
   */
  onSelect?: (selection: BarChartSelection) => void;
  /**
   * Experimental. Privacy screen ("hide amounts"): bar lengths stay, but value-axis labels, tooltip values,
   * the data table and the spoken summary carry no numbers.
   */
  maskValues?: boolean;
}

interface Row {
  id: string;
  category: string;
  categoryLabel: string;
  series: string;
  seriesLabel: string;
  value: number;
}

interface AxisLayout {
  /** Category id → centre position along the category axis, in px. */
  centers: Record<string, number>;
  step: number;
  plot: { x: number; y: number; width: number; height: number };
}

const LABEL_ROW = 28; // px reserved under vertical bars for the HTML category axis (12px label)
const LABEL_ROW_ICON = 44; // … with a 14px icon stacked above the label
const LABEL_GAP = 10; // px between horizontal labels and the plot

/** Estimated label column for horizontal bars: Public Sans 12px ≈ 6.4px per character. */
function labelColumnWidth(categories: BarChartCategory[], chartWidth: number): number {
  const longest = Math.max(0, ...categories.map((c) => c.label.length * 6.4 + (c.icon ? 20 : 0)));
  return Math.round(Math.min(Math.max(longest, 56), chartWidth * 0.38)) + LABEL_GAP;
}

function sameLayout(a: AxisLayout | null, b: AxisLayout): boolean {
  if (!a) return false;
  if (a.step !== b.step || a.plot.x !== b.plot.x || a.plot.y !== b.plot.y || a.plot.width !== b.plot.width || a.plot.height !== b.plot.height) return false;
  const keys = Object.keys(b.centers);
  return keys.length === Object.keys(a.centers).length && keys.every((k) => a.centers[k] === b.centers[k]);
}

/**
 * Compare values across categories (bookings by service type, revenue by destination, collections ageing).
 * Paryatech-themed TanStack Charts bars: rounded value ends, 2px surface gaps between stacked segments,
 * an HTML category axis that can carry service-type icons, hover band + grouped tooltip, keyboard focus.
 */
export function BarChart({
  categories,
  data: rawData,
  valueFormat,
  currency,
  orientation = "vertical",
  layout = "grouped",
  colorScheme = "categorical",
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
}: BarChartProps) {
  const { title, description: cardDescription, loading: cardLoading } = useChartTitle(titleProp, "BarChart");
  const description = descriptionProp ?? cardDescription;
  const max = colorScheme === "ordinal" ? MAX_ORDINAL : MAX_SERIES;
  if (rawData.length > max) chartWarn(`BarChart (${colorScheme}) shows at most ${max} series; fold the rest into "Other".`);
  const data = rawData.slice(0, max);
  const horizontal = orientation === "horizontal";
  const stacked = layout === "stacked" && data.length > 1;

  const rows = useMemo(() => {
    const labelOf = new Map(categories.map((c) => [c.id, c.label]));
    const out: Row[] = [];
    for (const s of data) {
      for (const p of s.points) {
        if (p.y == null || !labelOf.has(p.x)) continue;
        out.push({ id: `${s.id}:${p.x}`, category: p.x, categoryLabel: labelOf.get(p.x)!, series: s.id, seriesLabel: s.label, value: p.y });
      }
    }
    return out;
  }, [categories, data]);

  const colors = useMemo(() => schemeColors(colorScheme, data.length), [colorScheme, data.length]);
  const [axis, setAxis] = useState<AxisLayout | null>(null);

  const definition = useMemo(() => {
    const ids = categories.map((c) => c.id);
    const seriesIds = data.map((s) => s.id);
    const groups = data.length > 1 && !stacked ? data.length : 1;
    // Target bar thickness in px; bands are padded so bars land near it at any width.
    const thickness = groups > 1 ? (horizontal ? 10 : 20) : horizontal ? 18 : 30;
    const wanted = thickness * groups + 2 * (groups - 1);
    const common = {
      color: { domain: seriesIds, range: colors },
      theme: CHART_THEME,
      focusRing: false,
      svgAnimation: true,
      // Vertical: beside the hovered band, pinned to the plot top so it never covers the bars.
      // Horizontal: follows the pointer (keyboard focus falls back to the bar), above/below it.
      tooltip: {
        use: tooltip,
        className: "pt-chart-tooltip",
        anchor: horizontal ? ("pointer" as const) : ({ x: "value", y: "plot-top" } as const),
        placement: horizontal ? (["top", "bottom"] as const) : (["right", "left"] as const),
        offset: horizontal ? 14 : Math.round(wanted / 2) + 10,
        sort: "color-domain" as const,
        sticky: false,
      },
    };
    const hoverBand = { fill: "var(--pt-color-chart-hover)", fillOpacity: 1, radius: 6, inset: -4 };
    const barStyle = {
      color: "series" as const,
      layout: groups > 1 ? group({ padding: 0 }) : undefined,
      radius: { end: 4 },
      maxThickness: groups > 1 ? thickness + 8 : thickness * 1.6,
      // 2px surface gap between touching fills (stack segments, grouped neighbours).
      stroke: "var(--pt-color-chart-gap)",
      strokeWidth: stacked || groups > 1 ? 2 : 0,
    };

    return defineChart((chart) => {
      const labelColumn = horizontal ? labelColumnWidth(categories, chart.width) : 0;
      // Approximate plot length along the category axis (guides take the rest).
      const axisLength = horizontal ? chart.height - 28 : chart.width - 56;
      const step = axisLength / Math.max(1, ids.length);
      const paddingInner = Math.min(0.72, Math.max(0.16, 1 - wanted / step));
      const band = () => scaleBand<string>().domain(ids).paddingInner(paddingInner).paddingOuter(paddingInner / 2);
      const valueTicks = {
        size: 0,
        padding: 8,
        count: horizontal ? Math.max(2, Math.min(6, Math.floor((chart.width - labelColumn) / 64))) : Y_TICKS[height],
        format: (v: number) => formatChartTick(v, valueFormat, currency),
      };
      // maskValues: gridlines keep the scale's rhythm, the labels (amounts) go.
      const valueAxis = { scale: scaleLinear, nice: true, grid: GRID_STYLE, axis: { line: false as const, ticks: valueTicks, tickLabels: maskValues ? (false as const) : TICK_LABELS } };
      const categoryAxis = { scale: band, axis: { line: AXIS_LINE_STYLE, ticks: { size: 0 }, tickLabels: false as const } };
      if (horizontal) {
        return {
          marks: [
            crosshair({ x: false, y: { band: hoverBand } }),
            barX(rows, { id: "bars", x: "value", y: "category", ...barStyle }),
          ],
          scales: { x: valueAxis, y: categoryAxis },
          margin: { left: labelColumn },
          ...common,
        };
      }
      return {
        marks: [
          crosshair({ x: { band: hoverBand }, y: false }),
          barY(rows, { id: "bars", x: "category", y: "value", ...barStyle }),
        ],
        scales: { x: categoryAxis, y: valueAxis },
        margin: { bottom: categories.some((c) => c.icon) ? LABEL_ROW_ICON : LABEL_ROW },
        ...common,
      };
    }, { focus: horizontal ? "group-y" : "group-x", maxFocusDistance: Number.POSITIVE_INFINITY, ...common });
  }, [rows, categories, data, colors, horizontal, stacked, height, valueFormat, currency, maskValues]);

  // The category axis is HTML (icons + truncating labels); positions come from the rendered scene.
  const onRender = useCallback(
    (ctx: ChartRenderContext<Row, string | number, string | number>) => {
      const scale = ctx.scene.scales[horizontal ? "y" : "x"];
      if (!scale) return;
      const centers: Record<string, number> = {};
      for (const tick of scale.ticks) centers[String(tick.value)] = Math.round(tick.position * 10) / 10;
      const ids = Object.keys(centers);
      const step = ids.length > 1 ? Math.abs(centers[ids[1]!]! - centers[ids[0]!]!) : scale.bandwidth;
      const { x, y, width, height: h } = ctx.scene.chart;
      const next: AxisLayout = { centers, step: Math.round(step * 10) / 10, plot: { x, y, width, height: h } };
      setAxis((prev) => (sameLayout(prev, next) ? prev : next));
    },
    [horizontal],
  );

  const legend =
    (showLegend ?? data.length > 1) ? (
      <ChartLegend items={data.map((s, i) => ({ id: s.id, label: s.label, color: colors[i]! }))} />
    ) : undefined;

  const table: ChartTableData = useMemo(() => {
    const byKey = new Map(rows.map((r) => [r.id, r.value]));
    const multi = data.length > 1;
    return {
      head: ["Category", ...data.map((s) => s.label), ...(multi && stacked ? ["Total"] : [])],
      rows: categories.map((c) => {
        const values = data.map((s) => byKey.get(`${s.id}:${c.id}`));
        const cells = values.map((v) => (v == null ? "—" : maskValues ? MASKED_CELL : formatChartValue(v, valueFormat, currency)));
        if (multi && stacked) cells.push(maskValues ? MASKED_CELL : formatChartValue(values.reduce<number>((a, v) => a + (v ?? 0), 0), valueFormat, currency));
        return { key: c.id, cells: [c.label, ...cells] };
      }),
    };
  }, [rows, categories, data, stacked, valueFormat, currency, maskValues]);

  const summary = useMemo(() => {
    if (rows.length === 0) return "";
    const totals = categories.map((c) => ({ c, total: rows.filter((r) => r.category === c.id).reduce((a, r) => a + r.value, 0) }));
    const top = totals.reduce((m, t) => (t.total > m.total ? t : m), totals[0]!);
    const highest = maskValues ? top.c.label : `${top.c.label}, ${formatChartValue(top.total, valueFormat, currency)}`;
    const shape = `${categories.length} categories${data.length > 1 ? ` × ${data.length} series (${data.map((s) => s.label).join(", ")})` : ""}.`;
    return `${shape} Highest: ${highest}.${maskValues ? " Values hidden." : ""}`;
  }, [rows, categories, data, valueFormat, currency, maskValues]);

  const handleSelect = useCallback(
    (point: { datum: Row } | null) => {
      if (point && onSelect) onSelect({ categoryId: point.datum.category, seriesId: point.datum.series });
    },
    [onSelect],
  );

  return (
    <ChartFrame
      kind="bar"
      title={title}
      height={height}
      loading={loading ?? cardLoading}
      empty={rows.length === 0}
      emptyText={emptyText}
      legend={legend}
      table={table}
      className={className}
      data-orientation={orientation}
      data-selectable={onSelect ? "true" : undefined}
      {...rest}
    >
      <Chart
        definition={definition}
        ariaLabel={title}
        ariaDescription={[summary, description, onSelect ? "Press Enter to open the focused bar." : ""].filter(Boolean).join(" ")}
        className="pt-chart__host"
        style={{ height: "100%" }}
        onRender={onRender}
        onSelect={onSelect ? handleSelect : undefined}
        renderTooltipBody={({ points, primaryPoint }) => {
          const first = points[0];
          if (!first) return null;
          const rowsOut = points.map((p) => ({
            key: p.key,
            label: p.datum.seriesLabel,
            value: maskValues ? "" : formatChartValue(p.datum.value, valueFormat, currency),
            color: p.color,
            active: points.length > 1 && p === primaryPoint,
          }));
          const total =
            stacked && points.length > 1 ? (maskValues ? "" : formatChartValue(points.reduce((a, p) => a + p.datum.value, 0), valueFormat, currency)) : undefined;
          return <ChartTooltipBody title={first.datum.categoryLabel} rows={rowsOut} total={total} masked={maskValues} />;
        }}
      />
      {axis && (
        // Narrow bands with icons: icon only (the name is in the tooltip, title and data table).
        <div
          className="pt-bar-chart__axis"
          data-compact={!horizontal && axis.step < 64 && categories.every((c) => c.icon) ? "true" : undefined}
          aria-hidden="true"
        >
          {categories.map((c) => {
            const center = axis.centers[c.id];
            if (center == null) return null;
            // Geometry from the scene, passed as custom properties.
            const vars = horizontal
              ? ({ "--pt-bar-y": `${center}px`, "--pt-bar-label-width": `${axis.plot.x - LABEL_GAP}px` } as CSSProperties)
              : ({ "--pt-bar-x": `${center}px`, "--pt-bar-top": `${axis.plot.y + axis.plot.height}px`, "--pt-bar-label-width": `${axis.step}px` } as CSSProperties);
            return (
              <span key={c.id} className="pt-bar-chart__label" style={vars} title={c.label}>
                {c.icon && <Icon name={c.icon} size="sm" />}
                <span className="pt-bar-chart__label-text">{c.label}</span>
              </span>
            );
          })}
        </div>
      )}
    </ChartFrame>
  );
}
