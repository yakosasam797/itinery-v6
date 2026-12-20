import type { IconName } from "../icons";

export type SortDirection = "asc" | "desc";

/** Sort state of a DataTable (column id + direction). */
export type SortState = { columnId: string; direction: SortDirection };

/** Value of a SortMenu (field + direction). */
export type SortValue = { by: string; direction: SortDirection };

/** Pluralised noun used in counts: { one: "vendor", other: "vendors" }. */
export type Noun = { one: string; other: string };

export interface FilterOption {
  value: string;
  label: string;
  icon?: IconName;
  /** Optional mono count shown at the end of the option row. */
  count?: number;
}

export interface FilterGroup {
  id: string;
  /** Group legend and chip label, e.g. "Service category". */
  label: string;
  options: FilterOption[];
  /**
   * multiple (default) = checkboxes, OR within the group;
   * single = radios; toggle = ONE option rendered as a Switch row
   * (e.g. "Outstanding balance"), value is [option.value] when on.
   */
  selection?: "multiple" | "single" | "toggle";
  /** Short chip label when `label` is long, e.g. "Service" for "Service category". */
  chipLabel?: string;
}

/** Selected values per group id. Empty / missing arrays mean "no filter". */
export type FilterValue = Record<string, string[]>;

/** Number of selected values across all groups (the Filters trigger badge). */
export function countActiveFilters(value: FilterValue): number {
  let count = 0;
  for (const values of Object.values(value)) count += values?.length ?? 0;
  return count;
}
