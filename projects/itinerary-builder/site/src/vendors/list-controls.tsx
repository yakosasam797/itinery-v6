import { useState, type ReactNode } from "react";
import {
  FilterChips,
  FilterMenu,
  ListToolbar,
  SortMenu,
  TableFooter,
  type FilterGroup,
  type FilterValue,
  type Noun,
  type SortValue,
} from "@paryatech/ui";

export const options = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort().map((value) => ({ value, label: value }));
export const accepts = (filters: FilterValue, group: string, ...values: string[]) =>
  !filters[group]?.length || values.some((value) => filters[group].includes(value));

export function useListControls(initial: SortValue) {
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState<FilterValue>({});
  const [sort, setSort] = useState(initial);
  const [page, setPage] = useState(1);
  const clear = () => {
    setQuery("");
    setFilters({});
    setPage(1);
  };
  const changeSort = (value: SortValue) => {
    setSort(value);
    setPage(1);
  };
  const changeFilters = (value: FilterValue) => {
    setFilters(value);
    setPage(1);
  };
  const size = 15;
  const current = (total: number) => Math.min(page, Math.max(1, Math.ceil(total / size)));
  return {
    query,
    filters,
    sort,
    changeSort,
    setPage,
    changeFilters,
    clear,
    tableSort: { columnId: sort.by, direction: sort.direction },
    sortTable: ({ columnId, direction }: { columnId: string; direction: SortValue["direction"] }) =>
      changeSort({ by: columnId, direction }),
    rows: <T,>(rows: T[]) => rows.slice((current(rows.length) - 1) * size, current(rows.length) * size),
    footer: (total: number, noun: Noun) => (
      <TableFooter page={current(total)} pageSize={size} total={total} noun={noun} onPageChange={setPage} />
    ),
    toolbar: (
      placeholder: string,
      groups: FilterGroup[],
      sortOptions: { value: string; label: string }[],
      options?: { filterGroups?: FilterGroup[]; vendorPicker?: ReactNode },
    ) => (
      <ListToolbar
        search={{
          value: query,
          onValueChange: (value) => {
            setQuery(value);
            setPage(1);
          },
          placeholder,
          shortcut: "/",
        }}
        filters={<div className="vendors-filter-controls">
          <FilterMenu groups={options?.filterGroups ?? groups} value={filters} onValueChange={changeFilters} />
          {options?.vendorPicker}
        </div>}
        sort={<SortMenu options={sortOptions} value={sort} onValueChange={changeSort} />}
        chips={
          <FilterChips
            groups={groups}
            value={filters}
            onValueChange={changeFilters}
            onClearAll={() => changeFilters({})}
          />
        }
      />
    ),
  };
}
