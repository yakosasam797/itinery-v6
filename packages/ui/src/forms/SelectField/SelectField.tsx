import type { Ref } from "react";
import { useId, useState } from "react";
import { Select } from "radix-ui";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";

/** One choice in SelectField, Combobox and MultiSelect. `value` must be a non-empty string. */
export type SelectOption = {
  value: string;
  label: string;
  icon?: IconName;
  description?: string;
  disabled?: boolean;
};

export interface SelectFieldProps extends FieldBaseProps {
  options: SelectOption[];
  /** Controlled value. Use "" (or omit) for "nothing selected" — the placeholder shows. */
  value?: string;
  defaultValue?: string;
  onValueChange?: (value: string) => void;
  placeholder?: string;
  disabled?: boolean;
  required?: boolean;
  /** Form field name (renders a hidden native select for form submission). */
  name?: string;
  id?: string;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * Labelled single choice from a short, fixed list (≤ ~15 options). Radix Select
 * styled as a 38px input with a chevron; options show icon, description and a check.
 */
export function SelectField({
  label,
  hint,
  error,
  optional,
  span,
  className,
  options,
  value,
  defaultValue,
  onValueChange,
  placeholder = "Select…",
  disabled,
  required,
  name,
  id,
  ref,
}: SelectFieldProps) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const invalid = hasError(error);
  const [innerValue, setInnerValue] = useState(defaultValue ?? "");
  const current = value ?? innerValue;
  const selected = options.find((option) => option.value === current);

  return (
    <Field label={label} htmlFor={triggerId} hint={hint} error={error} optional={optional} required={required} span={span} className={className}>
      <Select.Root
        value={current}
        onValueChange={(next) => {
          setInnerValue(next);
          onValueChange?.(next);
        }}
        disabled={disabled}
        required={required}
        name={name}
      >
        <Select.Trigger
          ref={ref}
          id={triggerId}
          className="pt-control pt-control--trigger"
          aria-invalid={invalid || undefined}
          aria-required={required || undefined}
          aria-describedby={fieldDescribedBy(triggerId, { hint, error })}
        >
          <span className="pt-control__value">
            {selected?.icon ? <Icon name={selected.icon} size="md" /> : null}
            <Select.Value placeholder={<span className="pt-control__placeholder">{placeholder}</span>} />
          </span>
          <Select.Icon asChild>
            <Icon name="chevron-down" size="md" className="pt-control__chevron" />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content position="popper" sideOffset={6} collisionPadding={8} className="pt-listbox-popover pt-select__content">
            <Select.Viewport className="pt-listbox">
              {options.map((option) => (
                <Select.Item key={option.value} value={option.value} disabled={option.disabled} className="pt-option">
                  {option.icon ? <Icon name={option.icon} size="md" /> : null}
                  <span className="pt-option__text">
                    <Select.ItemText>{option.label}</Select.ItemText>
                    {option.description ? <span className="pt-option__description">{option.description}</span> : null}
                  </span>
                  <Select.ItemIndicator className="pt-option__check">
                    <Icon name="check" size="sm" />
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </Field>
  );
}
