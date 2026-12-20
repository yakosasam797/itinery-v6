import type { Ref } from "react";
import { useId, useState } from "react";
import { Popover } from "radix-ui";
import { Icon } from "../../icons";
import { Button } from "../../primitives";
import type { IconName } from "../../icons";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";
import type { SelectOption } from "../SelectField/SelectField";
import { FilterList } from "../shared/FilterList";

export interface ComboboxProps extends FieldBaseProps {
  options: SelectOption[];
  /** Selected value; "" or undefined shows the placeholder. */
  value?: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  /** Placeholder of the filter input inside the popover. */
  searchPlaceholder?: string;
  /** Shown when the filter matches nothing. */
  emptyText?: string;
  /** Decorative icon at the start of the control, e.g. "map-pin" for a city. Selected option icons win. */
  leadingIcon?: IconName;
  disabled?: boolean;
  required?: boolean;
  /**
   * Adds a "create" action under the list (e.g. "New customer"): called with the current filter text, the
   * popover closes, and the caller opens its create form and selects the new record. Label: `createLabel`,
   * followed by the typed text in quotes when there is any.
   */
  onCreate?: (query: string) => void;
  /** Text of the create action. Default "Create new". */
  createLabel?: string;
  /** Form field name (submits the value through a hidden input). */
  name?: string;
  id?: string;
  ref?: Ref<HTMLButtonElement>;
}

/**
 * Labelled single choice from a long list (countries, cities, vendors) with a
 * type-to-filter popover. Arrow keys move, Enter selects, Escape closes.
 */
export function Combobox({
  label,
  hint,
  error,
  optional,
  span,
  className,
  options,
  value,
  onValueChange,
  placeholder = "Select…",
  searchPlaceholder = "Search…",
  emptyText = "No matches",
  leadingIcon,
  disabled,
  required,
  onCreate,
  createLabel = "Create new",
  name,
  id,
  ref,
}: ComboboxProps) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const listId = `${triggerId}-listbox`;
  const [open, setOpen] = useState(false);
  const invalid = hasError(error);
  const selected = options.find((option) => option.value === value);
  const icon = selected?.icon ?? leadingIcon;

  return (
    <Field label={label} htmlFor={triggerId} hint={hint} error={error} optional={optional} required={required} span={span} className={className}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Trigger
          ref={ref}
          id={triggerId}
          type="button"
          disabled={disabled}
          className="pt-control pt-control--trigger"
          // Select-only combobox (APG): named by the <label>, value = the visible text.
          role="combobox"
          aria-haspopup="listbox"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-invalid={invalid || undefined}
          aria-required={required || undefined}
          aria-describedby={fieldDescribedBy(triggerId, { hint, error })}
        >
          <span className="pt-control__value">
            {icon ? <Icon name={icon} size="md" /> : null}
            {selected ? <span>{selected.label}</span> : <span className="pt-control__placeholder">{placeholder}</span>}
          </span>
          <Icon name="chevron-down" size="md" className="pt-control__chevron" />
        </Popover.Trigger>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={6} collisionPadding={8} className="pt-listbox-popover">
            <FilterList
              options={options}
              isSelected={(v) => v === value}
              onSelect={(v) => {
                onValueChange(v);
                setOpen(false);
              }}
              searchPlaceholder={searchPlaceholder}
              emptyText={emptyText}
              listLabel={typeof label === "string" ? label : undefined}
              listId={listId}
              footer={
                onCreate
                  ? (query) => (
                      <Button
                        variant="ghost"
                        size="sm"
                        leadingIcon="plus"
                        fullWidth
                        onClick={() => {
                          setOpen(false);
                          onCreate(query);
                        }}
                      >
                        {query ? `${createLabel} “${query}”` : createLabel}
                      </Button>
                    )
                  : undefined
              }
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {name ? <input type="hidden" name={name} value={value ?? ""} /> : null}
    </Field>
  );
}
