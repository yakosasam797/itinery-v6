import { useId, useRef, useState } from "react";
import { Popover } from "radix-ui";
import { Icon } from "../../icons";
import { Tag } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { Field, fieldDescribedBy, hasError } from "../Field/Field";
import type { FieldBaseProps } from "../Field/Field";
import type { SelectOption } from "../SelectField/SelectField";
import { FilterList } from "../shared/FilterList";

export interface MultiSelectProps extends FieldBaseProps {
  /** Group is searchable in the popover. selectedLabel overrides the label displayed after selection. */
  options: (SelectOption & { group?: string; selectedLabel?: string })[];
  value: string[];
  onValueChange: (value: string[]) => void;
  placeholder?: string;
  /** How many selected values render as tags before collapsing into "+N". Default 3. */
  max?: number;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  required?: boolean;
  id?: string;
}

/**
 * Labelled multiple choice from a long list (> 8 options) with a filter popover.
 * Selected values show as removable tags inside the control.
 * For ≤ 8 options that should stay visible, use ChoiceChips.
 */
export function MultiSelect({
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
  max = 3,
  searchPlaceholder = "Search…",
  emptyText = "No matches",
  disabled,
  required,
  id,
}: MultiSelectProps) {
  const autoId = useId();
  const triggerId = id ?? autoId;
  const summaryId = `${triggerId}-summary`;
  const listId = `${triggerId}-listbox`;
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const invalid = hasError(error);

  const selectedOptions = value.flatMap((selectedValue) => {
    const option = options.find((item) => item.value === selectedValue);
    if (!option) return [];
    const { label, group } = option;
    const sharesLabelAcrossGroups = group && options.some((item) => item.label === label && item.group !== group);
    return [{ ...option, selectedLabel: option.selectedLabel ?? (sharesLabelAcrossGroups ? `${label} · ${group}` : label) }];
  });
  const shown = selectedOptions.slice(0, Math.max(0, max));
  const overflow = selectedOptions.length - shown.length;

  const toggle = (v: string) =>
    onValueChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);

  return (
    <Field label={label} htmlFor={triggerId} hint={hint} error={error} optional={optional} required={required} span={span} className={className}>
      <Popover.Root open={open} onOpenChange={setOpen}>
        <Popover.Anchor asChild>
          <div
            className="pt-control pt-multiselect"
            data-invalid={invalid || undefined}
            data-disabled={disabled || undefined}
            data-state={open ? "open" : "closed"}
          >
            {shown.map((option) =>
              disabled ? (
                <Tag key={option.value} icon={option.icon} title={option.selectedLabel !== option.label ? option.selectedLabel : undefined}>
                  {option.selectedLabel}
                </Tag>
              ) : (
                <Tag
                  key={option.value}
                  icon={option.icon}
                  title={option.selectedLabel !== option.label ? option.selectedLabel : undefined}
                  onRemove={() => {
                    trigger.current?.focus();
                    toggle(option.value);
                  }}
                  removeLabel={`Remove ${option.selectedLabel}`}
                >
                  {option.selectedLabel}
                </Tag>
              ),
            )}
            {overflow > 0 ? (
              <span className="pt-multiselect__more" title={selectedOptions.slice(shown.length).map((option) => option.selectedLabel).join(", ")}>
                +{overflow}
              </span>
            ) : null}
            <Popover.Trigger
              ref={trigger}
              id={triggerId}
              type="button"
              disabled={disabled}
              className="pt-multiselect__trigger"
              role="combobox"
              aria-haspopup="listbox"
              aria-expanded={open}
              aria-controls={open ? listId : undefined}
              aria-invalid={invalid || undefined}
              aria-required={required || undefined}
              aria-describedby={fieldDescribedBy(triggerId, { hint, error }, summaryId)}
            >
              {selectedOptions.length === 0 ? <span className="pt-control__placeholder">{placeholder}</span> : null}
              <VisuallyHidden id={summaryId}>
                {selectedOptions.length === 0
                  ? "None selected"
                  : `${selectedOptions.length} selected: ${selectedOptions.map((option) => option.selectedLabel).join(", ")}`}
              </VisuallyHidden>
              <Icon name="chevron-down" size="md" className="pt-control__chevron" />
            </Popover.Trigger>
          </div>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content align="start" sideOffset={6} collisionPadding={8} className="pt-listbox-popover">
            <FilterList
              multiple
              options={options}
              isSelected={(v) => value.includes(v)}
              onSelect={toggle}
              searchPlaceholder={searchPlaceholder}
              emptyText={emptyText}
              listLabel={typeof label === "string" ? label : undefined}
              listId={listId}
            />
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
    </Field>
  );
}
