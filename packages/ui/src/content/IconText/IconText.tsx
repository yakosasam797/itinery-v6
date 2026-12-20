import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";

export interface IconTextProps extends HTMLAttributes<HTMLSpanElement> {
  /** Context icon, e.g. "map-pin" for a location, "calendar" for a date. Decorative. */
  icon: IconName;
  children: ReactNode;
}

/** Inline icon + complete wrapping text for meta rows. Inherits font size and colour; table cells use IconTextCell. */
export function IconText({ icon, className, children, ...rest }: IconTextProps) {
  return (
    <span className={cx("pt-icon-text", className)} {...rest}>
      <Icon name={icon} size="sm" className="pt-icon-text__icon" />
      <span className="pt-icon-text__label">{children}</span>
    </span>
  );
}
