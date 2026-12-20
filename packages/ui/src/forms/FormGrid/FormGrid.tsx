import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

export interface FormGridProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** Columns at full width. Collapses 3 → 2 under 720px and to 1 under 480px of available width. */
  columns?: 1 | 2 | 3;
  /** Fields. A field with `span="full"` spans every column. */
  children: ReactNode;
}

/** Grid of fields inside a FormSection (row gap 16, column gap 20). */
export function FormGrid({ columns = 2, className, children, ...rest }: FormGridProps) {
  return (
    <div className={cx("pt-form-grid", className)} {...rest}>
      <div className="pt-form-grid__inner" data-columns={columns}>
        {children}
      </div>
    </div>
  );
}
