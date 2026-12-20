import type { HTMLAttributes } from "react";
import { Icon } from "../../icons";
import { TextLink } from "../../primitives";
import { cx } from "../../utils/cx";
import type { FilterGroup, FilterValue } from "../types";

export interface FilterChipsProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  groups: FilterGroup[];
  value: FilterValue;
  onValueChange: (value: FilterValue) => void;
  /** Defaults to clearing every group (`onValueChange({})`). */
  onClearAll?: () => void;
  /** Values listed per chip before "+N". Default 2. */
  maxValues?: number;
}

/**
 * Applied filters as removable chips — one per group ("Service: Transport, Flights ×") —
 * plus "Clear all". Renders nothing when no filter is active.
 */
export function FilterChips({ groups, value, onValueChange, onClearAll, maxValues = 2, className, ...rest }: FilterChipsProps) {
  const chips = groups
    .map((group) => {
      const selected = value[group.id] ?? [];
      if (selected.length === 0) return null;
      const labels = selected.map((v) => group.options.find((o) => o.value === v)?.label ?? v);
      return { group, labels };
    })
    .filter((chip): chip is { group: FilterGroup; labels: string[] } => chip !== null);

  if (chips.length === 0) return null;

  const remove = (groupId: string) => {
    const next = { ...value };
    delete next[groupId];
    onValueChange(next);
  };

  return (
    <div role="group" aria-label="Active filters" className={cx("pt-filter-chips", className)} {...rest}>
      <ul className="pt-filter-chips__list">
        {chips.map(({ group, labels }) => {
          const groupLabel = group.chipLabel ?? group.label;
          // Toggle groups read as a single statement ("Outstanding balance").
          const isToggle = group.selection === "toggle";
          const shown = labels.slice(0, maxValues).join(", ");
          const extra = labels.length - Math.min(labels.length, maxValues);
          const full = isToggle ? labels.join(", ") : `${groupLabel}: ${labels.join(", ")}`;
          return (
            <li key={group.id} className="pt-filter-chip" title={full}>
              <span className="pt-filter-chip__text">
                {!isToggle && <span className="pt-filter-chip__group">{groupLabel}:</span>}
                <span className="pt-filter-chip__values">
                  {shown}
                  {extra > 0 && <span className="pt-filter-chip__more">{` +${extra}`}</span>}
                </span>
              </span>
              <button
                type="button"
                className="pt-filter-chip__remove"
                aria-label={`Remove filter ${full}`}
                onClick={() => remove(group.id)}
              >
                <Icon name="x" size="xs" />
              </button>
            </li>
          );
        })}
      </ul>
      <TextLink className="pt-filter-chips__clear" onClick={() => (onClearAll ? onClearAll() : onValueChange({}))}>
        Clear all
      </TextLink>
    </div>
  );
}
