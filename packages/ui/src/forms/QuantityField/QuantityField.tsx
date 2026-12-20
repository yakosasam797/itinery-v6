import type { InputHTMLAttributes, KeyboardEvent, Ref } from "react";
import { useId, useState } from "react";
import { createFormatters } from "@paryatech/format";
import { IconButton } from "../../primitives";
import { cx } from "../../utils/cx";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";

// Experimental. Signature in docs/contracts/API.md § forms.
export interface QuantityFieldProps
  extends FieldBaseProps,
    Omit<
      InputHTMLAttributes<HTMLInputElement>,
      "type" | "value" | "defaultValue" | "size" | "prefix" | "className" | "min" | "max" | "step" | "onChange" | "inputMode"
    > {
  /** Whole number shown in the field. */
  value: number;
  onValueChange: (value: number) => void;
  /** Lowest value (the − button disables there). Default 0. */
  min?: number;
  /** Highest value (the + button disables there). Default 99. */
  max?: number;
  /** Amount one press of − / + or an arrow key changes. Default 1. */
  step?: number;
  /**
   * Counted noun, e.g. `{ one: "adult", other: "adults" }`: the spoken value becomes "2 adults" and the buttons
   * "Fewer adults" / "More adults". Without it the label text is used.
   */
  unit?: { one: string; other: string };
  /**
   * stacked (default): label above a 38px stepper that fills its grid column (forms).
   * inline: label + hint on the left, a compact 32px stepper on the right (rows in pickers such as PaxSelector).
   */
  layout?: "stacked" | "inline";
  ref?: Ref<HTMLInputElement>;
}

const fmt = createFormatters();

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Labelled whole-number stepper: − / + buttons around a mono value the user can also type.
 * The input is a spinbutton (ArrowUp/Down ± step, PageUp/Down ± 5 steps, Home/End = min/max); typing
 * is clamped to min–max on blur. Buttons stay out of the tab order — the input owns the keyboard.
 */
export function QuantityField({
  label,
  hint,
  error,
  optional,
  span,
  className,
  value,
  onValueChange,
  min = 0,
  max = 99,
  step = 1,
  unit,
  layout = "stacked",
  id,
  disabled,
  readOnly,
  required,
  onBlur,
  onKeyDown,
  "aria-describedby": ariaDescribedBy,
  ref,
  ...rest
}: QuantityFieldProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const invalid = hasError(error);
  const [draft, setDraft] = useState<string | null>(null);
  const noun = unit?.other ?? (typeof label === "string" ? label.toLowerCase() : "value");
  const spoken = unit ? `${fmt.number(value)} ${value === 1 ? unit.one : unit.other}` : undefined;
  const locked = disabled || readOnly;

  const set = (next: number) => {
    const clamped = clamp(Math.round(next), min, max);
    if (clamped !== value) onValueChange(clamped);
  };

  const keyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    onKeyDown?.(event);
    if (event.defaultPrevented || locked) return;
    const moves: Record<string, number | "min" | "max"> = {
      ArrowUp: step,
      ArrowDown: -step,
      PageUp: step * 5,
      PageDown: -step * 5,
      Home: "min",
      End: "max",
    };
    const move = moves[event.key];
    if (move === undefined) return;
    event.preventDefault();
    setDraft(null);
    set(move === "min" ? min : move === "max" ? max : value + move);
  };

  const control = (
    <div
      className={cx("pt-quantity-field__control", layout === "inline" && "pt-quantity-field__control--sm")}
      data-invalid={invalid || undefined}
      data-disabled={disabled || undefined}
    >
      <IconButton
        icon="minus"
        label={`Fewer ${noun}`}
        variant="ghost"
        size={layout === "inline" ? "xs" : "sm"}
        tooltip={false}
        tabIndex={-1}
        disabled={locked || value <= min}
        onClick={() => set(value - step)}
      />
      <input
        ref={ref}
        id={inputId}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        role="spinbutton"
        className="pt-quantity-field__input"
        value={draft ?? String(value)}
        disabled={disabled}
        readOnly={readOnly}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuetext={spoken}
        aria-required={required || undefined}
        aria-invalid={invalid || undefined}
        aria-describedby={fieldDescribedBy(inputId, { hint, error }, ariaDescribedBy)}
        onChange={(event) => {
          const digits = event.target.value.replace(/\D/g, "").slice(0, 4);
          setDraft(digits);
          if (digits !== "") set(Number(digits));
        }}
        onBlur={(event) => {
          if (draft === "") set(min);
          setDraft(null);
          onBlur?.(event);
        }}
        onKeyDown={keyDown}
        {...rest}
      />
      <IconButton
        icon="plus"
        label={`More ${noun}`}
        variant="ghost"
        size={layout === "inline" ? "xs" : "sm"}
        tooltip={false}
        tabIndex={-1}
        disabled={locked || value >= max}
        onClick={() => set(value + step)}
      />
    </div>
  );

  return (
    <Field
      label={label}
      htmlFor={inputId}
      hint={hint}
      error={error}
      optional={optional}
      required={required}
      span={span}
      className={cx("pt-quantity-field", `pt-quantity-field--${layout}`, className)}
    >
      {control}
    </Field>
  );
}
