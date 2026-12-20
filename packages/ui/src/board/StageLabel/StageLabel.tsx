import type { HTMLAttributes } from "react";
import type { StatusTone } from "../../primitives";
import { cx } from "../../utils/cx";

export interface StageLabelProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** A board column or any configurable stage: `{ label, tone }`. */
  stage: { label: string; tone?: StatusTone };
  /** `md` 13.5/600 (column headers), `sm` 12.5/500 (table cells, previews). Default md. */
  size?: "sm" | "md";
}

/**
 * Tone dot + label for a workspace-configurable pipeline stage (New, Quoting, Vouchers pending).
 * Fixed domain statuses (booking, payment, vendor…) use StatusBadge instead.
 */
export function StageLabel({ stage, size = "md", className, ...rest }: StageLabelProps) {
  return (
    <span className={cx("pt-stage-label", `pt-stage-label--${size}`, className)} data-tone={stage.tone ?? "neutral"} {...rest}>
      <span className="pt-stage-label__dot" aria-hidden="true" />
      <span className="pt-stage-label__text">{stage.label}</span>
    </span>
  );
}
