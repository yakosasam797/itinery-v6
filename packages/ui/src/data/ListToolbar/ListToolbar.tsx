import type { HTMLAttributes, ReactNode } from "react";
import { SearchField } from "../../forms";
import { cx } from "../../utils/cx";

export interface ListToolbarSearch {
  value: string;
  onValueChange: (value: string) => void;
  /** Also the accessible name, e.g. "Search vendors". */
  placeholder: string;
  shortcut?: string;
}

export interface ListToolbarProps extends Omit<HTMLAttributes<HTMLDivElement>, "children"> {
  search: ListToolbarSearch;
  /** ONE optional scoped field, e.g. a location SearchField (icon "map-pin"). 36px. */
  scope?: ReactNode;
  /** <FilterMenu/> */
  filters?: ReactNode;
  /** <SortMenu/> */
  sort?: ReactNode;
  /** Secondary list actions (e.g. Export). Primary page actions belong in PageHeader. */
  actions?: ReactNode;
  /** <FilterChips/>; the row only shows when it renders something. */
  chips?: ReactNode;
}

/**
 * Search, one scope field, Filters, Sort and list actions above a DataTable, with the
 * applied-filter chips as a second row. All controls are 36px. Wraps on narrow containers.
 */
export function ListToolbar({ search, scope, filters, sort, actions, chips, className, ...rest }: ListToolbarProps) {
  return (
    <div className={cx("pt-list-toolbar", className)} {...rest}>
      <div className="pt-list-toolbar__row" data-scope={scope ? "" : undefined}>
        <SearchField
          className="pt-list-toolbar__search"
          value={search.value}
          onValueChange={search.onValueChange}
          placeholder={search.placeholder}
          shortcut={search.shortcut}
        />
        {scope && <div className="pt-list-toolbar__scope">{scope}</div>}
        {filters && <div className="pt-list-toolbar__slot">{filters}</div>}
        {sort && <div className="pt-list-toolbar__slot">{sort}</div>}
        {actions && <div className="pt-list-toolbar__slot pt-list-toolbar__actions">{actions}</div>}
      </div>
      {chips && <div className="pt-list-toolbar__chips">{chips}</div>}
    </div>
  );
}
