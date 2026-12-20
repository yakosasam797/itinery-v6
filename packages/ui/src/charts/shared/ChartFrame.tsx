import { createContext, useContext } from "react";
import type { CSSProperties, HTMLAttributes, ReactNode } from "react";
import { EmptyState } from "../../data";
import { Skeleton } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { cx } from "../../utils/cx";
import { chartWarn } from "./dev";
import { MASKED_SPOKEN, MASKED_VALUE } from "./format";
import type { ChartHeight } from "./types";

// ---- ChartCard → chart context -------------------------------------------------------

export interface ChartCardContextValue {
  title: string;
  description?: string;
  loading?: boolean;
}

/** A chart inside a ChartCard takes its accessible name from the card title. */
export const ChartCardContext = createContext<ChartCardContextValue | null>(null);

/** Accessible name: explicit `title`, else the enclosing ChartCard's title (plus its description and loading state). */
export function useChartTitle(title: string | undefined, fallback: string): { title: string; description?: string; loading: boolean } {
  const card = useContext(ChartCardContext);
  const resolved = title ?? card?.title;
  if (!resolved) chartWarn(`${fallback} needs a \`title\` (its accessible name) when it is not inside a ChartCard.`);
  return { title: resolved ?? fallback, description: card?.description, loading: card?.loading ?? false };
}

// ---- pieces --------------------------------------------------------------------------

export interface LegendItem {
  id: string;
  label: ReactNode;
  color: string;
  /** Right-aligned mono value (donut legend). */
  value?: string;
  /** Muted share after the value, e.g. "42%". */
  share?: string;
  /** The item is focused in the chart (donut hover/keyboard). */
  active?: boolean;
}

export function ChartLegend({ items, layout = "inline" }: { items: LegendItem[]; layout?: "inline" | "list" }) {
  return (
    <ul className={cx("pt-chart__legend", `pt-chart__legend--${layout}`)} aria-label="Legend">
      {items.map((item) => (
        <li key={item.id} className="pt-chart__legend-item" data-active={item.active ? "true" : undefined}>
          {/* Swatch colour is a computed series token, passed as a custom property. */}
          <span className="pt-chart__swatch" style={{ "--pt-chart-swatch": item.color } as CSSProperties} aria-hidden="true" />
          <span className="pt-chart__legend-label">{item.label}</span>
          {item.value != null && <span className="pt-chart__legend-value">{item.value}</span>}
          {item.share != null && <span className="pt-chart__legend-share">{item.share}</span>}
        </li>
      ))}
    </ul>
  );
}

export interface ChartTableData {
  /** Column headers; the first names the row header column ("Month", "Service type"). */
  head: string[];
  rows: { key: string; cells: string[] }[];
}

/** Exact values for screen readers (the SVG is one role="img" with a summary description). */
function ChartTable({ caption, table }: { caption: string; table: ChartTableData }) {
  return (
    // Tables ignore the 1px box of .pt-visually-hidden, so the wrapper carries it.
    <VisuallyHidden as="div">
      <table>
      <caption>{caption}</caption>
      <thead>
        <tr>
          {table.head.map((h, i) => (
            <th key={`${h}-${i}`} scope="col">
              {h}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {table.rows.map((row) => (
          <tr key={row.key}>
            {row.cells.map((cell, i) =>
              i === 0 ? (
                <th key={i} scope="row">
                  {cell}
                </th>
              ) : (
                <td key={i}>{cell}</td>
              ),
            )}
          </tr>
        ))}
      </tbody>
      </table>
    </VisuallyHidden>
  );
}

// ---- tooltip body --------------------------------------------------------------------

export interface TooltipRow {
  key: string;
  label: string;
  value: string;
  color?: string;
  active?: boolean;
}

/** A tooltip value cell: the formatted value, or "••••" (spoken "Amount hidden") under maskValues. */
function TooltipValue({ value, masked }: { value: string; masked?: boolean }) {
  return (
    <span className="pt-chart-tooltip__value">
      {masked ? (
        <>
          <span aria-hidden="true">{MASKED_VALUE}</span>
          <VisuallyHidden>{MASKED_SPOKEN}</VisuallyHidden>
        </>
      ) : (
        value
      )}
    </span>
  );
}

/**
 * Tooltip content styled like a Paryatech surface card: period title, swatch rows, mono values.
 * `masked` (maskValues) replaces every value and the total; callers pass no real values then.
 */
export function ChartTooltipBody({ title, rows, total, masked }: { title: string; rows: TooltipRow[]; total?: string; masked?: boolean }) {
  return (
    <div className="pt-chart-tooltip__content">
      <div className="pt-chart-tooltip__title">{title}</div>
      <div className="pt-chart-tooltip__rows">
        {rows.map((row) => (
          <div key={row.key} className="pt-chart-tooltip__row" data-active={row.active ? "true" : undefined}>
            {row.color ? (
              <span className="pt-chart__swatch" style={{ "--pt-chart-swatch": row.color } as CSSProperties} aria-hidden="true" />
            ) : (
              <span aria-hidden="true" />
            )}
            <span className="pt-chart-tooltip__label">{row.label}</span>
            <TooltipValue value={row.value} masked={masked} />
          </div>
        ))}
        {total != null && (
          <div className="pt-chart-tooltip__row pt-chart-tooltip__row--total">
            <span aria-hidden="true" />
            <span className="pt-chart-tooltip__label">Total</span>
            <TooltipValue value={total} masked={masked} />
          </div>
        )}
      </div>
    </div>
  );
}

// ---- frame ---------------------------------------------------------------------------

export interface ChartFrameProps extends Omit<HTMLAttributes<HTMLDivElement>, "title" | "children"> {
  kind: "line" | "area" | "bar" | "donut";
  title: string;
  height: ChartHeight;
  loading?: boolean;
  empty: boolean;
  emptyText: string;
  legend?: ReactNode;
  /** Legend above the plot (series charts) or beside it (donut, via CSS). */
  legendPosition?: "top" | "side";
  table: ChartTableData;
  /** The library chart plus any HTML overlays positioned over the plot. */
  children: ReactNode;
}

/**
 * Shared chart chrome: fixed plot height (tokens), loading skeleton, empty state,
 * legend and the screen-reader data table. Consumers never see this; each chart owns
 * its closed props and passes them through here.
 */
export function ChartFrame({
  kind,
  title,
  height,
  loading = false,
  empty,
  emptyText,
  legend,
  legendPosition = "top",
  table,
  children,
  className,
  ...rest
}: ChartFrameProps) {
  const state = loading ? "loading" : empty ? "empty" : "ready";
  return (
    <div
      className={cx("pt-chart", `pt-chart--${kind}`, `pt-chart--h-${height}`, legendPosition === "side" && "pt-chart--legend-side", className)}
      data-state={state}
      aria-busy={loading || undefined}
      {...rest}
    >
      {state === "ready" && legendPosition === "top" && legend}
      <div className="pt-chart__body">
        <div className="pt-chart__plot">
          {state === "loading" && (
            <>
              <Skeleton className="pt-chart__skeleton" height="100%" radius="md" />
              <VisuallyHidden role="status">{`Loading ${title}`}</VisuallyHidden>
            </>
          )}
          {state === "empty" && <EmptyState className="pt-chart__empty" size="sm" icon="chart" title={emptyText} headingLevel={4} />}
          {state === "ready" && children}
        </div>
        {state === "ready" && legendPosition === "side" && legend}
      </div>
      {state === "ready" && <ChartTable caption={title} table={table} />}
    </div>
  );
}
