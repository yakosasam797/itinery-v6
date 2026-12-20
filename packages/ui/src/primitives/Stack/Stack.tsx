import type { HTMLAttributes } from "react";
import { cx } from "../../utils/cx";

/** Space-scale step → `var(--pt-space-<gap>)` (0 · 2 · 4 · 6 · 8 · 10 · 12 · 14 · 16 · 20 · 24 · 28 · 32 · 40 · 48 · 56px). */
export type StackGap = "0" | "0-5" | "1" | "1-5" | "2" | "2-5" | "3" | "3-5" | "4" | "5" | "6" | "7" | "8" | "10" | "12" | "14";
export type StackDirection = "row" | "column";
export type StackAlign = "start" | "center" | "end" | "stretch" | "baseline";
export type StackJustify = "start" | "center" | "end" | "between";

export interface StackProps extends HTMLAttributes<HTMLElement> {
  /** column (default) stacks vertically; row lays children side by side. */
  direction?: StackDirection;
  /** Gap between children as a space-scale step. Default "2" (8px). */
  gap?: StackGap;
  /** Cross-axis alignment. Omitted = stretch (flex default). */
  align?: StackAlign;
  /** Main-axis distribution. Omitted = start. */
  justify?: StackJustify;
  /** Let children wrap onto new lines (rows of chips or tags). */
  wrap?: boolean;
  /** ul / ol for lists of items (bullets and list padding are removed). */
  as?: "div" | "ul" | "ol";
}

/**
 * Flex layout for a few children inside a region (a row of actions, a column of cards, a wrap of tags).
 * Replaces ad-hoc `<div style={{ display: "flex", gap }}>` wrappers. Page regions come from templates;
 * form layout from FormGrid / FormSection.
 */
export function Stack({ direction = "column", gap = "2", align, justify, wrap = false, as: Tag = "div", className, ...rest }: StackProps) {
  return (
    <Tag
      className={cx(
        "pt-stack",
        `pt-stack--${direction}`,
        `pt-stack--gap-${gap}`,
        align && `pt-stack--align-${align}`,
        justify && `pt-stack--justify-${justify}`,
        wrap && "pt-stack--wrap",
        Tag !== "div" && "pt-stack--list",
        className,
      )}
      {...rest}
    />
  );
}
