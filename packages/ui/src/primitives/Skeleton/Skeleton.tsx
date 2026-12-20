import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "../../utils/cx";

export type SkeletonRadius = "sm" | "md" | "pill";

export interface SkeletonProps extends Omit<HTMLAttributes<HTMLSpanElement>, "children"> {
  /** CSS length or px number. Default 100%. */
  width?: string | number;
  /** CSS length or px number. Default 1em-ish text line (12px). */
  height?: string | number;
  radius?: SkeletonRadius;
  /** Render N stacked text lines (last one shorter). */
  lines?: number;
}

const toLength = (value: string | number | undefined) => (typeof value === "number" ? `${value}px` : value);

/** Shimmering placeholder for content that is loading. Decorative (aria-hidden). */
export function Skeleton({ width, height, radius = "sm", lines, className, ...rest }: SkeletonProps) {
  // Geometry is passed through custom properties (allowed: computed values, not visual styling).
  const vars = {
    "--pt-skeleton-width": toLength(width),
    "--pt-skeleton-height": toLength(height),
  } as CSSProperties;

  if (lines && lines > 1) {
    return (
      <span className={cx("pt-skeleton-lines", className)} style={vars} aria-hidden="true" {...rest}>
        {Array.from({ length: lines }, (_, index) => (
          <span key={index} className={cx("pt-skeleton", `pt-skeleton--${radius}`)} data-last={index === lines - 1 || undefined} />
        ))}
      </span>
    );
  }

  return <span className={cx("pt-skeleton", `pt-skeleton--${radius}`, className)} style={vars} aria-hidden="true" {...rest} />;
}
