import type { CSSProperties, HTMLAttributes, KeyboardEvent, MouseEvent, ReactNode } from "react";
import { Icon } from "../../icons";
import { Checkbox, IconButton, Skeleton } from "../../primitives";
import { VisuallyHidden } from "../../primitives/VisuallyHidden/VisuallyHidden";
import { Menu } from "../../overlays";
import type { MenuItem } from "../../overlays";
import { cx } from "../../utils/cx";
import type { SortState } from "../types";

export interface DataTableColumn<T> {
  id: string;
  /** Sentence case. Always a real name — for icon-action columns pass e.g. "Edit" with `headerHidden`. */
  header: string;
  /**
   * Visually hide the header text (it stays the column's accessible name) — for narrow
   * icon-action columns such as an edit button. Hidden headers are not sortable and add
   * no label to mobile cards.
   */
  headerHidden?: boolean;
  /** CSS grid track, e.g. "minmax(240px, 2fr)", "140px", "1fr". Default "minmax(120px, 1fr)". */
  width?: string;
  /** Money and counts: "end". */
  align?: "start" | "end" | "center";
  sortable?: boolean;
  cell: (row: T) => ReactNode;
  /**
   * Role in `mobileLayout="cards"`: title (first line of the card; default for the first
   * column), meta ("Header value" line; default for the rest) or hidden.
   */
  mobile?: "title" | "meta" | "hidden";
}

export interface DataTableSelection {
  selected: ReadonlySet<string>;
  onSelectedChange: (next: Set<string>) => void;
}

export interface DataTableProps<T> extends Omit<HTMLAttributes<HTMLDivElement>, "children" | "onClick"> {
  /** Accessible name, e.g. "Vendors". */
  label: string;
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowId: (row: T) => string;
  /** Human name of a row for accessible labels ("Select Trailmakers", "Actions for Trailmakers"). Defaults to the row id. */
  getRowLabel?: (row: T) => string;
  selection?: DataTableSelection;
  /** "row" highlights selected rows; "checkbox" keeps normal row surfaces. Both preserve checkbox and ARIA selection. Default "row". */
  selectionAppearance?: "row" | "checkbox";
  sort?: SortState;
  onSortChange?: (next: SortState) => void;
  /** Whole row activates on click / Enter. Clicks on interactive children are ignored. */
  onRowClick?: (row: T) => void;
  /**
   * The row whose record is open beside or over the table (a RecordPreviewPanel drawer, a split view):
   * highlighted like a selected row and marked `aria-current="true"`. Independent of checkbox `selection`.
   */
  activeRowId?: string | null;
  /** Trailing kebab column: IconButton "more-vertical" → Menu. */
  rowActions?: (row: T) => MenuItem[];
  /** 8 skeleton rows in the column layout. */
  loading?: boolean;
  /** Rendered instead of the table when rows is empty and not loading (use <EmptyState/>). */
  empty?: ReactNode;
  /** default 60px rows (entity media) · compact 44px (text-only tables). */
  density?: "default" | "compact";
  /** First/last cell padding = page gutter so content aligns with the page while the table spans edge to edge. Default true. */
  bleed?: boolean;
  /** "fit" removes inner scrolling and column minimums, retaining fr proportions. Paginate rows and use natural page height. */
  layout?: "scroll" | "fit";
  /** "cards" restacks rows as cards when the table is narrower than 640px. Default "scroll". */
  mobileLayout?: "scroll" | "cards";
}

const DEFAULT_WIDTH = "minmax(120px, 1fr)";
const SKELETON_ROWS = 8;
const SKELETON_WIDTHS = ["72%", "56%", "64%", "48%", "80%", "60%", "68%", "52%"];
const INTERACTIVE = "a, button, input, select, textarea, label, [role='button'], [role='checkbox'], [role='menuitem'], [role='menuitemradio'], [role='switch'], [data-row-click-ignore]";

