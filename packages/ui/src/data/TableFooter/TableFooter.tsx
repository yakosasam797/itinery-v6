import type { HTMLAttributes } from "react";
import { Pagination } from "../../shell";
import { cx } from "../../utils/cx";
import { formatNumber, plural } from "../format";
import { pageCount } from "../rows/rows";
import type { Noun } from "../types";

export interface TableFooterProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
  /** 1-based current page. */
  page: number;
  pageSize: number;
  /** Total rows after search/filters (not just this page). */
  total: number;
  noun: Noun;
  onPageChange: (page: number) => void;
  /**
   * Stick to the bottom of the nearest scroll container (surface background, top rule) so the
   * pager stays visible under a long table in a record tab. Default false — ListPageTemplate
   * already docks its `footer` slot.
   */
  sticky?: boolean;
}

/** "Showing 1–12 of 12 vendors" (en-IN numbers, "No vendors" at 0). */
export function tableRangeText(page: number, pageSize: number, total: number, noun: Noun): string {
  if (total <= 0) return `No ${noun.other}`;
  const pages = pageCount(total, pageSize);
  const current = Math.min(Math.max(1, page), pages);
  const start = (current - 1) * pageSize + 1;
  const end = Math.min(total, current * pageSize);
  return `Showing ${formatNumber(start)}–${formatNumber(end)} of ${formatNumber(total)} ${plural(total, noun)}`;
}

/** Footer under a DataTable: mono range text on the left, Pagination on the right. */
export function TableFooter({ page, pageSize, total, noun, onPageChange, sticky = false, className, ...rest }: TableFooterProps) {
  const pages = pageCount(total, pageSize);
  return (
    <footer className={cx("pt-table-footer", sticky && "pt-table-footer--sticky", className)} {...rest}>
      <p className="pt-table-footer__range" aria-live="polite">
        {tableRangeText(page, pageSize, total, noun)}
      </p>
      <Pagination page={Math.min(Math.max(1, page), pages)} pageCount={pages} onPageChange={onPageChange} />
    </footer>
  );
}
