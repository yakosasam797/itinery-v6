import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";
import type { GroupNameProps } from "../shared/groupName";
import { radioKeyDown } from "../shared/roving";

export type SegmentedOption = { value: string; label: string; icon?: IconName; count?: number; disabled?: boolean };

export interface SegmentedControlBaseProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "role" | "defaultValue" | "onChange" | "aria-label" | "aria-labelledby"> {
  options: SegmentedOption[];
  value: string;
  onValueChange: (value: string) => void;
  /** sm = 28px; md = 32px (default); toolbar = 36px beside search and filters. */
  size?: "sm" | "md" | "toolbar";
  disabled?: boolean;
}

/** Name the track with `aria-label` ("View", "Period") or `aria-labelledby` (a visible label) — at least one is required. */
export type SegmentedControlProps = SegmentedControlBaseProps & GroupNameProps;

/**
 * 2–5 mutually exclusive view modes in one track (List | Grid, Week | Month).
 * Switches a view in place; for page sections use TabBar.
 */
export function SegmentedControl({
  options,
  value,
  onValueChange,
  size = "md",
  disabled,
  className,
  onKeyDown,
  ...rest
}: SegmentedControlProps) {
  const focusable = options.find((o) => o.value === value && !o.disabled)?.value ?? options.find((o) => !o.disabled)?.value;

  return (
    <div
      role="radiogroup"
      className={cx("pt-segmented", `pt-segmented--${size}`, className)}
      aria-disabled={disabled || undefined}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (disabled) return;
        radioKeyDown(
          event,
          options.map((o) => o.value),
          options.map((o) => Boolean(o.disabled)),
          value,
          (v) => {
            if (v !== value) onValueChange(v);
          },
        );
      }}
      {...rest}
    >
      {options.map((option) => {
        const on = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={option.value === focusable ? 0 : -1}
            className="pt-segmented__item"
            data-value={option.value}
            data-state={on ? "on" : "off"}
            disabled={disabled || option.disabled}
            onClick={() => {
              if (!on) onValueChange(option.value);
            }}
          >
            {option.icon ? <Icon name={option.icon} size="sm" /> : null}
            <span>{option.label}</span>
            {option.count !== undefined ? <span className="pt-segmented__count">{option.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}
