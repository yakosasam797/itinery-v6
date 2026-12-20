import type { InputHTMLAttributes, Ref } from "react";
import { useId, useRef, useState } from "react";
import { Popover, Select } from "radix-ui";
import { Icon } from "../../icons";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";
import { Control } from "../shared/Control";
import { useCivilField } from "../shared/useCivilField";
import type { SelectOption } from "../SelectField/SelectField";

export interface TimeFieldProps extends FieldBaseProps, Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "min" | "max" | "size" | "prefix" | "className"> {
  /** Civil local time HH:mm; kept separate from a date and timezone. */
  value?: string;
  onValueChange?: (value: string) => void;
  min?: string;
  max?: string;
  ref?: Ref<HTMLInputElement>;
}
const hours = Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, "0"));
const minutes = Array.from({ length: 60 }, (_, minute) => String(minute).padStart(2, "0"));
const seconds = (time: string) => Number(time.slice(0, 2)) * 3600 + Number(time.slice(3, 5)) * 60 + Number(time.split(":")[2] ?? 0);
/** Type an exact local time, or choose its hour and minute in the DS picker. */
export function TimeField({ label, hint, error, optional, span, className, value, onValueChange, onChange, onFocus, onBlur, onInvalid, onKeyDown, name, form, id, min, max, step, disabled, readOnly, required, "aria-describedby": ariaDescribedBy, ref, ...rest }: TimeFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const civil = useCivilField({ kind: "time", value, onValueChange, min, max, step, required, disabled, readOnly, ref });
  const current = civil.current;
  const shownError = hasError(error) ? error : civil.shownError;
  const [open, setOpen] = useState(false);
  const invalid = hasError(shownError);
  const hourRef = useRef<HTMLButtonElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const [pickerTime, setPickerTime] = useState("");
  const minuteCommitted = useRef(false);
  const numericStep = Number(step ?? 60);
  const stepSeconds = step === "any" ? 0 : Number.isFinite(numericStep) && numericStep > 0 ? numericStep : 60;
  const stepBase = min ? seconds(min) : 0;
  const allowed = (time: string) => {
    const withinBounds = min && max && min > max ? time >= min || time <= max : (!min || time >= min) && (!max || time <= max);
    return withinBounds && (!stepSeconds || (seconds(time) - stepBase) % stepSeconds === 0);
  };
  const validTimes = hours.flatMap((hour) => minutes.map((minute) => `${hour}:${minute}`).filter(allowed));
  const hourOptions = hours.map((hour) => ({ value: hour, label: hour, disabled: !validTimes.some((time) => time.startsWith(`${hour}:`)) }));
  const minuteOptions = minutes.map((minute) => ({ value: minute, label: minute, disabled: !allowed(`${pickerTime.slice(0, 2)}:${minute}`) }));
  const openPicker = (next: boolean) => {
    if (next) { minuteCommitted.current = false; setPickerTime(validTimes.includes(current) ? current : validTimes[0] ?? ""); }
    setOpen(next);
  };
  const chooseHour = (hour: string) => {
    const sameMinute = `${hour}:${pickerTime.slice(3, 5)}`;
    const next = allowed(sameMinute) ? sameMinute : validTimes.find((time) => time.startsWith(`${hour}:`));
    if (!next) return;
    setPickerTime(next);
    civil.choose(next);
  };
  const chooseMinute = (minute: string) => {
    const next = `${pickerTime.slice(0, 2)}:${minute}`;
    if (!allowed(next)) return;
    minuteCommitted.current = true;
    civil.choose(next);
    setPickerTime(next);
    setOpen(false);
  };
  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={shownError} optional={optional} required={required} span={span} className={className}>
      <span className="pt-date-range__validation" aria-hidden="true"><input ref={civil.nativeRef} type="time" name={name} form={form} value={civil.nativeValue} min={min} max={max} step={step} required={required} disabled={disabled} readOnly={readOnly} tabIndex={-1} onChange={() => {}} onInvalid={(event) => { event.preventDefault(); civil.invalid(); }} /></span>
      <Popover.Root open={open} onOpenChange={openPicker}>
        <Control leadingIcon="clock" invalid={invalid} disabled={disabled} readOnly={readOnly}>
          <input ref={civil.setInputRef} id={inputId} form={form} type="text" inputMode="numeric" placeholder="HH:mm" className="pt-control__input pt-time-input" value={civil.display} disabled={disabled} readOnly={readOnly} required={required} aria-required={required || undefined} aria-invalid={invalid || undefined} aria-describedby={fieldDescribedBy(inputId, { hint, error: shownError }, ariaDescribedBy)} onChange={(event) => { onChange?.(event); civil.change(event.target.value); }} onFocus={(event) => { civil.focus(); onFocus?.(event); }} onBlur={(event) => { civil.blur(); onBlur?.(event); }} onInvalid={(event) => { event.preventDefault(); civil.invalid(); onInvalid?.(event); }} onKeyDown={(event) => { onKeyDown?.(event); if (event.key === "ArrowDown" && !event.defaultPrevented && !disabled && !readOnly) { event.preventDefault(); openPicker(true); } }} {...rest} />
          <Popover.Trigger ref={triggerRef} type="button" className="pt-time-picker-trigger" disabled={disabled || readOnly} aria-label={typeof label === "string" ? `Choose ${label.toLowerCase()}` : "Choose time"}>
            <Icon name="chevron-down" size="sm" />
          </Popover.Trigger>
        </Control>
        <Popover.Portal>
          <Popover.Content align="end" sideOffset={6} collisionPadding={8} className="pt-date-picker pt-time-picker" aria-label="Time picker" onOpenAutoFocus={(event) => { event.preventDefault(); hourRef.current?.focus(); }} onCloseAutoFocus={(event) => { event.preventDefault(); triggerRef.current?.focus(); }}>
            <div className="pt-time-picker__parts">
              <TimePartSelect triggerRef={hourRef} label="Hours" value={pickerTime.slice(0, 2)} options={hourOptions} onSelect={chooseHour} disabled={!validTimes.length} />
              <TimePartSelect label="Minutes" value={pickerTime.slice(3, 5)} options={minuteOptions} onSelect={chooseMinute} disabled={!validTimes.length} onCloseAutoFocus={(event) => { if (minuteCommitted.current) { event.preventDefault(); triggerRef.current?.focus(); } }} />
            </div>
            {!validTimes.length && <p className="pt-time-picker__empty" role="status">No times match the allowed interval.</p>}
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}

