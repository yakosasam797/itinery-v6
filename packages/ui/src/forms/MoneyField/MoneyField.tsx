import type { InputHTMLAttributes, Ref } from "react";
import { useId, useMemo, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";
import { Control } from "../shared/Control";

export interface MoneyFieldProps
  extends FieldBaseProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "size" | "prefix" | "className" | "inputMode"> {
  /** Amount in major units (rupees, not paise); null when empty. */
  value: number | null;
  onValueChange: (value: number | null) => void;
  /** ISO 4217 code. Defaults to "INR". Only sets the symbol and allowed decimals. */
  currency?: string;
  /** Formatting locale. Defaults to "en-IN" (lakh grouping). */
  locale?: string;
  ref?: Ref<HTMLInputElement>;
}

const LOCALE = "en-IN";

/** Currency symbol ("₹") and the number of minor-unit digits (2) for a currency. */
export function currencyInfo(currency: string, locale = LOCALE): { symbol: string; decimals: number } {
  try {
    const format = new Intl.NumberFormat(locale, { style: "currency", currency, currencyDisplay: "narrowSymbol" });
    const symbol = format.formatToParts(0).find((part) => part.type === "currency")?.value ?? currency;
    return { symbol, decimals: format.resolvedOptions().maximumFractionDigits ?? 2 };
  } catch {
    return { symbol: currency, decimals: 2 };
  }
}

/**
 * Keeps digits and the first decimal point, trims to `decimals` fraction digits.
 * "12,34,567.891" → "1234567.89".
 */
export function sanitizeMoneyInput(text: string, decimals = 2): string {
  let out = "";
  let seenPoint = false;
  let fraction = 0;
  for (const ch of text) {
    if (ch >= "0" && ch <= "9") {
      if (seenPoint) {
        if (fraction >= decimals) continue;
        fraction += 1;
      }
      out += ch;
    } else if (ch === "." && !seenPoint && decimals > 0) {
      seenPoint = true;
      out += ch;
    }
  }
  return out;
}

/** Parses sanitized input into a number in major units; "" or "." → null. */
export function parseMoneyInput(text: string, decimals = 2): number | null {
  const clean = sanitizeMoneyInput(text, decimals);
  if (clean === "" || clean === ".") return null;
  const n = Number(clean);
  return Number.isFinite(n) ? n : null;
}

/** Group the integer part without discarding a trailing point or fractional zeroes. */
export function formatMoneyDraft(text: string, locale = LOCALE, decimals = 2): string {
  const clean = sanitizeMoneyInput(text, decimals);
  if (!clean) return "";
  const [integer, fraction] = clean.split(".");
  const grouped = integer ? new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(BigInt(integer)) : "";
  return grouped + (fraction !== undefined ? `.${fraction}` : "");
}

function caretAfterDigits(text: string, count: number): number {
  if (count <= 0) return 0;
  let seen = 0;
  for (let index = 0; index < text.length; index += 1) {
    if (/[0-9.]/.test(text[index]!)) seen += 1;
    if (seen === count) return index + 1;
  }
  return text.length;
}

/**
 * Labelled amount input: currency symbol prefix, right-aligned mono value.
 * Accepts digits and one decimal point; shows lakh grouping (12,34,567.5) as digits are typed.
 */
export function MoneyField({
  label,
  hint,
  error,
  optional,
  span,
  className,
  value,
  onValueChange,
  currency = "INR",
  locale = LOCALE,
  id,
  disabled,
  readOnly,
  required,
  placeholder = "0",
  onFocus,
  onBlur,
  onChange,
  onKeyDown,
  "aria-describedby": ariaDescribedBy,
  ref,
  ...rest
}: MoneyFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const invalid = hasError(error);
  const { symbol, decimals } = useMemo(() => currencyInfo(currency, locale), [currency, locale]);
  const formatters = useMemo(() => createFormatters({ locale, currency }), [locale, currency]);
  // null = not editing: display the formatted value. A string = the raw text being typed.
  const [draft, setDraft] = useState<string | null>(null);
  const display = draft ?? (value === null || !Number.isFinite(value) ? "" : formatters.number(value));

  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} optional={optional} required={required} span={span} className={className}>
      <Control prefix={symbol} invalid={invalid} disabled={disabled} readOnly={readOnly} mono align="end" className="pt-money-control">
        <input
          ref={ref}
          id={inputId}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          className="pt-control__input"
          value={display}
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={fieldDescribedBy(inputId, { hint, error }, ariaDescribedBy)}
          onFocus={(event) => {
            if (!readOnly) setDraft(value === null ? "" : formatMoneyDraft(String(value), locale, decimals));
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setDraft(null);
            onBlur?.(event);
          }}
          onChange={(event) => {
            const input = event.currentTarget;
            const raw = input.value;
            const beforeCaret = sanitizeMoneyInput(raw.slice(0, input.selectionStart ?? raw.length), decimals).length;
            const clean = sanitizeMoneyInput(raw, decimals);
            const formatted = formatMoneyDraft(clean, locale, decimals);
            setDraft(formatted);
            // Restore by digit position, so inserted grouping never jumps the caret to the end.
            input.value = formatted;
            const caret = caretAfterDigits(formatted, beforeCaret);
            input.setSelectionRange(caret, caret);
            onChange?.(event);
            const next = parseMoneyInput(clean, decimals);
            if (next !== value) onValueChange(next);
          }}
          onKeyDown={(event) => {
            onKeyDown?.(event);
            if (event.defaultPrevented) return;
            const input = event.currentTarget;
            const start = input.selectionStart;
            if (start === null || start !== input.selectionEnd) return;
            // A grouping comma is punctuation, so deletion crosses it to the adjacent digit.
            if (event.key === "Backspace" && start > 1 && input.value[start - 1] === ",") input.setSelectionRange(start - 2, start);
            if (event.key === "Delete" && input.value[start] === ",") input.setSelectionRange(start, start + 2);
          }}
          {...rest}
        />
      </Control>
    </Field>
  );
}
