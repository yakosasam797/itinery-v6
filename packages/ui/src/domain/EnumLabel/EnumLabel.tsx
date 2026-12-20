import type { HTMLAttributes } from "react";
import type { IconName } from "../../icons";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";

export type EnumLabelSize = "sm" | "md";

export interface EnumLabelProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  icon: IconName;
  label: string;
  /** `sm` for table cells (14px icon, 12.5px/600); `md` elsewhere (16px icon, 13.5px/600). Default `md`. */
  size?: EnumLabelSize;
}

/**
 * Icon + label for one value of a closed vocabulary. The base of ServiceTypeLabel,
 * VendorTypeLabel, CustomerTypeLabel and QueryTypeLabel — prefer those; use EnumLabel
 * directly only for a domain map without its own label (e.g. IMPORTANT_DATE_TYPES).
 */
export function EnumLabel({ icon, label, size = "md", className, ...rest }: EnumLabelProps) {
  return (
    <span className={cx("pt-enum-label", `pt-enum-label--${size}`, className)} {...rest}>
      <Icon name={icon} size={size === "sm" ? "sm" : "md"} className="pt-enum-label__icon" />
      <span className="pt-enum-label__label">{label}</span>
    </span>
  );
}
