import { useId, useMemo } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import { Skeleton } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { cx } from "../../utils/cx";
import { ChartCardContext } from "../shared/ChartFrame";
import { formatChartValue } from "../shared/format";

/** Change against a comparison period. */
export interface ChartCardTrend {
  /** Percent change, e.g. 12.4 → "+12.4%", -3 → "−3%". */
  value: number;
  /** Comparison period, e.g. "vs last year". */
  label?: string;
  /** Which direction is good. Default "up" (revenue); "down" for costs, overdue, days-to-collect. */
  goodWhen?: "up" | "down";
}

export interface ChartCardProps extends Omit<HTMLAttributes<HTMLElement>, "title" | "children"> {
  /** Card heading (Onest 15/700) — also the accessible name of the chart inside. */
  title: string;
  /** One quiet line under the title: what is measured, units, period ("Monthly, INR, Oct 2025 – Sep 2026"). */
  description?: string;
  /** Period switch, right of the title: `<SegmentedControl size="sm" aria-label="Period" …/>`. */
  period?: ReactNode;
  /** Card actions right of the period: ghost `IconButton`s or a brand `Button size="sm"` (Export). */
  actions?: ReactNode;
  /** Headline number: `<Money value={…}/>`; plain numbers are formatted en-IN in mono. */
  value?: ReactNode;
  /** Caption for the headline, e.g. "Revenue this year". */
  valueLabel?: string;
  /** Quiet change text beside the headline. Colour follows `goodWhen`; arrow + spoken text carry direction. */
  trend?: ChartCardTrend;
  /** Skeletons for the headline and the chart (the chart inside picks this up). */
  loading?: boolean;
  /** Footer row, e.g. a TextLink "View report". */
  footer?: ReactNode;
  /** Heading level. Default 2 (cards directly on a page). */
  headingLevel?: 2 | 3;
  /** Exactly one chart (LineChart, AreaChart, BarChart, DonutChart). */
  children: ReactNode;
}

function TrendChip({ trend }: { trend: ChartCardTrend }) {
  const { value, label, goodWhen = "up" } = trend;
  const direction = value > 0 ? "up" : value < 0 ? "down" : "flat";
  const tone = direction === "flat" ? "neutral" : direction === goodWhen ? "good" : "bad";
  const text = `${value > 0 ? "+" : value < 0 ? "−" : ""}${formatChartValue(Math.abs(value), "percent")}`;
  const spoken = direction === "flat" ? "No change" : `${direction === "up" ? "Up" : "Down"} ${formatChartValue(Math.abs(value), "percent")}`;
  return (
    <span className="pt-chart-card__trend" data-tone={tone}>
      <span className="pt-chart-card__trend-chip">
        <Icon name={direction === "up" ? "trending-up" : direction === "down" ? "trending-down" : "minus"} size="xs" />
        <span aria-hidden="true">{text}</span>
        <VisuallyHidden>{spoken}</VisuallyHidden>
      </span>
      {label && <span className="pt-chart-card__trend-label">{label}</span>}
    </span>
  );
}

/**
 * Card for one chart on a dashboard or report: title (+ one-line description), optional period switch
 * and actions, headline value with trend, the chart, optional footer. The chart inside inherits the
 * card title as its accessible name and the card's loading state.
 */
export function ChartCard({
  title,
  description,
  period,
  actions,
  value,
  valueLabel,
  trend,
  loading = false,
  footer,
  headingLevel = 2,
  className,
  children,
  ...rest
}: ChartCardProps) {
  const titleId = useId();
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const context = useMemo(() => ({ title, description, loading }), [title, description, loading]);
  const hasSummary = value != null || trend != null;
  const shownValue = typeof value === "number" ? formatChartValue(value, "number") : value;

  return (
    <section className={cx("pt-chart-card", className)} aria-labelledby={titleId} aria-busy={loading || undefined} {...rest}>
      <div className="pt-chart-card__head">
        <div className="pt-chart-card__heading">
          <Heading className="pt-chart-card__title" id={titleId}>
            {title}
          </Heading>
          {description && <p className="pt-chart-card__description">{description}</p>}
        </div>
        {(period != null || actions != null) && (
          <div className="pt-chart-card__controls">
            {period}
            {actions}
          </div>
        )}
      </div>
      {hasSummary && (
        <div className="pt-chart-card__summary">
          {valueLabel && <span className="pt-chart-card__value-label">{valueLabel}</span>}
          <div className="pt-chart-card__metric">
            {loading ? <Skeleton width={140} height={24} radius="sm" /> : value != null && <span className={cx("pt-chart-card__value", typeof value === "number" && "pt-chart-card__value--mono")}>{shownValue}</span>}
            {!loading && trend && <TrendChip trend={trend} />}
          </div>
        </div>
      )}
      <div className="pt-chart-card__body">
        <ChartCardContext.Provider value={context}>{children}</ChartCardContext.Provider>
      </div>
      {footer != null && <div className="pt-chart-card__footer">{footer}</div>}
    </section>
  );
}