/** Public SelectField only emits changed values. A picker must also commit its already-previewed
 * hour/minute (especially an empty 00:00), so use its shared Radix anatomy with reselection handlers. */
function TimePartSelect({ label, value, options, onSelect, disabled, triggerRef, onCloseAutoFocus }: {
  label: string; value: string; options: SelectOption[]; onSelect: (value: string) => void;
  disabled: boolean; triggerRef?: Ref<HTMLButtonElement>; onCloseAutoFocus?: (event: Event) => void;
}) {
  const id = useId();
  return <Field label={label} htmlFor={id}>
    <Select.Root value={value} onValueChange={onSelect} disabled={disabled}>
      <Select.Trigger ref={triggerRef} id={id} className="pt-control pt-control--trigger">
        <span className="pt-control__value"><Select.Value placeholder="—" /></span>
        <Select.Icon asChild><Icon name="chevron-down" size="md" className="pt-control__chevron" /></Select.Icon>
      </Select.Trigger>
      <Select.Portal>
        <Select.Content position="popper" sideOffset={6} collisionPadding={8} className="pt-listbox-popover pt-select__content" onCloseAutoFocus={onCloseAutoFocus}>
          <Select.Viewport className="pt-listbox">
            {options.map((option) => <Select.Item key={option.value} value={option.value} disabled={option.disabled} className="pt-option"
              onPointerUp={() => { if (!option.disabled && option.value === value) onSelect(option.value); }}
              onKeyDown={(event) => { if (!option.disabled && option.value === value && (event.key === "Enter" || event.key === " ")) onSelect(option.value); }}>
              <span className="pt-option__text"><Select.ItemText>{option.label}</Select.ItemText></span>
              <Select.ItemIndicator className="pt-option__check"><Icon name="check" size="sm" /></Select.ItemIndicator>
            </Select.Item>)}
          </Select.Viewport>
        </Select.Content>
      </Select.Portal>
    </Select.Root>
  </Field>;
}
