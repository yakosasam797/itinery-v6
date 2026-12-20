import type { HTMLAttributes } from "react";
import { cx } from "../../utils/cx";

export interface DividerProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  orientation?: "horizontal" | "vertical";
}

/** 1px hairline separator. Vertical dividers stretch to the height of a flex row. */
export function Divider({ orientation = "horizontal", className, ...rest }: DividerProps) {
  if (orientation === "vertical") {
    return (
      <span
        role="separator"
        aria-orientation="vertical"
        className={cx("pt-divider", "pt-divider--vertical", className)}
        {...rest}
      />
    );
  }
  return <hr className={cx("pt-divider", "pt-divider--horizontal", className)} {...rest} />;
}
