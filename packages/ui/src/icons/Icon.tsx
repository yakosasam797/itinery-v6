import type { SVGProps } from "react";
import { cx } from "../utils/cx";
import type { IconName } from "./names";
import { ICON_REGISTRY } from "./registry";

export type IconSize = "xs" | "sm" | "md" | "nav" | "lg" | "xl";

export interface IconProps extends Omit<SVGProps<SVGSVGElement>, "children" | "name" | "fill" | "stroke" | "strokeWidth"> {
  /** Name from the closed Paryatech icon set. */
  name: IconName;
  /** Token-backed size: xs 12 · sm 14 · md 16 · nav 17 · lg 18 · xl 20. Defaults to `md`. */
  size?: IconSize;
  /**
   * Accessible label. Omit for decorative icons next to visible text (the default);
   * provide it only when the icon is the only thing conveying meaning.
   */
  label?: string;
}

/**
 * Renders an icon from the closed Paryatech set: 24×24 grid, round caps/joins,
 * stroked with currentColor at --pt-icon-stroke, sized by --pt-size-icon-* tokens.
 * Decorative (aria-hidden) unless `label` is given, in which case it is role="img".
 */
export function Icon({ name, size = "md", label, className, ...rest }: IconProps) {
  // Record<IconName, IconDef> guarantees a def for typed callers; the fallback
  // guards untyped (JS / CMS-driven) callers passing an unknown name.
  const def = ICON_REGISTRY[name] as (typeof ICON_REGISTRY)[IconName] | undefined;
  return (
    <svg
      viewBox="0 0 24 24"
      fill={def?.fill ? "currentColor" : "none"}
      stroke={def?.fill ? "none" : "currentColor"}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={cx("pt-icon", `pt-icon--${size}`, className)}
      data-icon={name}
      data-weight={def?.weight}
      aria-hidden={label ? undefined : true}
      role={label ? "img" : undefined}
      aria-label={label}
      focusable="false"
      {...rest}
    >
      {def ? def.paths : <rect data-fallback="" x="4" y="4" width="16" height="16" rx="3" strokeDasharray="3 3" />}
    </svg>
  );
}
