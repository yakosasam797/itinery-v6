import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

export interface DescriptionItem {
  /** Key in sentence case ("Base location"); rendered as an uppercase overline. */
  label: string;
  /** Plain text or a node: StatusBadge, Avatar + name, IdChip, Money, DateText. */
  value: ReactNode;
  /** Take the whole row (long text, addresses). */
  span?: "full";
  /** Render the value in mono (codes and IDs such as "V-TRAILMAKERS"). */
  mono?: boolean;
}

export interface DescriptionListProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  items: DescriptionItem[];
  /** Columns at full width (default 2). Collapses to one column in narrow containers. */
  columns?: 1 | 2 | 3;
}

/** Ruled key/value grid (`dl`) for record profiles. Put it in a Panel with padding="none". */
export function DescriptionList({ items, columns = 2, className, ...rest }: DescriptionListProps) {
  return (
    <div className={cx("pt-description-list", `pt-description-list--cols-${columns}`, className)} {...rest}>
      <dl className="pt-description-list__grid">
        {items.map((item, index) => (
          <div
            key={`${item.label}-${index}`}
            className={cx("pt-description-list__item", item.span === "full" && "pt-description-list__item--full")}
          >
            <dt className="pt-description-list__label">{item.label}</dt>
            <dd className={cx("pt-description-list__value", item.mono && "pt-description-list__value--mono")}>
              {item.value == null || item.value === "" ? <span className="pt-description-list__empty">—</span> : item.value}
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
