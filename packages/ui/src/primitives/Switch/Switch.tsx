import { useId } from "react";
import type { ComponentProps, ReactNode } from "react";
import { Switch as RadixSwitch } from "radix-ui";
import { cx } from "../../utils/cx";

type RootProps = ComponentProps<typeof RadixSwitch.Root>;

export interface SwitchProps
  extends Omit<RootProps, "checked" | "defaultChecked" | "onCheckedChange" | "asChild" | "children"> {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Visible label (to the right). Without it, pass `aria-label`. */
  label?: ReactNode;
  description?: ReactNode;
}

/** On/off setting that applies immediately. For form choices submitted later use Checkbox. */
export function Switch({ checked, onCheckedChange, label, description, id, className, disabled, ...rest }: SwitchProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descriptionId = description ? `${inputId}-description` : undefined;

  const control = (
    <RadixSwitch.Root
      id={inputId}
      checked={checked}
      onCheckedChange={onCheckedChange}
      disabled={disabled}
      aria-describedby={descriptionId}
      className={cx("pt-switch__track", !label && !description && className)}
      {...rest}
    >
      <RadixSwitch.Thumb className="pt-switch__thumb" />
    </RadixSwitch.Root>
  );

  if (!label && !description) return control;

  return (
    <div className={cx("pt-switch", className)} data-disabled={disabled || undefined}>
      {control}
      <div className="pt-switch__text">
        {label && (
          <label className="pt-switch__label" htmlFor={inputId}>
            {label}
          </label>
        )}
        {description && (
          <span className="pt-switch__description" id={descriptionId}>
            {description}
          </span>
        )}
      </div>
    </div>
  );
}
