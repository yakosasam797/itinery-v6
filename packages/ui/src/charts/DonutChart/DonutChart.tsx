import { useMemo, useState } from "react";
import type { HTMLAttributes } from "react";
import { defineChart } from "@tanstack/charts";
import { pie, polar, radialArc } from "@tanstack/charts/polar";
import { Chart } from "@tanstack/react-charts";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { ChartFrame, ChartLegend, useChartTitle } from "../shared/ChartFrame";
import type { ChartTableData } from "../shared/ChartFrame";
import { formatChartTick, formatChartValue, formatShare } from "../shared/format";
import { CHART_OTHER_COLOR, CHART_THEME, seriesColor } from "../shared/palette";
import type { ChartHeight, ChartValueFormat } from "../shared/types";

/** One part of the whole. */
export interface DonutChartSlice {
  id: string;
  /** Legend and table label ("Kerala"). */
  label: string;
  /** Non-negative amount in `valueFormat` units. */
  value: number;
  /** Closed icon shown in the legend (e.g. a service type's icon). */
  icon?: IconName;
}

export interface DonutChartProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children"> {
  /**
   * Slices in display order (clockwise from 12 o'clock; colour follows this order, never rank).
   * More than 6 → the 6 largest stay and the rest fold into one neutral "Other" slice.
   */
  data: DonutChartSlice[];
  valueFormat: ChartValueFormat;
  /** ISO 4217 code for money. Default INR. */
  currency?: string;
  /** Caption under the centre total. Default "Total". */
  centerLabel?: string;
  /** Label of the folded slice. Default "Other". */
  otherLabel?: string;
  /** Donut diameter = plot height: sm 160 · md 240 (default) · lg 320. The legend sits beside it (below when narrow). */
  height?: ChartHeight;
  /** Legend list with value and share. Default true — a donut is unreadable without it. */
  showLegend?: boolean;
  /** Accessible name and data-table caption. Defaults to the enclosing ChartCard title. */
  title?: string;
  description?: string;
  loading?: boolean;
  /** Shown when every slice is zero. Default "No data for this period". */
  emptyText?: string;
}

const MAX_SLICES = 6;

interface Slice {
  id: string;
  label: string;
  value: number;
  icon?: IconName;
  color: string;
}

/** Keep the 6 largest (in the caller's order) and fold the rest into "Other". */
export function foldSlices(data: DonutChartSlice[], otherLabel = "Other"): Slice[] {
  const clean = data.map((d, i) => ({ ...d, value: Math.max(0, d.value), index: i }));
  if (clean.length <= MAX_SLICES) return clean.map((d, i) => ({ id: d.id, label: d.label, value: d.value, icon: d.icon, color: seriesColor(i) }));
  const keep = new Set([...clean].sort((a, b) => b.value - a.value).slice(0, MAX_SLICES).map((d) => d.id));
  const kept = clean.filter((d) => keep.has(d.id));
  const other = clean.filter((d) => !keep.has(d.id)).reduce((sum, d) => sum + d.value, 0);
  return [
    ...kept.map((d, i) => ({ id: d.id, label: d.label, value: d.value, icon: d.icon, color: seriesColor(i) })),
    { id: "__other", label: otherLabel, value: other, color: CHART_OTHER_COLOR },
  ];
}

/**
 * Share of a total (revenue by destination, bookings by channel) with the total in the centre.
 * Hover or arrow keys move the centre readout to the focused slice. For more than ~6 parts, or
 * when parts must be compared precisely, use a horizontal BarChart instead.
 */
export function DonutChart({
  data,
  valueFormat,
  currency,
  centerLabel = "Total",
  otherLabel = "Other",
  height = "md",
  showLegend = true,
  title: titleProp,
  description: descriptionProp,
  loading,
  emptyText = "No data for this period",
  className,
  ...rest
}: DonutChartProps) {
  const { title, description: cardDescription, loading: cardLoading } = useChartTitle(titleProp, "DonutChart");
  const description = descriptionProp ?? cardDescription;
  const slices = useMemo(() => foldSlices(data, otherLabel), [data, otherLabel]);
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const [focused, setFocused] = useState<Slice | null>(null);

  const definition = useMemo(() => {
    const arcs = pie(slices, { value: "value", gapAngle: slices.filter((s) => s.value > 0).length > 1 ? 0.03 : 0 });
    return defineChart({
      marks: [
        polar({
          inset: 2,
          marks: [
            radialArc(arcs, {
              innerRadius: ({ radius }) => radius * 0.7,
              cornerRadius: 3,
              key: "id",
              color: "id",
            }),
          ],
          scales: { angle: null, radius: null },
        }),
      ],
      scales: { x: null, y: null },
      guides: false,
      color: { domain: slices.map((s) => s.id), range: slices.map((s) => s.color) },
      theme: CHART_THEME,
      focusRing: false,
      svgAnimation: true,
      tooltip: false,
    });
  }, [slices]);

  const f = (v: number) => formatChartValue(v, valueFormat, currency);
  const legend = showLegend ? (
    <ChartLegend
      layout="list"
      items={slices.map((s) => ({
        id: s.id,
        label: s.icon ? (
          <span className="pt-donut-chart__legend-label">
            <Icon name={s.icon} size="sm" />
            {s.label}
          </span>
        ) : (
          s.label
        ),
        color: s.color,
        value: f(s.value),
        share: formatShare(s.value, total),
        active: focused?.id === s.id,
      }))}
    />
  ) : undefined;

  const table: ChartTableData = {
    head: ["Slice", "Value", "Share"],
    rows: [
      ...slices.map((s) => ({ key: s.id, cells: [s.label, f(s.value), formatShare(s.value, total)] })),
      { key: "__total", cells: [centerLabel, f(total), "100%"] },
    ],
  };
  const largest = slices.reduce<Slice | null>((m, s) => (!m || s.value > m.value ? s : m), null);
  const summary =
    total > 0 && largest
      ? `${centerLabel} ${f(total)} across ${slices.length} parts. Largest: ${largest.label}, ${f(largest.value)} (${formatShare(largest.value, total)}).`
      : "";

  const readout = focused ?? null;

  return (
    <ChartFrame
      kind="donut"
      title={title}
      height={height}
      loading={loading ?? cardLoading}
      empty={total <= 0}
      emptyText={emptyText}
      legend={legend}
      legendPosition="side"
      table={table}
      className={className}
      {...rest}
    >
      <Chart
        definition={definition}
        ariaLabel={title}
        ariaDescription={[summary, description].filter(Boolean).join(" ")}
        className="pt-chart__host"
        style={{ height: "100%" }}
        onFocusChange={(point) => {
          const id = point?.datum.id;
          setFocused(id ? (slices.find((s) => s.id === id) ?? null) : null);
        }}
      />
      <div className="pt-donut-chart__center" aria-hidden="true">
        <span className="pt-donut-chart__value">{readout ? formatChartTick(readout.value, valueFormat, currency) : formatChartTick(total, valueFormat, currency)}</span>
        <span className="pt-donut-chart__caption">{readout ? `${readout.label} · ${formatShare(readout.value, total)}` : centerLabel}</span>
      </div>
      <VisuallyHidden aria-live="polite">
        {readout ? `${readout.label}: ${f(readout.value)}, ${formatShare(readout.value, total)} of ${centerLabel.toLowerCase()}` : ""}
      </VisuallyHidden>
    </ChartFrame>
  );
}
