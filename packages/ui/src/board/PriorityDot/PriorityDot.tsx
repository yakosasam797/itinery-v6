import type { HTMLAttributes } from "react";
import type { IconName } from "../../icons";
import { Tooltip } from "../../primitives";
import { cx } from "../../utils/cx";

export type PriorityLevel = "urgent" | "high" | "medium" | "low";

/** Priority vocabulary: label, FilterMenu/Menu icon and sort rank (0 = most urgent). */
export const PRIORITY_LEVELS: Record<PriorityLevel, { label: string; icon: IconName; rank: number }> = {
  urgent: { label: "Urgent", icon: "alert-circle", rank: 0 },
  high: { label: "High", icon: "arrow-up", rank: 1 },
  medium: { label: "Medium", icon: "minus", rank: 2 },
  low: { label: "Low", icon: "arrow-down", rank: 3 },
};
export const PRIORITY_LEVEL_IDS = Object.keys(PRIORITY_LEVELS) as PriorityLevel[];

export interface PriorityDotProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  priority: PriorityLevel;
  appearance?: "default" | "card";
}

/**
 * 8px priority dot (urgent red, high amber, medium blue, low hollow) named "High priority" with a tooltip.
 * Colour is never the only cue: the name is announced and shown on hover.
 */
export function PriorityDot({ priority, appearance = "default", className, ...rest }: PriorityDotProps) {
  const name = `${PRIORITY_LEVELS[priority].label} priority`;
  return (
    <Tooltip content={name}>
      <span role="img" aria-label={name} tabIndex={-1} className={cx("pt-priority-dot", className)} data-priority={priority} data-appearance={appearance} {...rest} />
    </Tooltip>
  );
}
