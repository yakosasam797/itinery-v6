import type { KeyboardEvent, ReactNode } from "react";
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Icon } from "../../icons";
import type { SelectOption } from "../SelectField/SelectField";

type FilterOption = SelectOption & { group?: string };

/**
 * Internal: filter input + listbox rendered inside a Combobox / MultiSelect popover.
 * Focus stays in the input; the active option is exposed via aria-activedescendant.
 */
export interface FilterListProps {
  options: FilterOption[];
  isSelected: (value: string) => boolean;
  onSelect: (value: string) => void;
  multiple?: boolean;
  searchPlaceholder: string;
  emptyText: string;
  /** Accessible name of the listbox (usually the field label as text). */
  listLabel?: string;
  /** id for the listbox, so the field's trigger can point at it with aria-controls. */
  listId?: string;
  /** Rendered under the list with the current filter text (Combobox `onCreate` action). */
  footer?: (query: string) => ReactNode;
}

/**
 * Options matching `query` (case-insensitive substring of label, description or group), ranked:
 * label starts with the query → label contains it → only the description matches.
 * Original order is kept inside each rank; an empty query returns every option unchanged.
 */
export function filterOptions(options: readonly FilterOption[], query: string): FilterOption[] {
  const needle = query.trim().toLocaleLowerCase();
  if (!needle) return [...options];
  const ranks: FilterOption[][] = [[], [], []];
  for (const option of options) {
    const label = option.label.toLocaleLowerCase();
    if (label.startsWith(needle)) ranks[0].push(option);
    else if (label.includes(needle)) ranks[1].push(option);
    else if (option.description?.toLocaleLowerCase().includes(needle) || option.group?.toLocaleLowerCase().includes(needle)) ranks[2].push(option);
  }
  return ranks.flat();
}

function matchingGroups(options: FilterOption[], query: string) {
  const groups = new Map<string | undefined, FilterOption[]>();
  for (const { group } of options) if (!groups.has(group)) groups.set(group, []);
  for (const option of filterOptions(options, query)) groups.get(option.group)?.push(option);
  return [...groups].filter(([, matches]) => matches.length > 0);
}

export function FilterList({
  options,
  isSelected,
  onSelect,
  multiple = false,
  searchPlaceholder,
  emptyText,
  listLabel,
  listId: listIdProp,
  footer,
}: FilterListProps) {
  const baseId = useId();
  const listId = listIdProp ?? `${baseId}-list`;
  const [query, setQuery] = useState("");
  const groups = useMemo(() => matchingGroups(options, query), [options, query]);
  const visible = groups.flatMap(([, matches]) => matches);
  const firstSelected = visible.findIndex((option) => isSelected(option.value));
  const [active, setActive] = useState(() => options.some(({ group }) => group)
    ? -1 : firstSelected >= 0 ? firstSelected : nextEnabled(visible, -1, 1));
  const listRef = useRef<HTMLUListElement>(null);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    el?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const choose = (index: number) => {
    const option = visible[index];
    if (!option || option.disabled) return;
    onSelect(option.value);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    switch (event.key) {
      case "ArrowDown":
        event.preventDefault();
        setActive((i) => nextEnabled(visible, i, 1));
        break;
      case "ArrowUp":
        event.preventDefault();
        setActive((i) => nextEnabled(visible, i, -1));
        break;
      case "Home":
        event.preventDefault();
        setActive(nextEnabled(visible, -1, 1));
        break;
      case "End":
        event.preventDefault();
        setActive(nextEnabled(visible, visible.length, -1));
        break;
      case "Enter":
        event.preventDefault();
        choose(active);
        break;
      default:
    }
  };

  const activeId = active >= 0 && visible[active] ? `${baseId}-opt-${active}` : undefined;
  const optionIndexes = new Map(visible.map(({ value }, index) => [value, index]));
  const renderOption = (option: FilterOption) => {
    const index = optionIndexes.get(option.value)!;
    const selected = isSelected(option.value);
    return <li
      key={option.value}
      id={`${baseId}-opt-${index}`}
      role="option"
      aria-selected={selected}
      aria-disabled={option.disabled || undefined}
      data-active={index === active}
      data-index={index}
      className="pt-option"
      // Keep focus in the filter input.
      onMouseDown={(event) => event.preventDefault()}
      onMouseMove={() => {
        if (!option.disabled && index !== active) setActive(index);
      }}
      onClick={() => choose(index)}
    >
      {multiple && <span className="pt-option__box" aria-hidden="true">
        {selected && <Icon name="check" size="xs" />}
      </span>}
      {option.icon && <Icon name={option.icon} size="md" />}
      <span className="pt-option__text">
        <span className="pt-option__label">{option.label}</span>
        {option.description && <span className="pt-option__description">{option.description}</span>}
      </span>
      {!multiple && selected && <span className="pt-option__check" aria-hidden="true">
        <Icon name="check" size="sm" />
      </span>}
    </li>;
  };

  return (
    <>
      <div className="pt-listbox-popover__search">
        <Icon name="search" size="sm" />
        <input
          type="text"
          role="combobox"
          aria-expanded="true"
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={activeId}
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
          value={query}
          autoComplete="off"
          spellCheck={false}
          onChange={(event) => {
            const next = event.target.value;
            setQuery(next);
            // Keep the highlight on the first match while typing.
            setActive(nextEnabled(matchingGroups(options, next).flatMap(([, matches]) => matches), -1, 1));
          }}
          onKeyDown={onKeyDown}
        />
      </div>
      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-label={listLabel}
        aria-multiselectable={multiple || undefined}
        className="pt-listbox"
        tabIndex={-1}
      >
        {visible.length === 0 ? (
          <li className="pt-listbox__empty" role="presentation">
            {emptyText}
          </li>
        ) : (
          groups.map(([group, matches], groupIndex) => {
            const items = matches.map(renderOption);
            if (!group) return items;
            const groupId = `${baseId}-group-${groupIndex}`;
            return <li role="presentation" key={group} className="pt-listbox__group">
              <div className="pt-listbox__group-label" id={groupId}>{group}</div>
              <ul role="group" aria-labelledby={groupId} className="pt-listbox__group-options">{items}</ul>
            </li>;
          })
        )}
      </ul>
      {footer ? <div className="pt-listbox-popover__footer">{footer(query.trim())}</div> : null}
    </>
  );
}

function nextEnabled(options: SelectOption[], from: number, step: 1 | -1): number {
  if (options.length === 0) return -1;
  let i = from;
  for (let n = 0; n < options.length; n += 1) {
    i += step;
    if (i < 0 || i >= options.length) return from >= 0 && from < options.length ? from : -1;
    if (!options[i].disabled) return i;
  }
  return from;
}
