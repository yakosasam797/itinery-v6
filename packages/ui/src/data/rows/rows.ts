import type { FilterValue, SortState, SortValue } from "../types";

/**
 * Keeps rows that match every active filter group (AND across groups, OR within a group).
 * `accessors[groupId](row)` returns the row's value(s) for that group. Groups without an
 * accessor or without selected values are ignored.
 */
export function filterRows<T>(
  rows: readonly T[],
  value: FilterValue,
  accessors: Record<string, (row: T) => string | readonly string[] | null | undefined>,
): T[] {
  const active = Object.entries(value).filter(([id, values]) => values && values.length > 0 && accessors[id]);
  if (active.length === 0) return rows.slice();
  return rows.filter((row) =>
    active.every(([id, selected]) => {
      const raw = accessors[id](row);
      if (raw == null) return false;
      const own = typeof raw === "string" ? [raw] : raw;
      return selected.some((wanted) => own.includes(wanted));
    }),
  );
}

/**
 * Case-insensitive search across the strings returned by `fields(row)`. Every word of the
 * query must appear in at least one field. An empty query returns all rows.
 */
export function searchRows<T>(
  rows: readonly T[],
  query: string,
  fields: (row: T) => ReadonlyArray<string | null | undefined>,
): T[] {
  const words = query.trim().toLocaleLowerCase("en-IN").split(/\s+/).filter(Boolean);
  if (words.length === 0) return rows.slice();
  return rows.filter((row) => {
    const haystack = fields(row)
      .filter((field): field is string => typeof field === "string")
      .join(" \u0000 ")
      .toLocaleLowerCase("en-IN");
    return words.every((word) => haystack.includes(word));
  });
}

export type SortKey = string | number | bigint | Date | boolean | null | undefined;

const collator = new Intl.Collator("en-IN", { numeric: true, sensitivity: "base" });

function compareKeys(a: SortKey, b: SortKey): number {
  if (a instanceof Date && b instanceof Date) return a.getTime() - b.getTime();
  if (typeof a === "number" && typeof b === "number") return a - b;
  if (typeof a === "bigint" && typeof b === "bigint") return a < b ? -1 : a > b ? 1 : 0;
  if (typeof a === "boolean" && typeof b === "boolean") return Number(a) - Number(b);
  // Strings (including ISO dates, which sort correctly as numeric-aware strings).
  return collator.compare(String(a), String(b));
}

const isEmptyKey = (key: SortKey) => key === null || key === undefined || key === "";

/**
 * Returns a sorted copy. Accepts a DataTable `SortState` ({ columnId, direction }) or a
 * SortMenu value ({ by, direction }). Strings compare with the en-IN collator (numeric
 * aware, case-insensitive); numbers numerically; Dates by time; ISO date strings sort
 * chronologically. Empty values always sort last. Stable.
 */
export function sortRows<T>(
  rows: readonly T[],
  sort: SortState | SortValue | null | undefined,
  accessors: Record<string, (row: T) => SortKey>,
): T[] {
  if (!sort) return rows.slice();
  const id = "columnId" in sort ? sort.columnId : sort.by;
  const accessor = accessors[id];
  if (!accessor) return rows.slice();
  const factor = sort.direction === "desc" ? -1 : 1;
  return rows
    .map((row, index) => ({ row, index, key: accessor(row) }))
    .sort((a, b) => {
      const aEmpty = isEmptyKey(a.key);
      const bEmpty = isEmptyKey(b.key);
      if (aEmpty || bEmpty) return aEmpty === bEmpty ? a.index - b.index : aEmpty ? 1 : -1;
      return compareKeys(a.key, b.key) * factor || a.index - b.index;
    })
    .map((entry) => entry.row);
}

/** Number of pages for `total` rows (always ≥ 1). */
export function pageCount(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
}

/** Rows of a 1-based page. Out-of-range pages are clamped to the nearest valid page. */
export function paginate<T>(rows: readonly T[], page: number, pageSize: number): T[] {
  const size = Math.max(1, Math.floor(pageSize));
  const last = pageCount(rows.length, size);
  const current = Math.min(Math.max(1, Math.floor(page) || 1), last);
  return rows.slice((current - 1) * size, current * size);
}
