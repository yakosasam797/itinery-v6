import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "../../utils/cx";
import { normalizeTierHex } from "../shared/tierColor";

/** Agency colours are record data; semantic presets remain supported. */
export type TierBadgeColor = "person" | "work" | "warm" | "channel" | "neutral" | "success" | "warning" | "danger" | `#${string}`;
const presets = new Set(["person", "work", "warm", "channel", "neutral", "success", "warning", "danger"]);
export interface TierBadgeProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children" | "color" | "style"> {
  label: string;
  /** Semantic preset or a full #RRGGBB agency colour. Invalid values fall back to neutral. */
  color?: TierBadgeColor;
  size?: "sm" | "md";
}

/** The label stays readable in both themes; custom record colour belongs only to the outlined dot. */
export function TierBadge({ label, color = "neutral", size = "md", className, ...rest }: TierBadgeProps) {
  const custom = normalizeTierHex(color);
  const preset = custom ? "custom" : presets.has(color) ? color : "neutral";
  return (
    <span className={cx("pt-tier-badge", `pt-tier-badge--${preset}`, `pt-tier-badge--${size}`, className)} {...rest}>
      <span className="pt-tier-badge__dot" aria-hidden="true" style={custom ? { "--pt-tier-dot": custom } as CSSProperties : undefined} />
      <span className="pt-tier-badge__label" title={label}>{label}</span>
    </span>
  );
}
