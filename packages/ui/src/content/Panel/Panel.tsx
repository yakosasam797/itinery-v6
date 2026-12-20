import { useId } from "react";
import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

export interface PanelProps extends Omit<HTMLAttributes<HTMLElement>, "title"> {
  /** Section title (Onest 15/700). Also names the region for assistive tech. */
  title?: string;
  /** Quiet mono meta right of the title area, e.g. "3 contacts". */
  meta?: ReactNode;
  /** Head actions: ghost/brand sm Buttons or TextLinks ("View all", "Edit details"). */
  actions?: ReactNode;
  /** Footer row, e.g. a disclosure ("View all 3 contacts") or a TextLink. */
  footer?: ReactNode;
  /**
   * `default` pads the body 16/20. Use `none` for full-width content that brings its
   * own ruled rows: DescriptionList, ContactList, ActivityTimeline, ItemList, DataTable.
   * An `<EmptyState/>` (direct child or a DataTable's `empty`) renders bare inside a Panel.
   */
  padding?: "none" | "default";
  children: ReactNode;
}

/** Bordered section card with a raised head (title + meta + actions), body and optional footer. */
export function Panel({ title, meta, actions, footer, padding = "default", className, children, ...rest }: PanelProps) {
  const titleId = useId();
  const hasHead = title != null || meta != null || actions != null;
  return (
    <section
      className={cx("pt-panel", className)}
      aria-labelledby={title ? titleId : undefined}
      {...rest}
    >
      {hasHead && (
        <div className="pt-panel__head">
          {title && (
            <h2 className="pt-panel__title" id={titleId}>
              {title}
            </h2>
          )}
          {(meta != null || actions != null) && (
            <div className="pt-panel__aside">
              {meta != null && <span className="pt-panel__meta">{meta}</span>}
              {actions != null && <div className="pt-panel__actions">{actions}</div>}
            </div>
          )}
        </div>
      )}
      <div className={cx("pt-panel__body", padding === "default" && "pt-panel__body--padded")}>{children}</div>
      {footer != null && <div className="pt-panel__footer">{footer}</div>}
    </section>
  );
}
