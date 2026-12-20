import type { HTMLAttributes } from "react";
import { createFormatters } from "@paryatech/format";
import { Icon } from "../../icons";
import { cx } from "../../utils/cx";

export interface PaginationProps extends Omit<HTMLAttributes<HTMLElement>, "children" | "onChange"> {
  /** Current page, 1-based. */
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
}

export type PageSlot = number | "ellipsis-start" | "ellipsis-end";

/** 1 … 4 5 6 … 20 — at most 7 slots; first and last page always shown. */
export function paginationSlots(page: number, pageCount: number): PageSlot[] {
  const count = Math.max(1, Math.floor(pageCount));
  const current = Math.min(Math.max(1, Math.floor(page)), count);
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);

  let start = current - 1;
  let end = current + 1;
  if (current <= 4) {
    start = 2;
    end = 5;
  } else if (current >= count - 3) {
    start = count - 4;
    end = count - 1;
  }

  const slots: PageSlot[] = [1];
  if (start > 2) slots.push("ellipsis-start");
  for (let p = start; p <= end; p++) slots.push(p);
  if (end < count - 1) slots.push("ellipsis-end");
  slots.push(count);
  return slots;
}

const formatters = createFormatters();

/** 30px mono pager with previous/next. For table footers use TableFooter, which wraps this. */
export function Pagination({ page, pageCount, onPageChange, className, ...rest }: PaginationProps) {
  const count = Math.max(1, Math.floor(pageCount));
  const current = Math.min(Math.max(1, Math.floor(page)), count);
  const go = (next: number) => {
    if (next >= 1 && next <= count && next !== current) onPageChange(next);
  };

  return (
    <nav aria-label="Pagination" className={cx("pt-pagination", className)} {...rest}>
      <ul className="pt-pagination__list">
        <li>
          <button
            type="button"
            className="pt-pagination__button pt-pagination__step"
            aria-label="Previous page"
            disabled={current <= 1}
            onClick={() => go(current - 1)}
          >
            <Icon name="chevron-left" size="sm" />
          </button>
        </li>
        {paginationSlots(current, count).map((slot) =>
          typeof slot === "number" ? (
            <li key={slot}>
              <button
                type="button"
                className="pt-pagination__button"
                aria-label={`Page ${formatters.number(slot)}`}
                aria-current={slot === current ? "page" : undefined}
                onClick={() => go(slot)}
              >
                {formatters.number(slot)}
              </button>
            </li>
          ) : (
            <li key={slot} className="pt-pagination__ellipsis" aria-hidden="true">
              …
            </li>
          ),
        )}
        <li>
          <button
            type="button"
            className="pt-pagination__button pt-pagination__step"
            aria-label="Next page"
            disabled={current >= count}
            onClick={() => go(current + 1)}
          >
            <Icon name="chevron-right" size="sm" />
          </button>
        </li>
      </ul>
    </nav>
  );
}
