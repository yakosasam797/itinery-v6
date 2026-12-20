import type { HTMLAttributes, ReactNode } from "react";
import { Button } from "../../primitives";
import { cx } from "../../utils/cx";
import { countLabel } from "../format";
import type { Noun } from "../types";

export interface BulkActionBarProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Number of selected rows. The bar renders nothing at 0. */
  count: number;
  noun: Noun;
  /** Bulk actions: Buttons size "sm", variant "brand" (or "danger" for destructive) — never "primary". */
  children: ReactNode;
  onClear: () => void;
  /** Label of the clear button. Default "Clear". */
  clearLabel?: string;
}

/** Pink band that appears while rows are selected: "2 vendors selected" + actions + Clear. */
export function BulkActionBar({ count, noun, children, onClear, clearLabel = "Clear", className, ...rest }: BulkActionBarProps) {
  if (count <= 0) return null;
  return (
    <div role="region" aria-label="Bulk actions" className={cx("pt-bulk-bar", className)} {...rest}>
      <p className="pt-bulk-bar__label" aria-live="polite">
        {countLabel(count, noun)} selected
      </p>
      <div className="pt-bulk-bar__actions">
        {children}
        <Button variant="ghost" size="sm" onClick={onClear}>
          {clearLabel}
        </Button>
      </div>
    </div>
  );
}
