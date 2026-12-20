import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DataTable } from "./DataTable";
import type { DataTableColumn } from "./DataTable";
import { DateCell, EntityCell, MoneyCell, PersonCell } from "./cells";
import { Tag } from "../../primitives";
import { EmptyState } from "../EmptyState/EmptyState";
import type { SortState } from "../types";

type Vendor = { id: string; name: string; code: string; city: string; balance: number };

const vendors: Vendor[] = [
  { id: "v1", name: "Trailmakers Experiences", code: "V-TRAILMAKERS", city: "Kochi", balance: 300000 },
  { id: "v2", name: "Example Hospitality", code: "V-EXHOSP", city: "Kochi", balance: 0 },
  { id: "v3", name: "Atlas Visa Services", code: "V-ATLASVISA", city: "Mumbai", balance: 45000 },
];

const columns: DataTableColumn<Vendor>[] = [
  { id: "name", header: "Vendor", sortable: true, width: "minmax(240px, 2fr)", cell: (v) => <EntityCell title={v.name} code={v.code} media={{}} /> },
  { id: "city", header: "Location", cell: (v) => v.city },
  { id: "balance", header: "Balance", align: "end", sortable: true, cell: (v) => <MoneyCell amount={v.balance} /> },
];

const base = { label: "Vendors", columns, rows: vendors, getRowId: (v: Vendor) => v.id, getRowLabel: (v: Vendor) => v.name };

