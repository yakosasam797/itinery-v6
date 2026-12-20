import type { ButtonHTMLAttributes, Ref } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";
import { CountBadge } from "../CountBadge/CountBadge";
import { Tooltip } from "../Tooltip/Tooltip";

export type IconButtonVariant = "primary" | "outline" | "ghost";
/** xs 28px (row "more"), sm 32px, md 36px (default: toolbar/topbar). */
export type IconButtonSize = "xs" | "sm" | "md";

export interface IconButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label"> {
  icon: IconName;
  /** Required accessible name; also the tooltip text. */
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  /**
   * `true`: small alert dot in the top-right corner. A number: a count chip there instead (danger tone,
   * "99+" above 99, nothing at 0) — e.g. the topbar bell. Put the count in `label` too ("Notifications, 12 unread").
   */
  badge?: boolean | number;
  /** Show `label` as a tooltip on hover/focus. Default true. */
  tooltip?: boolean;
  type?: "button" | "submit" | "reset";
  ref?: Ref<HTMLButtonElement>;
}

const ICON_SIZE = { xs: "md", sm: "md", md: "lg" } as const;

/** Square icon-only button with a required label. */
export function IconButton({
  icon,
  label,
  variant = "outline",
  size = "md",
  badge = false,
  tooltip = true,
  type = "button",
  className,
  ...rest
}: IconButtonProps) {
  const button = (
    <button
      type={type}
      aria-label={label}
      className={cx("pt-icon-button", `pt-icon-button--${variant}`, `pt-icon-button--${size}`, className)}
      {...rest}
    >
      <Icon name={icon} size={ICON_SIZE[size]} />
      {badge === true && <span className="pt-icon-button__badge" aria-hidden="true" />}
      {typeof badge === "number" && badge > 0 && <CountBadge count={badge} tone="danger" className="pt-icon-button__count" aria-hidden="true" />}
    </button>
  );
  return tooltip ? <Tooltip content={label}>{button}</Tooltip> : button;
}
