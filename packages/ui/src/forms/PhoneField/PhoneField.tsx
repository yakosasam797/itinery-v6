import type { InputHTMLAttributes, Ref } from "react";
import { useId, useState } from "react";
import { Popover } from "radix-ui";
import { Icon } from "../../icons";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";
import { FilterList } from "../shared/FilterList";

export type PhoneCountry = { code: string; label: string };

/** Dial codes offered by default. India first; then the markets Paryatech agencies sell most. */
export const PHONE_COUNTRY_CODES: readonly PhoneCountry[] = [
  { code: "+91", label: "India" },
  { code: "+971", label: "United Arab Emirates" },
  { code: "+65", label: "Singapore" },
  { code: "+44", label: "United Kingdom" },
  { code: "+1", label: "United States" },
  { code: "+61", label: "Australia" },
  { code: "+66", label: "Thailand" },
  { code: "+60", label: "Malaysia" },
  { code: "+977", label: "Nepal" },
  { code: "+94", label: "Sri Lanka" },
  { code: "+960", label: "Maldives" },
];

export interface PhoneFieldProps
  extends FieldBaseProps,
    Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "defaultValue" | "size" | "prefix" | "className"> {
  /** Dial code, e.g. "+91". */
  countryCode: string;
  onCountryCodeChange: (code: string) => void;
  /** National number as typed (digits and spaces). */
  value: string;
  onValueChange: (value: string) => void;
  /** Override the dial-code list. */
  countries?: readonly PhoneCountry[];
  /** Accessible name of the dial-code select. */
  countryCodeLabel?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  ref?: Ref<HTMLInputElement>;
}

/** Labelled phone number: dial-code select + national number in one 38px control. */
export function PhoneField({
  label,
  hint,
  error,
  optional,
  span,
  className,
  countryCode,
  onCountryCodeChange,
  value,
  onValueChange,
  onChange,
  countries = PHONE_COUNTRY_CODES,
  countryCodeLabel = "Country code",
  searchPlaceholder = "Search country or code",
  emptyText = "No countries found",
  id,
  disabled,
  readOnly,
  required,
  placeholder = "81234 56789",
  "aria-describedby": ariaDescribedBy,
  ref,
  ...rest
}: PhoneFieldProps) {
  const autoId = useId();
  const [open, setOpen] = useState(false);
  const inputId = id ?? autoId;
  const invalid = hasError(error);
  const known = countries.some((c) => c.code === countryCode);
  const list = known ? countries : [{ code: countryCode, label: countryCode }, ...countries];

  return (
    <Field label={label} htmlFor={inputId} hint={hint} error={error} optional={optional} required={required} span={span} className={className}>
      <div
        className="pt-control pt-phone"
        data-invalid={invalid || undefined}
        data-disabled={disabled || undefined}
        data-readonly={readOnly || undefined}
      >
        <Popover.Root open={open} onOpenChange={setOpen}>
          <Popover.Trigger type="button" disabled={disabled || readOnly} className="pt-phone__code" role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-controls={open ? `${inputId}-countries` : undefined} aria-label={countryCodeLabel}>
            <Icon name="phone" size="md" className="pt-control__icon" />
            <span className="pt-phone__code-value">{countryCode}</span>
            <Icon name="chevron-down" size="sm" className="pt-control__chevron" />
          </Popover.Trigger>
          <Popover.Portal>
            <Popover.Content align="start" sideOffset={6} collisionPadding={8} className="pt-listbox-popover pt-phone__menu">
              <FilterList
                options={list.map((country) => ({ value: country.code, label: country.label, description: country.code }))}
                isSelected={(code) => code === countryCode}
                onSelect={(code) => { onCountryCodeChange(code); setOpen(false); }}
                searchPlaceholder={searchPlaceholder}
                emptyText={emptyText}
                listLabel={countryCodeLabel}
                listId={`${inputId}-countries`}
              />
            </Popover.Content>
          </Popover.Portal>
        </Popover.Root>
        <input
          ref={ref}
          id={inputId}
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          className="pt-control__input pt-phone__number"
          value={value}
          placeholder={placeholder}
          disabled={disabled}
          readOnly={readOnly}
          required={required}
          aria-required={required || undefined}
          aria-invalid={invalid || undefined}
          aria-describedby={fieldDescribedBy(inputId, { hint, error }, ariaDescribedBy)}
          onChange={(event) => {
            onChange?.(event);
            onValueChange(event.target.value);
          }}
          {...rest}
        />
      </div>
    </Field>
  );
}
