import type { HTMLAttributes } from "react";
import { cx } from "../../utils/cx";

export interface VisuallyHiddenProps extends HTMLAttributes<HTMLElement> {
  /** span (default) for phrasing content; div when the hidden content is a block (e.g. a data table for a chart). */
  as?: "span" | "div";
}

/**
 * Text for screen readers only (`.pt-visually-hidden`): "(opens in a new tab)", ", changed", a live region.
 * The 1px clipped box is anchored to its containing block's top-left, so hidden text deep inside a
 * scrolling table or board never grows the document. Never wrap focusable content in it.
 */
export function VisuallyHidden({ as: Tag = "span", className, ...rest }: VisuallyHiddenProps) {
  return <Tag className={cx("pt-visually-hidden", className)} {...rest} />;
}
