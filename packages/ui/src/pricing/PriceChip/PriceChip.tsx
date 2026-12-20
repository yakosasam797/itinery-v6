import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { cx } from "../../utils/cx";
import { formatPercent, formatRate } from "../format";
import { changePercent } from "../model";

/** none = not compared; new = no previous price. */
export type PriceChipTrend = "up" | "down" | "same" | "new" | "none";

export interface PriceChipProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Current amount in major units. */
  value: number;
  /** The same price in the compared version. undefined → no comparison; null → it did not exist ("New"). */
  previous?: number | null;
  /**
   * Which direction is good news. "down" (default) for vendor costs — a cheaper contract is
   * green; "up" for sell prices or margins.
   */
  goodDirection?: "down" | "up";
  /** Label of the compared version for the accessible text, e.g. "v3". */
  previousLabel?: string;
  currency?: string;
  size?: "sm" | "md";
}

export function priceTrend(value: number, previous: number | null | undefined): PriceChipTrend {
  if (previous === undefined) return "none";
  if (previous === null) return "new";
  if (value > previous) return "up";
  if (value < previous) return "down";
  return "same";
}

/**
 * A price with its change against a previous version: "₹7,600 ↑ 8.6%". The tone follows
 * `goodDirection` (cost up = warning, cost down = success). Internal pricing only.
 */
export function PriceChip({ value, previous, goodDirection = "down", previousLabel, currency, size = "md", className, ...rest }: PriceChipProps) {
  const trend = priceTrend(value, previous);
  const pct = changePercent(value, previous);
  const tone = trend === "up" || trend === "down" ? (trend === goodDirection ? "success" : "warning") : "neutral";
  const against = previousLabel ? ` from ${previousLabel}` : "";
  const sr =
    trend === "none" ? ""
      : trend === "new" ? "new price"
        : trend === "same" ? `unchanged${against}`
          : `${trend} ${formatPercent(pct ?? 0, true)}${against} (${formatRate(previous ?? 0, currency)})`;

  return (
    <span className={cx("pt-price-chip", `pt-price-chip--${size}`, className)} data-trend={trend} data-tone={tone} {...rest}>
      <span className="pt-price-chip__amount">{formatRate(value, currency)}</span>
      {trend !== "none" && (
        <span className="pt-price-chip__delta" aria-hidden="true">
          {trend === "new" && "New"}
          {trend === "same" && <Icon name="minus" size="xs" />}
          {(trend === "up" || trend === "down") && (
            <>
              <Icon name={trend === "up" ? "arrow-up" : "arrow-down"} size="xs" />
              {formatPercent(pct ?? 0, true)}
            </>
          )}
        </span>
      )}
      {sr && <VisuallyHidden>, {sr}</VisuallyHidden>}
    </span>
  );
}
