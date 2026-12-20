import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";
import { RadioGroup as RadixRadioGroup } from "radix-ui";
import { cx } from "../../utils/cx";

export interface RadioOption {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
}

type RootProps = ComponentProps<typeof RadixRadioGroup.Root>;

export interface RadioGroupProps
  extends Omit<RootProps, "value" | "defaultValue" | "onValueChange" | "orientation" | "asChild" | "children"> {
  value: string;
  onValueChange: (value: string) => void;
  options: RadioOption[];
  orientation?: "vertical" | "horizontal";
  /** Accessible name when there is no visible group label (e.g. from a Field). */
  "aria-label"?: string;
}

/** Single choice from a short, always-visible list (≤ 5 options). */
export function RadioGroup({
  value,
  onValueChange,
  options,
  orientation = "vertical",
  className,
  ...rest
}: RadioGroupProps) {
  const baseId = useId();
  return (
    <RadixRadioGroup.Root
      value={value}
      onValueChange={onValueChange}
      orientation={orientation}
      className={cx("pt-radio-group", `pt-radio-group--${orientation}`, className)}
      {...rest}
    >
      {options.map((option, index) => {
        const id = `${baseId}-${index}`;
        const descriptionId = option.description ? `${id}-description` : undefined;
        return (
          <div key={option.value} className="pt-radio" data-disabled={option.disabled || undefined}>
            <RadixRadioGroup.Item
              id={id}
              value={option.value}
              disabled={option.disabled}
              aria-describedby={descriptionId}
              className="pt-radio__control"
            >
              <RadixRadioGroup.Indicator className="pt-radio__indicator" />
            </RadixRadioGroup.Item>
            <div className="pt-radio__text">
              <label className="pt-radio__label" htmlFor={id}>
                {option.label}
              </label>
              {option.description && (
                <span className="pt-radio__description" id={descriptionId}>
                  {option.description}
                </span>
              )}
            </div>
          </div>
        );
      })}
    </RadixRadioGroup.Root>
  );
}
