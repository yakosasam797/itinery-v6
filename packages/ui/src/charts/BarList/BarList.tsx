import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { EmptyState } from "../../data";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Skeleton } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { cx } from "../../utils/cx";
import { useChartTitle } from "../shared/ChartFrame";
import { chartWarn } from "../shared/dev";
import { MASKED_SPOKEN, MASKED_VALUE, formatChartTick, formatChartValue } from "../shared/format";
import { CHART_COLORS, MAX_ORDINAL, ordinalColors } from "../shared/palette";
import type { ChartValueFormat } from "../shared/types";

/** One row of a BarList. */
export interface BarListItem {
  id: string;
  /** Sentence case ("Quote sent", "31–60 days"). Truncates with a title tooltip. */
  label: string;
  /** Drives the bar length (share of the largest value) and the value column. */
  value: number;
  /**
   * Optional right column, e.g. <Money value={…} notation="compact" size="sm" /> or "12 trips".
   * Rendered as given: pass a masked node yourself under maskValues. A string is added to the row's name.
   */
  secondary?: ReactNode;
  /** Optional leading icon. */
  icon?: IconName;
}

export interface BarListProps extends Omit<HTMLAttributes<HTMLElement>, "title" | "children" | "onSelect"> {
  /** Rows in display order (sort before passing when ranking). */
  items: BarListItem[];
  /** "number" (default); money shows compact "₹4.2L" with the exact amount in the row's name; percent. */
  valueFormat?: ChartValueFormat;
  /** ISO 4217 code for money. Default INR. */
  currency?: string;
  /** categorical (default): every bar --pt-color-chart-1. ordinal: one ramp by position (≤ 5 rows), e.g. ageing buckets. */
  colorScheme?: "categorical" | "ordinal";
  /** Rows become buttons (hover, focus ring). Zero-value rows are disabled. */
  onSelect?: (item: BarListItem) => void;
  /** Privacy screen ("hide amounts"): money values show "••••", bars stay, row names drop amounts. */
  maskValues?: boolean;
  /** Accessible name of the list. Defaults to the enclosing ChartCard title. */
  title?: string;
  /** Skeleton rows. Defaults to the enclosing ChartCard's loading state. */
  loading?: boolean;
  /** Default "No data for this period". */
  emptyText?: string;
}

const SKELETON_ROWS = 4;

/**
 * Ranked or ordered horizontal bars where every row can drill: pipeline by stage, receivables ageing,
 * what's holding trips. Plain semantic HTML (a named <ul>), not a TanStack chart: label · bar · value · secondary.
 */
export function BarList({
  items,
  valueFormat = "number",
  currency,
  colorScheme = "categorical",
  onSelect,
  maskValues = false,
  title: titleProp,
  loading,
  emptyText = "No data for this period",
  className,
  ...rest
}: BarListProps) {
  const { title, loading: cardLoading } = useChartTitle(titleProp, "BarList");
  const isLoading = loading ?? cardLoading;
  if (colorScheme === "ordinal" && items.length > MAX_ORDINAL) chartWarn(`BarList (ordinal) shows at most ${MAX_ORDINAL} distinct steps; later rows reuse the strongest.`);

  const max = Math.max(0, ...items.map((i) => i.value));
  const ramp = colorScheme === "ordinal" ? ordinalColors(items.length) : [CHART_COLORS[0]];
  const masked = maskValues && valueFormat === "money";
  const hasSecondary = items.some((i) => i.secondary != null);
  const state = isLoading ? "loading" : items.length === 0 ? "empty" : "ready";

  return (
    <div
      className={cx("pt-bar-list", className)}
      data-state={state}
      data-secondary={hasSecondary ? "true" : undefined}
      data-selectable={onSelect ? "true" : undefined}
      aria-busy={isLoading || undefined}
      {...rest}
    >
      {state === "loading" && (
        <>
          <div className="pt-bar-list__skeleton" aria-hidden="true">
            {Array.from({ length: SKELETON_ROWS }, (_, i) => (
              <Skeleton key={i} height={8} radius="pill" />
            ))}
          </div>
          <VisuallyHidden role="status">{`Loading ${title}`}</VisuallyHidden>
        </>
      )}
      {state === "empty" && <EmptyState className="pt-bar-list__empty" size="sm" icon="chart" title={emptyText} headingLevel={4} />}
      {state === "ready" && (
        <ul className="pt-bar-list__list" aria-label={title}>
          {items.map((item, index) => {
            const value = Math.max(0, item.value);
            const share = max > 0 ? (value / max) * 100 : 0;
            // Computed geometry and series token, passed as custom properties.
            const vars = {
              "--pt-bar-list-share": `${Math.round(share * 10) / 10}%`,
              "--pt-bar-list-color": ramp[Math.min(index, ramp.length - 1)],
            } as CSSProperties;
            const exact = masked ? MASKED_SPOKEN : formatChartValue(item.value, valueFormat, currency);
            // Accessible name "Label: ₹4,20,000, 12 trips" from hidden text; the visual columns are aria-hidden
            // except a node secondary (e.g. Money), which speaks for itself after the comma.
            const textSecondary = typeof item.secondary === "string" || typeof item.secondary === "number";
            const name = `${item.label}: ${exact}${textSecondary ? `, ${item.secondary}` : item.secondary != null ? ", " : ""}`;
            const content = (
              <>
                <VisuallyHidden>{name}</VisuallyHidden>
                <span className="pt-bar-list__label" title={item.label} aria-hidden="true">
                  {item.icon && <Icon name={item.icon} size="sm" />}
                  <span className="pt-bar-list__label-text">{item.label}</span>
                </span>
                <span className="pt-bar-list__track" aria-hidden="true">
                  <span className="pt-bar-list__fill" />
                </span>
                <span className="pt-bar-list__value" aria-hidden="true">
                  {masked ? MASKED_VALUE : formatChartTick(item.value, valueFormat, currency)}
                </span>
                {hasSecondary && (
                  <span className="pt-bar-list__secondary" aria-hidden={textSecondary ? "true" : undefined}>
                    {item.secondary}
                  </span>
                )}
              </>
            );
            return (
              <li key={item.id} className="pt-bar-list__item" style={vars}>
                {onSelect ? (
                  <button type="button" className="pt-bar-list__row" disabled={value === 0} onClick={() => onSelect(item)}>
                    {content}
                  </button>
                ) : (
                  <div className="pt-bar-list__row">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
