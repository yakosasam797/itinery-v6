import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";
import type { GroupNameProps } from "../shared/groupName";
import { radioKeyDown } from "../shared/roving";

export type ChoiceChipOption = { value: string; label: string; icon?: IconName; disabled?: boolean };

export interface ChoiceChipsBaseProps
  extends Omit<HTMLAttributes<HTMLDivElement>, "role" | "defaultValue" | "onChange" | "aria-label" | "aria-labelledby"> {
  options: ChoiceChipOption[];
  value: string[];
  onValueChange: (value: string[]) => void;
  /** true (default): toggle any number (aria-pressed buttons). false: exactly one (radiogroup). */
  multiple?: boolean;
  disabled?: boolean;
}

/** Name the group with `aria-label` or `aria-labelledby` (a visible Field label) — at least one is required. */
export type ChoiceChipsProps = ChoiceChipsBaseProps & GroupNameProps;

/**
 * Soft-rect toggle chips for ≤ 8 visible options (service categories, trip
 * types). Pressed = pink soft. For longer lists use MultiSelect.
 */
export function ChoiceChips({
  options,
  value,
  onValueChange,
  multiple = true,
  disabled,
  className,
  onKeyDown,
  ...rest
}: ChoiceChipsProps) {
  const current = value[0] ?? "";
  const focusable = options.find((o) => o.value === current && !o.disabled)?.value ?? options.find((o) => !o.disabled)?.value;

  const toggle = (v: string) => {
    if (!multiple) {
      if (current !== v) onValueChange([v]);
      return;
    }
    onValueChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
  };

  return (
    <div
      role={multiple ? "group" : "radiogroup"}
      className={cx("pt-choice-chips", className)}
      aria-disabled={disabled || undefined}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (!multiple && !disabled) {
          radioKeyDown(
            event,
            options.map((o) => o.value),
            options.map((o) => Boolean(o.disabled)),
            current,
            (v) => toggle(v),
          );
        }
      }}
      {...rest}
    >
      {options.map((option) => {
        const on = value.includes(option.value);
        const optionDisabled = disabled || option.disabled;
        return (
          <button
            key={option.value}
            type="button"
            className="pt-choice-chip"
            data-value={option.value}
            data-state={on ? "on" : "off"}
            disabled={optionDisabled}
            {...(multiple
              ? { "aria-pressed": on }
              : { role: "radio", "aria-checked": on, tabIndex: option.value === focusable ? 0 : -1 })}
            onClick={() => toggle(option.value)}
          >
            {option.icon ? <Icon name={option.icon} size="sm" /> : null}
            <span>{option.label}</span>
          </button>
        );
      })}
    </div>
  );
}
