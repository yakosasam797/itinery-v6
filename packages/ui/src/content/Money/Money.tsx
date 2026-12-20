import type { HTMLAttributes } from "react";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { cx } from "../../utils/cx";
import { formatters } from "../shared/format";

export type MoneyTone = "default" | "success" | "danger" | "muted";

/** sm 12 (was-prices, meta lines) · md 13.5 (default: tables, cards) · lg 15 (totals) · xl fluid 18–22 (headline amounts). */
export type MoneySize = "sm" | "md" | "lg" | "xl";

export interface MoneyProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** Amount in major units (rupees), e.g. 420100 → "₹4,20,100". */
  value: number;
  /** ISO 4217 code. Default INR (workspace default). */
  currency?: string;
  /** success = received/settled, danger = overdue/owed, muted = secondary amounts (was-price, per-person breakdowns). */
  tone?: MoneyTone;
  /** Type size from the mono/heading scale. Default `md` (the table/card size). */
  size?: MoneySize;
  /**
   * Strikethrough for a previous price ("was ₹4,20,100"). The amount is wrapped in `<s>` and screen readers
   * hear "was" before it (visually hidden), since strikethrough itself is not announced.
   */
  struck?: boolean;
  /**
   * `auto` (default) shows paise only when non-zero: "₹4,20,100", "₹4,20,100.50".
   * `always` keeps two decimals: invoices, ledgers, totals that must line up.
   */
  decimals?: "auto" | "always";
  /**
   * `compact` shows "₹4.2L" / "₹1.2Cr" for column totals, chips and KPIs; the exact amount is the
   * tooltip (`title`) and the screen-reader text. Default `standard`.
   */
  notation?: "standard" | "compact";
  /**
   * Privacy screen ("hide amounts" eye button): shows "••••" at the same size and announces "Amount hidden".
   * The amount is not rendered anywhere (no title, no data attribute). Not for cost hiding — cost figures are absent.
   */
  masked?: boolean;
}

/** Money in mono tabular figures with Indian grouping, via @paryatech/format. */
export function Money({
  value,
  currency,
  tone = "default",
  size = "md",
  struck = false,
  decimals = "auto",
  notation = "standard",
  masked = false,
  className,
  ...rest
}: MoneyProps) {
  if (masked) {
    return (
      <span className={cx("pt-money", "pt-money--masked", size !== "md" && `pt-money--${size}`, className)} {...rest}>
        <span aria-hidden="true">••••</span>
        <VisuallyHidden>Amount hidden</VisuallyHidden>
      </span>
    );
  }
  const text = formatters(currency).money(value, { minimumFractionDigits: decimals === "always" ? 2 : 0 });
  const rootClass = cx(
    "pt-money",
    notation === "compact" && "pt-money--compact",
    size !== "md" && `pt-money--${size}`,
    tone !== "default" && `pt-money--${tone}`,
    struck && "pt-money--struck",
    className,
  );
  const was = struck ? <VisuallyHidden>was </VisuallyHidden> : null;
  if (notation === "compact") {
    const compact = formatters(currency).compactMoney(value);
    return (
      <span className={rootClass} data-value={value} title={text} {...rest}>
        {struck ? <s aria-hidden="true">{compact}</s> : <span aria-hidden="true">{compact}</span>}
        <VisuallyHidden>{struck ? `was ${text}` : text}</VisuallyHidden>
      </span>
    );
  }
  return (
    <span className={rootClass} data-value={value} {...rest}>
      {was}
      {struck ? <s className="pt-money__struck">{text}</s> : text}
    </span>
  );
}
