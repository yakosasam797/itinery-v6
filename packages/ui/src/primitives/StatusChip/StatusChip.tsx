import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

/** Status tones. `info` and `neutral` are both slate; `neutral` is quieter. */
export type StatusTone = "success" | "warning" | "danger" | "info" | "neutral";

export interface StatusChipProps extends HTMLAttributes<HTMLSpanElement> {
  tone: StatusTone;
  /** Leading dot in currentColor. Default true. */
  dot?: boolean;
  /** `md` 28px (default), `sm` 22px for dense cells. */
  size?: "sm" | "md";
  children: ReactNode;
}

/**
 * Pill showing a status label with a tone. For domain statuses (vendor, booking,
 * payment…) use `StatusBadge`, which picks the canonical label and tone.
 */
export function StatusChip({ tone, dot = true, size = "md", className, children, ...rest }: StatusChipProps) {
  return (
    <span className={cx("pt-status-chip", `pt-status-chip--${tone}`, `pt-status-chip--${size}`, className)} {...rest}>
      {dot && <span className="pt-status-chip__dot" aria-hidden="true" />}
      <span className="pt-status-chip__label">{children}</span>
    </span>
  );
}
