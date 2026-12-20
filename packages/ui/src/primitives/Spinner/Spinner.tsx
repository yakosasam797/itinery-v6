import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";

export type SpinnerSize = "sm" | "md";
export type SpinnerVariant = "loader" | "refresh";

export interface SpinnerProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** `sm` 14px, `md` 16px (default). */
  size?: SpinnerSize;
  /** Loader arc for initial waits; refresh arrow for updating existing content. */
  variant?: SpinnerVariant;
  /**
   * Accessible label announced as a status. Omit when the spinner sits inside a
   * control that already communicates busy state (e.g. `Button loading`).
   */
  label?: string;
}

/** Rotating loader icon. Inherits currentColor. */
export function Spinner({ size = "md", variant = "loader", label, className, ...rest }: SpinnerProps) {
  return (
    <span
      className={cx("pt-spinner", `pt-spinner--${size}`, `pt-spinner--${variant}`, className)}
      role={label ? "status" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      {...rest}
    >
      <Icon name={variant === "refresh" ? "refresh" : "loader"} size={size} />
    </span>
  );
}
