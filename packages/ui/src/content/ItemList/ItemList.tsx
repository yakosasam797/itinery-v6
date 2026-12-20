import type { HTMLAttributes, ReactNode } from "react";
import { Icon } from "../../icons";
import type { IconName } from "../../icons";
import { cx } from "../../utils/cx";

export interface ItemListItem {
  id: string;
  /** 16px muted context icon, e.g. "cake" for a birthday, "landmark" for a bank. */
  icon?: IconName;
  /** Row name, e.g. "Birthday", "IFSC", a linked record's title. */
  label: ReactNode;
  /** Right-aligned value (under the label in narrow containers). "" or null → "—" when `value` is given. */
  value?: ReactNode;
  /** Set the value in mono (account numbers, codes, dates). */
  mono?: boolean;
  /** One quiet line under the label, e.g. "Reminder 7 days before" or a record code. */
  meta?: ReactNode;
  /** One trailing control: `<IconButton icon="pencil" label="Edit birthday" size="xs" variant="ghost" />`. */
  action?: ReactNode;
}

export interface ItemListProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  items: ItemListItem[];
  /** Rendered instead of the list when `items` is empty, e.g. `<EmptyState size="sm" … />`. */
  empty?: ReactNode;
}

/**
 * Header-less ruled rows for rails and panels: [icon] label (+ meta) · value · action.
 * Rows are 48px min with hairlines between them and the panel's 20px gutter. Put it in a
 * `<Panel padding="none">`. For sortable, multi-column data use DataTable.
 */
export function ItemList({ items, empty, className, ...rest }: ItemListProps) {
  if (items.length === 0) {
    return empty != null ? <div className={cx("pt-item-list", "pt-item-list--empty", className)} {...rest}>{empty}</div> : null;
  }
  // When any row has an action, rows without one keep an empty action cell so values align.
  const withActions = items.some((item) => item.action != null);
  return (
    <div className={cx("pt-item-list", className)} {...rest}>
      <ul className="pt-item-list__list" role="list">
        {items.map((item) => {
          const hasValue = "value" in item;
          const blank = item.value == null || item.value === "";
          return (
            <li key={item.id} className="pt-item-list__row">
              {item.icon && <Icon name={item.icon} size="md" className="pt-item-list__icon" />}
              <span className="pt-item-list__text">
                <span className="pt-item-list__label">{item.label}</span>
                {item.meta != null && item.meta !== "" && <span className="pt-item-list__meta">{item.meta}</span>}
              </span>
              {hasValue && (
                <span
                  className={cx(
                    "pt-item-list__value",
                    item.mono && !blank && "pt-item-list__value--mono",
                    blank && "pt-item-list__value--empty",
                  )}
                >
                  {blank ? "—" : item.value}
                </span>
              )}
              {item.action != null ? (
                <span className="pt-item-list__action">{item.action}</span>
              ) : (
                withActions && <span className="pt-item-list__action pt-item-list__action--placeholder" aria-hidden="true" />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
