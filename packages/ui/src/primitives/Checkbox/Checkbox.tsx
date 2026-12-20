import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Checkbox as RadixCheckbox } from "radix-ui";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";

type RootProps = ComponentProps<typeof RadixCheckbox.Root>;

export interface CheckboxProps
  extends Omit<RootProps, "checked" | "defaultChecked" | "onCheckedChange" | "asChild" | "children"> {
  checked: boolean | "indeterminate";
  /** Receives the next boolean state (indeterminate → true). */
  onCheckedChange?: (checked: boolean) => void;
  /** Visible label. Without it, pass `aria-label`. */
  label?: ReactNode;
  description?: ReactNode;
}

/** 18px checkbox, pink when checked or indeterminate. */
export function Checkbox({
  checked,
  onCheckedChange,
  label,
  description,
  id,
  className,
  disabled,
  ...rest
}: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descriptionId = description ? `${inputId}-description` : undefined;

  const control = (
    <RadixCheckbox.Root
      id={inputId}
      checked={checked}
      onCheckedChange={(next) => onCheckedChange?.(next === true)}
      disabled={disabled}
      aria-describedby={descriptionId}
      className={cx("pt-checkbox__box", !label && !description && className)}
      {...rest}
    >
      <RadixCheckbox.Indicator className="pt-checkbox__indicator">
        {checked === "indeterminate" ? <Icon name="minus" size="xs" /> : <Icon name="check" size="xs" />}
      </RadixCheckbox.Indicator>
    </RadixCheckbox.Root>
  );

  if (!label && !description) return control;

  return (
    <div className={cx("pt-checkbox", className)} data-disabled={disabled || undefined}>
      {control}
      <div className="pt-checkbox__text">
        {label && (
          <label className="pt-checkbox__label" htmlFor={inputId}>
            {label}
          </label>
        )}
        {description && (
          <span className="pt-checkbox__description" id={descriptionId}>
            {description}
          </span>
        )}
      </div>
    </div>
  );
}
