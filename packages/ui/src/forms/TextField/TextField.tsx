import type { InputHTMLAttributes, ReactNode, Ref } from "react";
import { useId } from "react";
import type { IconName } from "../../icons";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";
import { Control } from "../shared/Control";

export interface TextFieldProps
  extends FieldBaseProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, "size" | "prefix" | "className"> {
  /** Decorative icon inside the start of the input (e.g. "user", "mail", "map-pin"). */
  leadingIcon?: IconName;
  /** Short fixed text before the value, e.g. "https://". */
  prefix?: string;
  /** Unit or short text after the value, e.g. "nights", "%". */
  suffix?: ReactNode;
  /** md = 38px form input (default); sm = 32px for dense tables and popovers. */
  size?: "md" | "sm";
  /** JetBrains Mono value — for codes and identifiers (e.g. a generated vendor code). */
  mono?: boolean;
  /** Called with the new string value. `onChange` still fires. */
  onValueChange?: (value: string) => void;
  ref?: Ref<HTMLInputElement>;
}

/**
 * Labelled single-line text input (38px). Native input attributes go to the
 * <input>; `className` places the whole field.
 */
export function TextField({
  label,
  hint,
  error,
  optional,
  span,
  className,
  leadingIcon,
  prefix,
  suffix,
  size = "md",
  mono,
  id,
  type = "text",
  disabled,
  readOnly,
  required,
  onChange,
  onValueChange,
  "aria-describedby": ariaDescribedBy,
  ref,
  ...rest
}: TextFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const invalid = hasError(error);

  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} optional={optional} required={required} span={span} className={className}>
      <Control
        size={size}
        leadingIcon={leadingIcon}
        prefix={prefix}
        suffix={suffix}
        invalid={invalid}
        disabled={disabled}
        readOnly={readOnly}
        mono={mono}
      >
        <input
          ref={ref}
          id={inputId}
          type={type}
          className="pt-control__input"
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={fieldDescribedBy(inputId, { hint, error }, ariaDescribedBy)}
          onChange={(event) => {
            onChange?.(event);
            onValueChange?.(event.target.value);
          }}
          {...rest}
        />
      </Control>
    </Field>
  );
}
