import type { HTMLAttributes } from "react";
import { createFormatters } from "@paryatech/format";
import { cx } from "../../utils/cx";

export type CountBadgeTone = "neutral" | "selected" | "danger";

export interface CountBadgeProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  count: number;
  /** `selected` for the active tab/nav item; `danger` for overdue/alerts. */
  tone?: CountBadgeTone;
  /** Counts above this show as "99+". Default 99. */
  max?: number;
  /** Render nothing when `count` is 0 (e.g. an "Unread" nav count that only appears when there is something new). */
  hideZero?: boolean;
}

const formatters = createFormatters();

/** Small mono count next to tabs, nav items, filter triggers and group headings. */
export function CountBadge({ count, tone = "neutral", max = 99, hideZero = false, className, ...rest }: CountBadgeProps) {
  if (hideZero && count === 0) return null;
  const text = count > max ? `${formatters.number(max)}+` : formatters.number(count);
  return (
    <span className={cx("pt-count-badge", `pt-count-badge--${tone}`, className)} {...rest}>
      {text}
    </span>
  );
}
