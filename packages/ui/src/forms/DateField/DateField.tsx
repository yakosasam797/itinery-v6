import type { InputHTMLAttributes, Ref } from "react";
import { useId, useRef, useState } from "react";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";
import { Popover } from "radix-ui";
import { MiniCalendar } from "../../calendar/MiniCalendar/MiniCalendar";
import { Icon } from "../../icons";
import { useCivilField } from "../shared/useCivilField";
import { Control } from "../shared/Control";

export interface DateFieldProps
  extends FieldBaseProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "min" | "max" | "size" | "prefix" | "className"> {
  /** At-rest date and bounds copy; numeric keeps dd/mm/yyyy. Default text. */
  displayFormat?: "text" | "numeric";
  /** Civil date "YYYY-MM-DD" ("" when empty). Never an instant. */
  value?: string;
  onValueChange?: (value: string) => void;
  /** Earliest allowed civil date, "YYYY-MM-DD". */
  min?: string;
  /** Latest allowed civil date, "YYYY-MM-DD". */
  max?: string;
  ref?: Ref<HTMLInputElement>;
}

/**
 * Labelled civil date (YYYY-MM-DD) — travel dates, due dates, birth dates.
 * An editable dd/mm/yyyy text input with a DS calendar popover; the value never carries a timezone.
 */
export function DateField({
  label,
  displayFormat = "text",
  hint,
  error,
  optional,
  span,
  className,
  value,
  onValueChange,
  onChange,
  onClick,
  onFocus,
  onBlur,
  onInvalid,
  name,
  form,
  step,
  onKeyDown,
  min,
  max,
  id,
  disabled,
  readOnly,
  required,
  "aria-describedby": ariaDescribedBy,
  ref,
  ...rest
}: DateFieldProps) {
  const autoId = useId();
  const [open, setOpen] = useState(false);
  const calendarRef = useRef<HTMLDivElement>(null);
  const civil = useCivilField({ kind: "date", dateDisplayFormat: displayFormat, value, onValueChange, min, max, step, required, disabled, readOnly, ref });
  const current = civil.current;
  const shownError = hasError(error) ? error : civil.shownError;
  const inputId = id ?? autoId;
  const invalid = hasError(shownError);

  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={shownError} optional={optional} required={required} span={span} className={className}>
      <span className="pt-date-range__validation" aria-hidden="true"><input ref={civil.nativeRef} type="date" name={name} form={form} value={civil.nativeValue} min={min} max={max} step={step} required={required} disabled={disabled} readOnly={readOnly} aria-hidden="true" tabIndex={-1} onChange={() => {}} onInvalid={(event) => { event.preventDefault(); civil.invalid(); }} /></span>
      <Popover.Root open={open} onOpenChange={setOpen}>
      <Control leadingIcon="calendar" invalid={invalid} disabled={disabled} readOnly={readOnly} className="pt-date-control">
        <input
          ref={civil.setInputRef}
          id={inputId}
          form={form}
          type="text"
          inputMode="numeric"
          placeholder="dd/mm/yyyy"
          className="pt-control__input pt-date-input"
          value={civil.display}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={fieldDescribedBy(inputId, { hint, error: shownError }, ariaDescribedBy)}
          onChange={(event) => {
            onChange?.(event);
            civil.change(event.target.value);
          }}
          onClick={onClick}
          onFocus={(event) => { civil.focus(); onFocus?.(event); }}
          onBlur={(event) => { civil.blur(); onBlur?.(event); }}
          onInvalid={(event) => { event.preventDefault(); civil.invalid(); onInvalid?.(event); }}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (event.key === "ArrowDown" && !event.defaultPrevented && !readOnly && !disabled) { event.preventDefault(); setOpen(true); }
          }}
          {...rest}
        />
        <Popover.Trigger type="button" className="pt-time-picker-trigger" disabled={disabled || readOnly} aria-label={typeof label === "string" ? `Choose ${label.toLowerCase()}` : "Choose date"}><Icon name="chevron-down" size="sm" /></Popover.Trigger>
      </Control>
      <Popover.Portal>
        <Popover.Content ref={calendarRef} onOpenAutoFocus={(event) => { event.preventDefault(); calendarRef.current?.querySelector<HTMLButtonElement>('[role="gridcell"][tabindex="0"]')?.focus(); }} align="end" sideOffset={6} collisionPadding={8} className="pt-date-picker" aria-label="Date picker">
          <MiniCalendar aria-label="Choose date" value={current || null} min={min} max={max} onValueChange={(date) => { civil.choose(date); setOpen(false); }} />
        </Popover.Content>
      </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}