describe("DataTable", () => {
  it.each(["row", "checkbox"] as const)("preserves checkbox and keyboard selection with %s appearance", async (selectionAppearance) => {
    const user = userEvent.setup();
    function Selectable() {
      const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(["v1"]));
      return <DataTable {...base} selectionAppearance={selectionAppearance} selection={{ selected, onSelectedChange: setSelected }} onRowClick={() => {}} activeRowId="v3" />;
    }
    render(<Selectable />);
    const grid = screen.getByRole("grid", { name: "Vendors" });
    expect(grid).toHaveAttribute("aria-multiselectable", "true");
    const rows = within(grid).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveAttribute("aria-selected", "true");
    expect(within(rows[0]).getByRole("checkbox")).toBeChecked();
    await user.click(screen.getByRole("checkbox", { name: "Select Example Hospitality" }));
    expect(rows[1]).toHaveAttribute("aria-selected", "true");
    rows[1].focus();
    await user.keyboard(" ");
    expect(rows[1]).toHaveAttribute("aria-selected", "false");
    expect(rows[2]).toHaveAttribute("aria-current", "true");
    expect(rows[2]).toHaveAttribute("data-active", "true");
    expect(rows[2]).toHaveAttribute("aria-selected", "false");
  });

  it("keeps the existing appearance by default and exposes checkbox-only styling only when requested", () => {
    const selection = { selected: new Set(["v1"]), onSelectedChange: vi.fn() };
    const { container, rerender } = render(<DataTable {...base} selection={selection} />);
    expect(container.firstChild).not.toHaveClass("pt-table--selection-checkbox");
    rerender(<DataTable {...base} selection={selection} selectionAppearance="checkbox" />);
    expect(container.firstChild).toHaveClass("pt-table--selection-checkbox");
    expect(screen.getAllByRole("row")[1]).toHaveAttribute("aria-selected", "true");
  });

  it("opts into proportional fitted columns without changing the default scroll layout", async () => {
    const onOpen = vi.fn();
    const { rerender } = render(<DataTable {...base} onRowClick={onOpen} layout="fit" mobileLayout="cards" />);
    const table = screen.getByRole("grid", { name: "Vendors" }).closest(".pt-table") as HTMLElement;
    expect(table).toHaveClass("pt-table--fit", "pt-table--cards");
    expect(table.style.getPropertyValue("--pt-table-min")).toBe("0px");
    expect(table.style.getPropertyValue("--pt-table-columns")).toContain("minmax(0, 2fr)");
    expect(screen.getByText("V-TRAILMAKERS")).toBeVisible();
    await userEvent.click(screen.getByText("Trailmakers Experiences"));
    expect(onOpen).toHaveBeenCalledWith(vendors[0]);
    rerender(<DataTable {...base} />);
    const defaultTable = screen.getByRole("table", { name: "Vendors" }).closest(".pt-table") as HTMLElement;
    expect(defaultTable).not.toHaveClass("pt-table--fit");
    expect(defaultTable.style.getPropertyValue("--pt-table-min")).toBe("480px");
    expect(defaultTable.style.getPropertyValue("--pt-table-columns")).toContain("minmax(240px, 2fr)");
  });

  it("renders a table with headers and rows", () => {
    render(<DataTable {...base} />);
    const table = screen.getByRole("table", { name: "Vendors" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Vendor", "Location", "Balance"]);
    expect(within(table).getAllByRole("row")).toHaveLength(4);
    expect(screen.getByText("V-TRAILMAKERS")).toBeInTheDocument();
    expect(screen.getByText("₹3,00,000")).toBeInTheDocument();
  });

  it("toggles sort direction and exposes aria-sort", async () => {
    const user = userEvent.setup();
    const onSortChange = vi.fn();
    const { rerender } = render(<DataTable {...base} sort={{ columnId: "name", direction: "asc" }} onSortChange={onSortChange} />);
    const nameHeader = screen.getAllByRole("columnheader")[0];
    expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
    expect(screen.getAllByRole("columnheader")[2]).toHaveAttribute("aria-sort", "none");
    expect(screen.getAllByRole("columnheader")[1]).not.toHaveAttribute("aria-sort");

    await user.click(within(nameHeader).getByRole("button", { name: "Vendor" }));
    expect(onSortChange).toHaveBeenLastCalledWith({ columnId: "name", direction: "desc" });

    await user.click(screen.getByRole("button", { name: "Balance" }));
    expect(onSortChange).toHaveBeenLastCalledWith({ columnId: "balance", direction: "asc" });

    rerender(<DataTable {...base} sort={{ columnId: "name", direction: "desc" }} onSortChange={onSortChange} />);
    expect(screen.getAllByRole("columnheader")[0]).toHaveAttribute("aria-sort", "descending");
  });

  it.each(["row", "checkbox"] as const)("%s selection drives the header checkbox and ARIA state (indeterminate → all → none)", async (selectionAppearance) => {
    const user = userEvent.setup();
    function Harness() {
      const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
      return <DataTable {...base} selection={{ selected, onSelectedChange: setSelected }} selectionAppearance={selectionAppearance} />;
    }
    render(<Harness />);
    expect(screen.getByRole("grid", { name: "Vendors" })).toHaveAttribute("aria-multiselectable", "true");
    const all = screen.getByRole("checkbox", { name: "Select all rows" });
    expect(all).toHaveAttribute("aria-checked", "false");

    await user.click(screen.getByRole("checkbox", { name: "Select Example Hospitality" }));
    expect(all).toHaveAttribute("aria-checked", "mixed");
    const row = screen.getByRole("checkbox", { name: "Select Example Hospitality" }).closest("[role='row']")!;
    expect(row).toHaveAttribute("aria-selected", "true");

    await user.click(all);
    for (const vendor of vendors) {
      expect(screen.getByRole("checkbox", { name: `Select ${vendor.name}` })).toHaveAttribute("aria-checked", "true");
    }
    const deselect = screen.getByRole("checkbox", { name: "Deselect all rows" });
    await user.click(deselect);
    expect(screen.getByRole("checkbox", { name: "Select all rows" })).toHaveAttribute("aria-checked", "false");
    for (const vendor of vendors) {
      expect(screen.getByRole("checkbox", { name: `Select ${vendor.name}` }).closest("[role='row']")).toHaveAttribute("aria-selected", "false");
    }
  });

  it("supports keyboard bulk selection in checkbox appearance while preserving off-page selections and the active record", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    const onSelectedChange = vi.fn();
    function Harness() {
      const [selected, setSelected] = useState<ReadonlySet<string>>(new Set(["off-page"]));
      return <DataTable {...base} mobileLayout="cards" selectionAppearance="checkbox" activeRowId="v2" onRowClick={onRowClick}
        selection={{ selected, onSelectedChange: (next) => { onSelectedChange(next); setSelected(next); } }} />;
    }
    const { container } = render(<Harness />);
    const root = container.firstElementChild;
    expect(root).toHaveClass("pt-table--selection-checkbox", "pt-table--cards");
    const active = screen.getByText("Example Hospitality").closest("[role='row']") as HTMLElement;
    expect(active).toHaveAttribute("aria-current", "true");
    expect(active).toHaveAttribute("aria-selected", "false");
    active.focus();
    await user.keyboard(" ");
    expect(screen.getByRole("checkbox", { name: "Select Example Hospitality" })).toHaveAttribute("aria-checked", "true");
    expect(active).toHaveAttribute("aria-selected", "true");
    expect(active).toHaveAttribute("data-active", "true");
    expect(active).toHaveAttribute("aria-current", "true");
    expect(onRowClick).not.toHaveBeenCalled();
    expect(onSelectedChange).toHaveBeenLastCalledWith(new Set(["off-page", "v2"]));
    await user.click(screen.getByRole("checkbox", { name: "Select all rows" }));
    await user.click(screen.getByRole("checkbox", { name: "Deselect all rows" }));
    expect(onSelectedChange).toHaveBeenLastCalledWith(new Set(["off-page"]));
    expect(active).toHaveAttribute("aria-current", "true");
    expect(active).toHaveAttribute("data-active", "true");
    expect(active).toHaveAttribute("aria-selected", "false");
  });

  it("preserves the default row appearance and exposes selection independently from open-record state", () => {
    const { container } = render(<DataTable {...base} selection={{ selected: new Set(["v1"]), onSelectedChange: () => {} }} activeRowId="v2" />);
    expect(container.firstElementChild).not.toHaveClass("pt-table--selection-checkbox");
    const selected = screen.getByText("Trailmakers Experiences").closest("[role='row']");
    const active = screen.getByText("Example Hospitality").closest("[role='row']");
    expect(selected).toHaveAttribute("data-selected", "true");
    expect(selected).not.toHaveAttribute("aria-current");
    expect(active).toHaveAttribute("data-active", "true");
    expect(active).toHaveAttribute("aria-current", "true");
    expect(active).toHaveAttribute("aria-selected", "false");
  });

  it("activates rows on click and Enter, but not from interactive children", async () => {
    const user = userEvent.setup();
    const onRowClick = vi.fn();
    function Harness() {
      const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
      return <DataTable {...base} onRowClick={onRowClick} selection={{ selected, onSelectedChange: setSelected }} />;
    }
    render(<Harness />);
    await user.click(screen.getByText("Atlas Visa Services"));
    expect(onRowClick).toHaveBeenCalledWith(vendors[2]);

    const row = screen.getByText("Example Hospitality").closest("[role='row']") as HTMLElement;
    expect(row).toHaveAttribute("tabindex", "0");
    row.focus();
    await user.keyboard("{Enter}");
    expect(onRowClick).toHaveBeenLastCalledWith(vendors[1]);
    expect(onRowClick).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole("checkbox", { name: "Select Trailmakers Experiences" }));
    expect(onRowClick).toHaveBeenCalledTimes(2);
  });

  it("renders a row actions menu", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onRowClick = vi.fn();
    render(
      <DataTable
        {...base}
        onRowClick={onRowClick}
        rowActions={(v) => [
          { id: "edit", label: "Edit", icon: "pencil", onSelect: () => onEdit(v.id) },
          { id: "archive", label: "Archive", icon: "archive", destructive: true, onSelect: () => {} },
        ]}
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Actions" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Actions for Atlas Visa Services" }));
    const menu = await screen.findByRole("menu");
    await user.click(within(menu).getByRole("menuitem", { name: "Edit" }));
    expect(onEdit).toHaveBeenCalledWith("v3");
    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("shows 8 skeleton rows while loading", () => {
    const { container } = render(<DataTable {...base} rows={[]} loading />);
    expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
    expect(container.querySelectorAll(".pt-table__row--loading")).toHaveLength(8);
    expect(container.querySelectorAll(".pt-table__row--loading")[0].querySelectorAll("[role='cell']")).toHaveLength(3);
  });

  it("keeps the selection and actions columns in the loading skeleton", () => {
    const { container } = render(
      <DataTable {...base} rows={[]} loading selection={{ selected: new Set(), onSelectedChange: () => {} }} rowActions={() => []} />,
    );
    const grid = screen.getByRole("grid", { name: "Vendors" });
    const headers = within(grid).getAllByRole("columnheader");
    expect(headers).toHaveLength(5);
    expect(screen.getByRole("checkbox", { name: "Select all rows" })).toBeDisabled();
    const skeletonRows = container.querySelectorAll(".pt-table__row--loading");
    expect(skeletonRows).toHaveLength(8);
    for (const row of skeletonRows) {
      const cells = row.querySelectorAll("[role='gridcell']");
      expect(cells).toHaveLength(headers.length);
      expect(cells[0]).toHaveClass("pt-table__cell--check");
      expect(cells[cells.length - 1]).toHaveClass("pt-table__cell--actions");
    }
    // Same grid template as the loaded table, so nothing shifts when rows arrive.
    expect((container.firstElementChild as HTMLElement).style.getPropertyValue("--pt-table-columns")).toMatch(
      /^var\(--pt-table-check-col\) .* var\(--pt-table-actions-col\)$/,
    );
  });

  it("visually hides a header marked headerHidden but keeps its accessible name", async () => {
    const onSortChange = vi.fn();
    const withEdit: DataTableColumn<Vendor>[] = [
      ...columns,
      { id: "edit", header: "Edit", headerHidden: true, sortable: true, width: "72px", cell: (v) => <button type="button">Edit {v.name}</button> },
    ];
    const { container } = render(<DataTable {...base} columns={withEdit} sort={{ columnId: "name", direction: "asc" }} onSortChange={onSortChange} mobileLayout="cards" />);
    const header = screen.getByRole("columnheader", { name: "Edit" });
    expect(within(header).getByText("Edit")).toHaveClass("pt-visually-hidden");
    expect(within(header).queryByRole("button")).toBeNull();
    expect(header).not.toHaveAttribute("aria-sort");
    const lastCells = container.querySelectorAll(".pt-table__body .pt-table__row > .pt-table__cell:last-child");
    expect(lastCells[0]).not.toHaveAttribute("data-label");
  });

  it("renders the empty node instead of the table", () => {
    render(<DataTable {...base} rows={[]} empty={<EmptyState variant="no-results" title="No vendors match these filters" />} />);
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "No vendors match these filters" })).toBeInTheDocument();
  });

  it("preserves complete card identity and keyboard row actions without changing desktop cell defaults", async () => {
    const title = 'Kerala backwaters and Munnar tea estates — Jain family anniversary';
    const customer = 'Jain family and friends travelling together from Bengaluru';
    const onSelect = vi.fn();
    const { container } = render(<DataTable label="Trips" columns={[{ id: 'title', header: 'Trip', mobile: 'title', cell: () => <EntityCell title={title} subtitle={customer} media={{ icon: 'bookings' }} /> }]} rows={[{ id: 'trip' }]} getRowId={row => row.id} getRowLabel={() => title} mobileLayout="cards" rowActions={() => [{ id: 'open', label: 'Open trip', onSelect }]} />);
    expect(container.firstElementChild).toHaveClass('pt-table--cards');
    expect(screen.getByText(title)).toHaveAttribute('title', title);
    expect(screen.getByText(customer)).toBeInTheDocument();
    const actions = screen.getByRole('button', { name: /Actions/ });
    actions.focus();
    await userEvent.keyboard('{Enter}');
    await userEvent.click(screen.getByRole('menuitem', { name: 'Open trip' }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(actions).toHaveFocus();
    const fs: { readFileSync: (path: string, encoding: 'utf8') => string } = await import(/* @vite-ignore */ 'node:fs' as string);
    const css = fs.readFileSync('src/data/DataTable/DataTable.css', 'utf8');
    const mobile = css.slice(css.indexOf('@container pt-table (max-width: 639px)'));
    expect(mobile).toMatch(/\.pt-table--cards \.pt-entity-cell__title/);
    expect(mobile).toMatch(/\.pt-table--cards \.pt-entity-cell__subtitle/);
    expect(mobile).toMatch(/white-space:\s*normal/);
    const cells = fs.readFileSync('src/data/DataTable/cells.css', 'utf8');
    expect(cells).toMatch(/text-overflow:\s*ellipsis/);
    expect(cells).toMatch(/white-space:\s*nowrap/);
  });

  it("builds the grid template from the columns", () => {
    const { container } = render(<DataTable {...base} selection={{ selected: new Set(), onSelectedChange: () => {} }} rowActions={() => []} />);
    const root = container.firstElementChild as HTMLElement;
    expect(root.style.getPropertyValue("--pt-table-columns")).toBe(
      "var(--pt-table-check-col) minmax(240px, 2fr) minmax(120px, 1fr) minmax(120px, 1fr) var(--pt-table-actions-col)",
    );
    expect(root.style.getPropertyValue("--pt-table-min")).toBe("480px");
    expect(root).toHaveClass("pt-table--bleed");
  });
});

