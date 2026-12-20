import type { CSSProperties, HTMLAttributes } from "react";
import { cx } from "../../utils/cx";

export type MeterTone = "accent" | "primary" | "success" | "warning" | "danger";

export interface MeterProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  value: number;
  max: number;
  /** Default `accent` (pink), used for credits. */
  tone?: MeterTone;
  /** Visible label above the bar; also the accessible name. Without it pass `aria-label`. */
  label?: string;
  /** Text shown at the end of the label row, e.g. "320 / 500". */
  valueText?: string;
  /** `sm` 4px (default) or `md` 6px. */
  size?: "sm" | "md";
}

/** Horizontal usage bar (credits, quotas, completion). Not for indeterminate progress → Spinner. */
export function Meter({ value, max, tone = "accent", label, valueText, size = "sm", className, ...rest }: MeterProps) {
  const safeMax = max > 0 ? max : 1;
  const clamped = Math.min(Math.max(value, 0), safeMax);
  const ratio = clamped / safeMax;
  const fill = { "--pt-meter-value": ratio } as CSSProperties;

  return (
    <div className={cx("pt-meter", `pt-meter--${tone}`, `pt-meter--${size}`, className)}>
      {(label || valueText) && (
        <div className="pt-meter__head" aria-hidden="true">
          {label && <span className="pt-meter__label">{label}</span>}
          {valueText && <span className="pt-meter__value">{valueText}</span>}
        </div>
      )}
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={safeMax}
        aria-valuenow={clamped}
        aria-valuetext={valueText}
        className="pt-meter__track"
        {...rest}
      >
        <span className="pt-meter__fill" style={fill} />
      </div>
    </div>
  );
}
