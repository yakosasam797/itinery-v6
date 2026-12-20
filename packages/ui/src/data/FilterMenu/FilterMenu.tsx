import { useId, useRef, useState } from "react";
import { Icon } from "../../icons";
import { Button, Checkbox, CountBadge, Switch, TextLink } from "../../primitives";
import { Popover } from "../../overlays";
import { cx } from "../../utils/cx";
import { formatNumber } from "../format";
import { countActiveFilters } from "../types";
import type { FilterGroup, FilterOption, FilterValue } from "../types";

export interface FilterMenuProps {
  groups: FilterGroup[];
  value: FilterValue;
  /** Called on every change (filters apply instantly — no Apply button). */
  onValueChange: (value: FilterValue) => void;
  /** Trigger label and popover heading. Default "Filters". */
  label?: string;
  /** Placement class for the trigger (layout only). */
  className?: string;
}

/** Removes empty groups so `{}` means "no filters". */
function withGroup(value: FilterValue, groupId: string, next: string[]): FilterValue {
  const out: FilterValue = { ...value };
  if (next.length > 0) out[groupId] = next;
  else delete out[groupId];
  return out;
}

/**
 * The Filters trigger (36px brand button with an active-count badge) and its popover of
 * grouped options. Use inside ListToolbar with FilterChips for the applied state.
 */
export function FilterMenu({ groups, value, onValueChange, label = "Filters", className }: FilterMenuProps) {
  const [open, setOpen] = useState(false);
  const baseId = useId();
  const active = countActiveFilters(value);
  const headRef = useRef<HTMLDivElement>(null);

  const clearAll = () => {
    onValueChange({});
    // "Clear all" unmounts; keep focus inside the popover on the first option.
    const panel = headRef.current?.parentElement;
    requestAnimationFrame(() => panel?.querySelector<HTMLElement>("button, input")?.focus());
  };

  const setGroup = (group: FilterGroup, next: string[]) => onValueChange(withGroup(value, group.id, next));

  const trigger = (
    <Button
      variant="brand"
      size="md"
      leadingIcon="filter"
      className={cx("pt-filter-menu__trigger", className)}
      data-active={active > 0 || undefined}
      aria-label={active > 0 ? `${label}, ${formatNumber(active)} active` : undefined}
    >
      <span className="pt-filter-menu__trigger-text">{label}</span>
      {active > 0 && <CountBadge count={active} tone="selected" className="pt-filter-menu__badge" aria-hidden="true" />}
    </Button>
  );

  const option = (group: FilterGroup, item: FilterOption, index: number) => {
    const id = `${baseId}-${group.id}-${index}`;
    const labelId = `${id}-label`;
    const selected = value[group.id] ?? [];
    const on = selected.includes(item.value);
    const content = (
      <>
        {item.icon && <Icon name={item.icon} size="md" className="pt-filter-menu__option-icon" />}
        <span id={labelId} className="pt-filter-menu__option-label">
          {item.label}
        </span>
        {item.count != null && <span className="pt-filter-menu__option-count">{formatNumber(item.count)}</span>}
      </>
    );

    if (group.selection === "single") {
      return (
        <label key={item.value} htmlFor={id} className="pt-filter-menu__option" data-checked={on || undefined}>
          <input
            id={id}
            type="radio"
            className="pt-filter-menu__radio"
            name={`${baseId}-${group.id}`}
            value={item.value}
            checked={on}
            onChange={() => setGroup(group, [item.value])}
          />
          {content}
        </label>
      );
    }

    return (
      <label key={item.value} htmlFor={id} className="pt-filter-menu__option" data-checked={on || undefined}>
        <Checkbox
          id={id}
          checked={on}
          aria-labelledby={labelId}
          onCheckedChange={(checked) =>
            setGroup(group, checked ? [...selected, item.value] : selected.filter((v) => v !== item.value))
          }
        />
        {content}
      </label>
    );
  };

  return (
    <Popover trigger={trigger} open={open} onOpenChange={setOpen} width="sm" align="end" aria-label={label} className="pt-filter-menu">
      <div ref={headRef} className="pt-filter-menu__head">
        <h2 className="pt-filter-menu__title">{label}</h2>
        {active > 0 && (
          <TextLink className="pt-filter-menu__clear" onClick={clearAll}>
            Clear all
          </TextLink>
        )}
      </div>
      {groups.map((group) => {
        if (group.selection === "toggle") {
          const item = group.options[0];
          if (!item) return null;
          const id = `${baseId}-${group.id}`;
          const on = (value[group.id] ?? []).includes(item.value);
          return (
            <div key={group.id} className="pt-filter-menu__group pt-filter-menu__group--toggle">
              <div className="pt-filter-menu__toggle">
                <label htmlFor={id} id={`${id}-label`} className="pt-filter-menu__option-label">
                  {item.label}
                </label>
                <Switch
                  id={id}
                  checked={on}
                  aria-labelledby={`${id}-label`}
                  onCheckedChange={(checked) => setGroup(group, checked ? [item.value] : [])}
                />
              </div>
            </div>
          );
        }
        return (
          <fieldset key={group.id} className="pt-filter-menu__group">
            <legend className="pt-filter-menu__legend">{group.label}</legend>
            {group.options.map((item, index) => option(group, item, index))}
          </fieldset>
        );
      })}
    </Popover>
  );
}