describe("cells", () => {
  it("DateCell formats civil dates", () => {
    render(<DateCell value="2026-12-12" icon />);
    expect(screen.getByText("12 Dec 2026")).toHaveAttribute("datetime", "2026-12-12");
  });

  it("DateCell formats a civil date range and keeps icon and tone", () => {
    const { container } = render(<DateCell value="2026-12-12" to="2026-12-16" icon tone="danger" />);
    expect(screen.getByText("12–16 Dec 2026")).toHaveAttribute("data-to", "2026-12-16");
    expect(container.querySelector("[data-icon='calendar']")).not.toBeNull();
    expect(container.firstElementChild).toHaveClass("pt-date-cell--danger");
  });

  it("DateCell ranges across months and years", () => {
    render(<DateCell value="2026-12-28" to="2027-01-03" />);
    expect(screen.getByText(/28 Dec 2026\s*–\s*3 Jan 2027/)).toBeInTheDocument();
  });

  it("keeps the code and subtitle together on one secondary line", () => {
    const { container } = render(<EntityCell title="Jain Family" code="CUST-0001" subtitle="Hyderabad · 5 trips" />);
    const text = container.querySelector(".pt-entity-cell__text")!;
    expect(text.children).toHaveLength(2);
    const meta = container.querySelector(".pt-entity-cell__meta")!;
    expect(meta).toHaveTextContent("CUST-0001·Hyderabad · 5 trips");
    expect(meta.querySelector(".pt-entity-cell__separator")).toHaveAttribute("aria-hidden", "true");
  });

  it("EntityCell renders inline tags after the title", () => {
    const { container } = render(<EntityCell title="Anita Sharma" media={{ tone: "person" }} tags={<Tag size="sm">Primary</Tag>} />);
    const heading = container.querySelector(".pt-cell-heading")!;
    expect(heading.firstElementChild).toHaveTextContent("Anita Sharma");
    expect(heading.querySelector(".pt-cell-heading__tags")).toHaveTextContent("Primary");
  });

  it("EntityCell renders a 40px document-type tile as media", () => {
    render(<EntityCell title="GST registration" code="gst-27aakct.pdf" media={{ documentType: "gst-certificate", icon: "file" }} />);
    const tile = screen.getByRole("img", { name: "GST certificate" });
    expect(tile).toHaveTextContent("GST");
    expect(tile).toHaveClass("pt-document-tile--lg");
  });

  it("PersonCell renders inline tags after the name", () => {
    const { container } = render(<PersonCell name="Vimal Joseph" subtitle="vimal@paryatech.in" tags={<Tag size="sm">You</Tag>} />);
    expect(container.querySelector(".pt-cell-heading__tags")).toHaveTextContent("You");
    expect(screen.getByText("Vimal Joseph")).toHaveAttribute("title", "Vimal Joseph");
  });

  it("EntityCell falls back to initials", () => {
    render(<EntityCell title="Kerala Heritage Hotels" code="V-KHERITAGE" media={{}} />);
    expect(screen.getByText("KH")).toBeInTheDocument();
  });

  it("sort state type is usable", () => {
    const state: SortState = { columnId: "name", direction: "asc" };
    expect(state.direction).toBe("asc");
  });

  it("marks the active row (open preview) with aria-current and data-active", () => {
    type R = { id: string; name: string };
    const rows: R[] = [{ id: "a", name: "Alpha" }, { id: "b", name: "Beta" }];
    render(
      <DataTable<R>
        label="Rows"
        columns={[{ id: "name", header: "Name", cell: (r) => r.name }]}
        rows={rows}
        getRowId={(r) => r.id}
        onRowClick={() => {}}
        activeRowId="b"
      />,
    );
    const [, beta] = screen.getAllByRole("row").slice(1);
    expect(beta).toHaveAttribute("aria-current", "true");
    expect(beta).toHaveAttribute("data-active", "true");
    expect(screen.getAllByRole("row")[1]).not.toHaveAttribute("aria-current");
  });
});