/** Minimum px width of a grid track, used for the horizontal-scroll threshold. */
function trackMin(width: string): number {
  const minmax = /^minmax\(\s*(\d+(?:\.\d+)?)px/.exec(width);
  if (minmax) return Number(minmax[1]);
  const fixed = /^(\d+(?:\.\d+)?)px$/.exec(width.trim());
  if (fixed) return Number(fixed[1]);
  return 120;
}

const ARIA_SORT = { asc: "ascending", desc: "descending" } as const;

/**
 * Data grid for record lists: CSS-grid rows with a sticky header, sortable headers,
 * row selection, row activation, a trailing actions kebab, loading skeletons and an
 * empty state. Column rules stop at the last row.
 */
export function DataTable<T>({
  label,
  columns,
  rows,
  getRowId,
  getRowLabel,
  selection,
  selectionAppearance = "row",
  sort,
  onSortChange,
  onRowClick,
  activeRowId,
  rowActions,
  loading = false,
  empty,
  density = "default",
  bleed = true,
  mobileLayout = "scroll",
  layout = "scroll",
  className,
  style,
  ...rest
}: DataTableProps<T>) {
  const selectable = Boolean(selection);
  const hasActions = Boolean(rowActions);
  const interactive = selectable || Boolean(onRowClick);
  const rowLabel = (row: T) => getRowLabel?.(row) ?? getRowId(row);

  const tracks = [
    selectable && "var(--pt-table-check-col)",
    ...columns.map((column) => {
      const width = column.width ?? DEFAULT_WIDTH;
      if (layout !== "fit") return width;
      const fraction = /(\d+(?:\.\d+)?fr)\s*\)?$/.exec(width)?.[1] ?? "1fr";
      return `minmax(0, ${fraction})`;
    }),
    hasActions && "var(--pt-table-actions-col)",
  ].filter(Boolean);
  const minWidth = columns.reduce((sum, column) => sum + trackMin(column.width ?? DEFAULT_WIDTH), 0);
  const vars = {
    "--pt-table-columns": tracks.join(" "),
    "--pt-table-min": layout === "fit" ? "0px" : `${minWidth}px`,
    ...style,
  } as CSSProperties;

  const rootClass = cx(
    "pt-table",
    `pt-table--${density}`,
    bleed && "pt-table--bleed",
    layout === "fit" && "pt-table--fit",
    selectable && "pt-table--selectable",
    selectable && selectionAppearance === "checkbox" && "pt-table--selection-checkbox",
    hasActions && "pt-table--actions",
    mobileLayout === "cards" && "pt-table--cards",
    className,
  );

  const showEmpty = !loading && rows.length === 0 && empty != null;
  if (showEmpty) {
    return (
      <div className={cx(rootClass, "pt-table--empty")} style={vars} {...rest}>
        <div className="pt-table__empty">{empty}</div>
      </div>
    );
  }

  const cellRole = interactive ? "gridcell" : "cell";
  const visibleIds = rows.map(getRowId);
  const selectedCount = selection ? visibleIds.filter((id) => selection.selected.has(id)).length : 0;
  const headerChecked: boolean | "indeterminate" =
    selectedCount === 0 ? false : selectedCount === visibleIds.length ? true : "indeterminate";

  const toggleAll = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (headerChecked === true) visibleIds.forEach((id) => next.delete(id));
    else visibleIds.forEach((id) => next.add(id));
    selection.onSelectedChange(next);
  };

  const toggleRow = (id: string, checked: boolean) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (checked) next.add(id);
    else next.delete(id);
    selection.onSelectedChange(next);
  };

  const activate = (row: T) => (event: MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const hit = target.closest(INTERACTIVE);
    // Ignore clicks from interactive children (and from portalled menus, which bubble through React).
    if (hit && hit !== event.currentTarget) return;
    if (!event.currentTarget.contains(target)) return;
    onRowClick?.(row);
  };

  const activateByKey = (row: T) => (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget) return;
    if (event.key === "Enter") {
      event.preventDefault();
      onRowClick?.(row);
    } else if (event.key === " " && selectable) {
      event.preventDefault();
      const id = getRowId(row);
      toggleRow(id, !selection!.selected.has(id));
    }
  };

  const mobileRole = (column: DataTableColumn<T>, index: number) => column.mobile ?? (index === 0 ? "title" : "meta");

  const header = (
    <div role="rowgroup" className="pt-table__head">
      <div role="row" className="pt-table__row pt-table__row--head">
        {selectable && (
          <div role="columnheader" className="pt-table__cell pt-table__cell--check">
            <Checkbox
              checked={headerChecked}
              onCheckedChange={toggleAll}
              aria-label={headerChecked === true ? "Deselect all rows" : "Select all rows"}
              disabled={loading || rows.length === 0}
            />
          </div>
        )}
        {columns.map((column) => {
          const active = sort?.columnId === column.id;
          const sortable = Boolean(column.sortable && onSortChange && !column.headerHidden);
          return (
            <div
              key={column.id}
              role="columnheader"
              className="pt-table__cell pt-table__cell--head"
              data-align={column.align ?? "start"}
              aria-sort={sortable ? (active ? ARIA_SORT[sort!.direction] : "none") : undefined}
            >
              {sortable ? (
                <button
                  type="button"
                  className="pt-table__sort"
                  data-active={active || undefined}
                  onClick={() =>
                    onSortChange!({
                      columnId: column.id,
                      direction: active && sort!.direction === "asc" ? "desc" : "asc",
                    })
                  }
                >
                  <span className="pt-table__head-label">{column.header}</span>
                  <Icon
                    name={active ? (sort!.direction === "asc" ? "arrow-up" : "arrow-down") : "arrow-up-down"}
                    size="xs"
                    className="pt-table__sort-icon"
                  />
                </button>
              ) : (
                column.headerHidden ? (
                  <VisuallyHidden>{column.header}</VisuallyHidden>
                ) : (
                  <span className="pt-table__head-label">{column.header}</span>
                )
              )}
            </div>
          );
        })}
        {hasActions && (
          <div role="columnheader" className="pt-table__cell pt-table__cell--head pt-table__cell--actions">
            <span className="pt-table__head-label">Actions</span>
          </div>
        )}
      </div>
    </div>
  );

  const skeletonRows = Array.from({ length: SKELETON_ROWS }, (_, rowIndex) => (
    <div key={rowIndex} role="row" className="pt-table__row pt-table__row--loading">
      {selectable && (
        <div role={cellRole} className="pt-table__cell pt-table__cell--check">
          <Skeleton width={18} height={18} radius="sm" />
        </div>
      )}
      {columns.map((column, columnIndex) => (
        <div
          key={column.id}
          role={cellRole}
          className="pt-table__cell"
          data-align={column.align ?? "start"}
          data-mobile={mobileRole(column, columnIndex)}
        >
          {columnIndex === 0 && density === "default" ? (
            <span className="pt-table__skeleton-entity">
              <Skeleton width="var(--pt-size-media-cell)" height="var(--pt-size-media-cell)" radius="md" />
              <Skeleton lines={2} width={SKELETON_WIDTHS[rowIndex % SKELETON_WIDTHS.length]} />
            </span>
          ) : (
            <Skeleton width={SKELETON_WIDTHS[(rowIndex + columnIndex) % SKELETON_WIDTHS.length]} />
          )}
        </div>
      ))}
      {hasActions && (
        <div role={cellRole} className="pt-table__cell pt-table__cell--actions">
          <Skeleton width="var(--pt-size-control-md)" height="var(--pt-size-control-md)" radius="md" />
        </div>
      )}
    </div>
  ));

  const bodyRows = rows.map((row) => {
    const id = getRowId(row);
    const selected = selection?.selected.has(id) ?? false;
    const name = rowLabel(row);
    return (
      <div
        key={id}
        role="row"
        className={cx("pt-table__row", onRowClick && "pt-table__row--clickable")}
        aria-selected={selectable ? selected : undefined}
        data-selected={selected || undefined}
        data-active={activeRowId === id || undefined}
        aria-current={activeRowId === id ? "true" : undefined}
        tabIndex={onRowClick ? 0 : undefined}
        onClick={onRowClick ? activate(row) : undefined}
        onKeyDown={onRowClick || selectable ? activateByKey(row) : undefined}
      >
        {selectable && (
          <div role={cellRole} className="pt-table__cell pt-table__cell--check">
            <Checkbox checked={selected} onCheckedChange={(checked) => toggleRow(id, checked)} aria-label={`Select ${name}`} />
          </div>
        )}
        {columns.map((column, columnIndex) => (
          <div
            key={column.id}
            role={cellRole}
            className="pt-table__cell"
            data-align={column.align ?? "start"}
            data-mobile={mobileRole(column, columnIndex)}
            data-label={(!column.headerHidden && column.header) || undefined}
          >
            {column.cell(row)}
          </div>
        ))}
        {rowActions && (
          <div role={cellRole} className="pt-table__cell pt-table__cell--actions">
            <Menu
              align="end"
              items={rowActions(row)}
              trigger={
                <IconButton icon="more-vertical" label={`Actions for ${name}`} variant="outline" size="md" tooltip={false} />
              }
            />
          </div>
        )}
      </div>
    );
  });

  return (
    <div className={rootClass} style={vars} {...rest}>
      <div className="pt-table__scroll">
        <div
          role={interactive ? "grid" : "table"}
          aria-label={label}
          aria-busy={loading || undefined}
          aria-multiselectable={selectable || undefined}
          className="pt-table__grid"
        >
          {header}
          <div role="rowgroup" className="pt-table__body">
            {loading ? skeletonRows : bodyRows}
          </div>
        </div>
      </div>
    </div>
  );
}
