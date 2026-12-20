import { useMemo } from "react";
import type { HTMLAttributes } from "react";
import { areaY, defineChart, dot, lineY } from "@tanstack/charts";
import { scaleLinear } from "@tanstack/charts/scales/linear";
import { Chart } from "@tanstack/react-charts";
import { cx } from "../../utils/cx";
import { formatChartValue } from "../shared/format";
import type { ChartValueFormat } from "../shared/types";

export type SparklineTone = "brand" | "success" | "danger" | "neutral";

export interface SparklineProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Values oldest → newest, equally spaced (e.g. last 12 months). `null` = gap. */
  data: (number | null)[];
  /** Accessible name, e.g. "Revenue, last 12 months". A first → last summary is appended. */
  label: string;
  /** Only used for the spoken summary. Default "number". */
  valueFormat?: ChartValueFormat;
  currency?: string;
  /**
   * brand (default, teal); success / danger when the trend itself is the verdict
   * (collections improving, overdue growing) — pair with a text hint, never colour alone; neutral for context.
   */
  tone?: SparklineTone;
  /** sm 24px (table cells) · md 36px (KPI tiles, default). Width fills the container. */
  size?: "sm" | "md";
  /** Experimental. Privacy screen ("hide amounts"): the shape stays; the spoken suffix becomes "values hidden" (no amounts, no %). */
  maskValues?: boolean;
}

const TONE_COLOR: Record<SparklineTone, string> = {
  brand: "var(--pt-color-chart-1)",
  success: "var(--pt-color-status-success-text)",
  danger: "var(--pt-color-status-danger-text)",
  neutral: "var(--pt-color-text-muted)",
};

interface Row {
  i: number;
  y: number | null;
}

/** Spoken summary: "₹38,20,000 to ₹53,10,000, up 39%". */
export function sparklineSummary(data: (number | null)[], format: ChartValueFormat, currency?: string): string {
  const values = data.filter((v): v is number => v != null);
  if (values.length === 0) return "no data";
  const first = values[0]!;
  const last = values[values.length - 1]!;
  const f = (v: number) => formatChartValue(v, format, currency);
  if (values.length === 1) return f(last);
  const change = first === 0 ? null : Math.round(((last - first) / Math.abs(first)) * 100);
  const trend = change == null ? "" : change === 0 ? ", flat" : `, ${change > 0 ? "up" : "down"} ${Math.abs(change)}%`;
  return `${f(first)} to ${f(last)}${trend}`;
}

/**
 * Tiny inline trend with no axes, for KPI tiles (SummaryStrip `hint`) and table cells. Not interactive:
 * the exact numbers belong next to it (the KPI value) — a sparkline only shows direction and shape.
 */
export function Sparkline({ data, label, valueFormat = "number", currency, tone = "brand", size = "md", maskValues = false, className, ...rest }: SparklineProps) {
  const color = TONE_COLOR[tone];
  const definition = useMemo(() => {
    const rows: Row[] = data.map((y, i) => ({ i, y }));
    const values = data.filter((v): v is number => v != null);
    const lo = values.length ? Math.min(...values) : 0;
    const hi = values.length ? Math.max(...values) : 1;
    const pad = hi === lo ? Math.max(1, Math.abs(hi) * 0.1) : (hi - lo) * 0.08;
    const last = [...rows].reverse().find((r) => r.y != null);
    return defineChart({
      marks: [
        areaY(rows, { id: "area", x: "i", y1: lo - pad, y2: "y", fill: "url(#pt-spark)", fillOpacity: 1 }),
        lineY(rows, { id: "line", x: "i", y: "y", stroke: color, strokeWidth: 1.5 }),
        dot(last ? [last] : [], { id: "end", x: "i", y: "y", r: 2.5, fill: color, stroke: "var(--pt-color-bg-surface)", strokeWidth: 1.5 }),
      ],
      scales: {
        x: { scale: scaleLinear().domain([0, Math.max(1, data.length - 1)]), axis: false },
        y: { scale: scaleLinear().domain([lo - pad, hi + pad]), axis: false },
      },
      guides: false,
      margin: { top: 3, right: 4, bottom: 2, left: 1 },
      gradients: [
        {
          id: "pt-spark",
          stops: [
            { offset: 0, color, opacity: 0 },
            { offset: 1, color, opacity: 0.16 },
          ],
        },
      ],
      pointer: false,
      keyboard: false,
      tooltip: false,
      focusRing: false,
    });
  }, [data, color]);

  return (
    <span className={cx("pt-sparkline", `pt-sparkline--${size}`, className)} {...rest}>
      <Chart
        definition={definition}
        ariaLabel={`${label}: ${maskValues ? "values hidden" : sparklineSummary(data, valueFormat, currency)}`}
        tabIndex={-1}
        className="pt-sparkline__host"
        style={{ height: "100%" }}
      />
    </span>
  );
}
