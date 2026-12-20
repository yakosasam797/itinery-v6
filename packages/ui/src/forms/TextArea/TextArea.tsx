import type { Ref, TextareaHTMLAttributes } from "react";
import { useId } from "react";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";
import { Control } from "../shared/Control";

export interface TextAreaProps
  extends FieldBaseProps,
    Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, "className"> {
  /** Visible rows before scrolling. Defaults to 3. The user can resize vertically. */
  rows?: number;
  /** Called with the new string value. `onChange` still fires. */
  onValueChange?: (value: string) => void;
  ref?: Ref<HTMLTextAreaElement>;
}

/** Labelled multi-line text input for notes, addresses and descriptions. */
export function TextArea({
  label,
  hint,
  error,
  optional,
  span,
  className,
  id,
  rows = 3,
  disabled,
  readOnly,
  required,
  onChange,
  onValueChange,
  "aria-describedby": ariaDescribedBy,
  ref,
  ...rest
}: TextAreaProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const invalid = hasError(error);

  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} optional={optional} required={required} span={span} className={className}>
      <Control multiline invalid={invalid} disabled={disabled} readOnly={readOnly}>
        <textarea
          ref={ref}
          id={inputId}
          rows={rows}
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
