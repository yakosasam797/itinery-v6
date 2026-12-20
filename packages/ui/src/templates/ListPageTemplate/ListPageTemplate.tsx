import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "../../utils/cx";

export interface ListPageTemplateProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  /** "page" lets the shell scroll natural table height; use paged DataTable layout="fit" for no inner scrolling. */
  scroll?: "contained" | "page";
  /** `<PageHeader title actions />` — Import (brand) + Add (primary). */
  header: ReactNode;
  /** Accessible inline status/alert text under the header. */
  banner?: ReactNode;
  /** `<TabBar />` with counts. Full content width. */
  tabs?: ReactNode;
  /**
   * Second tab row directly under `tabs` (0 gap), e.g. service categories:
   * `<TabBar variant="secondary" items={categories} />`. 16px to the toolbar.
   */
  subTabs?: ReactNode;
  /** `<ListToolbar />` (search, scope, FilterMenu, SortMenu, chips). */
  toolbar?: ReactNode;
  /** `<DataTable />` (bleeds to the workspace edges) or `<EmptyState />` (kept in the gutter). */
  table: ReactNode;
  /** `<BulkActionBar />` while rows are selected; docked above the footer. */
  bulkBar?: ReactNode;
  /** `<TableFooter />`; sticks to the bottom of the workspace. */
  footer?: ReactNode;
}

/**
 * List page layout. Owns every gap: header → 12 → tabs → 0 → subTabs → 16 → toolbar → 16 → table,
 * table bleed to the workspace edges, and the sticky bulk bar + footer dock.
 * Never wrap regions in your own margins.
 */
export function ListPageTemplate({ scroll = "contained", header, banner, tabs, subTabs, toolbar, table, bulkBar, footer, className, ...rest }: ListPageTemplateProps) {
  const docked = bulkBar != null || footer != null;
  return (
    <div className={cx("pt-list-page", scroll === "page" && "pt-list-page--page", !docked && "pt-list-page--undocked", className)} data-template="list" {...rest}>
      <div className="pt-list-page__header" data-region="header">
        {header}
      </div>
      {banner != null && (
        <div className="pt-list-page__banner" data-region="banner">
          {banner}
        </div>
      )}
      {tabs != null && (
        <div className="pt-list-page__tabs" data-region="tabs">
          {tabs}
        </div>
      )}
      {subTabs != null && (
        <div className={cx("pt-list-page__sub-tabs", tabs == null && "pt-list-page__sub-tabs--first")} data-region="sub-tabs">
          {subTabs}
        </div>
      )}
      {toolbar != null && (
        <div className="pt-list-page__toolbar" data-region="toolbar">
          {toolbar}
        </div>
      )}
      <div className="pt-list-page__table" data-region="table">
        {table}
      </div>
      {docked && (
        <div className="pt-list-page__dock">
          {bulkBar != null && (
            <div className="pt-list-page__bulk" data-region="bulk-bar">
              {bulkBar}
            </div>
          )}
          {footer != null && (
            <div className="pt-list-page__footer" data-region="footer">
              {footer}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
