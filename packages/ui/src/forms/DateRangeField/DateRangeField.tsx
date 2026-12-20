import type { ReactNode } from "react";
import { useId, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { createFormatters } from "@paryatech/format";
import { MiniCalendar } from "../../calendar/MiniCalendar/MiniCalendar";
import { addDays, todayCivil } from "../../calendar/civil";
import { Icon } from "../../icons";
import { Button } from "../../primitives";
import { cx } from "../../utils/cx";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";

export type DateRangeValue = { from?: string; to?: string };
export interface DateRangeFieldProps extends FieldBaseProps {
  value: DateRangeValue;
  onValueChange: (value: DateRangeValue) => void;
  fromLabel?: string;
  toLabel?: string;
  min?: string;
  max?: string;
  orderError?: ReactNode;
  /** Review compositions: one calendar in a form, toolbar, inline, presets or endpoint trigger. */
  variant?: "field" | "compact" | "inline" | "presets" | "endpoints";
  disabled?: boolean;
  required?: boolean;
  id?: string;
}
export function isDateRangeReversed({ from, to }: DateRangeValue): boolean {
  return Boolean(from && to && to < from);
}
const fmt = createFormatters();

/** One calendar: choose the start, then the end of the whole civil-date range. */
export function DateRangeField({ label, hint, error, optional, span, className, value, onValueChange, fromLabel = "Start date", toLabel = "End date", min, max, orderError = "End date must be on or after the start date.", variant = "presets", disabled, required, id }: DateRangeFieldProps) {
  const autoId = useId();
  const baseId = id ?? autoId;
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const endTriggerRef = useRef<HTMLButtonElement>(null);
  const returnFocusRef = useRef<HTMLButtonElement>(null);
  const inlineRef = useRef<HTMLFieldSetElement>(null);
  const calendarRef = useRef<HTMLDivElement>(null);
  const [submitted, setSubmitted] = useState(false);
  const [selectingEnd, setSelectingEnd] = useState(false);
  const missingRequired = required && (!value.from || !value.to);
  const belowMin = min && [value.from, value.to].some((date) => date && date < min);
  const aboveMax = max && [value.from, value.to].some((date) => date && date > max);
  const boundsError = belowMin ? `Choose dates on or after ${fmt.date(min!)}.` : aboveMax ? `Choose dates on or before ${fmt.date(max!)}.` : undefined;
  const shownError = hasError(error) ? error : isDateRangeReversed(value) ? orderError : submitted && missingRequired ? "Choose a start and end date." : submitted ? boundsError : undefined;
  const invalid = hasError(shownError);
  const complete = value.from && value.to && !isDateRangeReversed(value);
  const display = complete ? variant === "compact" && value.from!.slice(0, 7) === value.to!.slice(0, 7) ? `${Number(value.from!.slice(8))}–${fmt.dayMonth(value.to!)}` : fmt.dateRange(value.from!, value.to!) : value.from ? `${fmt.date(value.from)} → ${value.to ? fmt.date(value.to) : toLabel}` : `${fromLabel} → ${toLabel}`;
  const selectDay = (date: string) => {
    if (!selectingEnd || !value.from) {
      onValueChange({ from: date });
      setSelectingEnd(true);
      return;
    }
    onValueChange(date < value.from ? { from: date, to: value.from } : { from: value.from, to: date });
    setSelectingEnd(false);
    setOpen(false);
  };
  const openFor = (end: boolean) => { returnFocusRef.current = end ? endTriggerRef.current : triggerRef.current; setSelectingEnd(end); setOpen(true); };
  const calendarValue = selectingEnd ? value.to ?? value.from ?? null : value.from ?? null;
  const range = complete ? { from: value.from!, to: value.to! } : undefined;
  const nights = complete ? Math.round((Date.parse(value.to!) - Date.parse(value.from!)) / 86400000) : null;
  const presetStart = value.from ?? todayCivil();
  const weekday = new Date(`${presetStart}T00:00:00Z`).getUTCDay();
  const weekend = addDays(presetStart, (6 - weekday + 7) % 7);
  const presets = [{ label: "Weekend", from: weekend, to: addDays(weekend, 2) }, { label: "1 week", from: presetStart, to: addDays(presetStart, 7) }];
  const picker = <>
    <div className="pt-date-picker__instruction" aria-live="polite">{selectingEnd ? `Choose ${toLabel.toLowerCase()}` : `Choose ${fromLabel.toLowerCase()}`}</div>
    {variant === "presets" && <div className="pt-date-picker__presets" role="group" aria-label="Date range presets">{presets.map((preset) => <Button key={preset.label} size="sm" variant="secondary" disabled={Boolean((min && preset.from < min) || (max && preset.to > max))} onClick={() => { onValueChange({ from: preset.from, to: preset.to }); setSelectingEnd(false); setOpen(false); }}>{preset.label}</Button>)}</div>}
    <MiniCalendar aria-label="Choose date range" value={calendarValue} range={range} selectionMode="range" min={min} max={max} onValueChange={selectDay} />
    <div className="pt-date-picker__footer">
      <span>{variant === "inline" && nights !== null ? `${fmt.number(nights)} ${nights === 1 ? "night" : "nights"}` : `${value.from ? fmt.date(value.from) : fromLabel} → ${value.to ? fmt.date(value.to) : toLabel}`}</span>
      <Button variant="ghost" size="sm" disabled={disabled || (!value.from && !value.to)} onClick={() => { onValueChange({}); setSelectingEnd(false); }}>Clear</Button>
    </div>
  </>;
  const description = fieldDescribedBy(baseId, { hint, error: shownError });
  return (
    <Field label={label} htmlFor={baseId} hint={hint} error={shownError} optional={optional} required={required} span={span} className={cx(className, variant === "compact" && "pt-date-range-field--compact")}>
      <span className="pt-date-range__validation" aria-hidden="true">
        {(["from", "to"] as const).map((part) => <input key={part} type="date" value={value[part] ?? ""} min={part === "to" && value.from ? (!min || value.from > min ? value.from : min) : min} max={part === "from" && value.to ? (!max || value.to < max ? value.to : max) : max} required={required} disabled={disabled} tabIndex={-1} onChange={() => {}} onInvalid={(event) => { event.preventDefault(); setSubmitted(true); (inlineRef.current ?? triggerRef.current)?.focus(); }} />)}
      </span>
      {variant === "inline" ? <fieldset id={baseId} disabled={disabled} className="pt-date-picker pt-date-picker--inline" aria-label={typeof label === "string" ? label : "Date range"} aria-describedby={description} aria-invalid={invalid || undefined} tabIndex={-1} ref={inlineRef}>{picker}</fieldset> :
      <Popover.Root open={open} onOpenChange={(next) => { setOpen(next); if (next) { returnFocusRef.current = triggerRef.current; setSelectingEnd(Boolean(value.from && !value.to)); } }}>
        {variant === "endpoints" ? <Popover.Anchor asChild><div className="pt-date-range__endpoints" data-invalid={invalid || undefined}>
          <button ref={triggerRef} id={baseId} type="button" disabled={disabled} className="pt-control pt-control--trigger" aria-label={`${typeof label === "string" ? label : "Date range"}: ${fromLabel}`} aria-expanded={open && !selectingEnd} aria-describedby={description} aria-invalid={invalid || undefined} onClick={() => openFor(false)}><span><span className="pt-date-range__endpoint-label">{fromLabel}</span><span>{value.from ? fmt.date(value.from) : "Choose date"}</span></span></button>
          <button ref={endTriggerRef} type="button" disabled={disabled} className="pt-control pt-control--trigger" aria-label={`${typeof label === "string" ? label : "Date range"}: ${toLabel}`} aria-expanded={open && selectingEnd} aria-describedby={description} aria-invalid={invalid || undefined} onClick={() => openFor(true)}><span><span className="pt-date-range__endpoint-label">{toLabel}</span><span>{value.to ? fmt.date(value.to) : "Choose date"}</span></span></button>
        </div></Popover.Anchor> : <Popover.Trigger ref={triggerRef} id={baseId} type="button" disabled={disabled} className={cx("pt-control", "pt-control--trigger", "pt-date-range", `pt-date-range--${variant}`)} data-invalid={invalid || undefined} data-disabled={disabled || undefined} aria-invalid={invalid || undefined} aria-describedby={description} title={variant === "compact" && complete ? fmt.dateRange(value.from!, value.to!) : undefined}>
          <Icon name="calendar" size="md" className="pt-control__icon" /><span className={cx("pt-date-range__value", !value.from && "pt-control__placeholder")}>{display}</span><Icon name="chevron-down" size="sm" className="pt-control__chevron" />
        </Popover.Trigger>}
        <Popover.Portal><Popover.Content ref={calendarRef} onOpenAutoFocus={(event) => { event.preventDefault(); calendarRef.current?.querySelector<HTMLButtonElement>('[role="gridcell"][tabindex="0"]')?.focus(); }} onCloseAutoFocus={(event) => { event.preventDefault(); (returnFocusRef.current ?? triggerRef.current)?.focus(); }} align={variant === "compact" ? "end" : "start"} sideOffset={6} collisionPadding={8} className="pt-date-picker" aria-label={typeof label === "string" ? `${label} calendar` : "Date range calendar"}>{picker}</Popover.Content></Popover.Portal>
      </Popover.Root>}
    </Field>
  );
}
