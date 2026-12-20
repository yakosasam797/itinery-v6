import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TableFooter, tableRangeText } from "./TableFooter";
import { BulkActionBar } from "../BulkActionBar/BulkActionBar";
import { EmptyState } from "../EmptyState/EmptyState";
import { SortMenu } from "../SortMenu/SortMenu";
import { ListToolbar } from "../ListToolbar/ListToolbar";
import { Button } from "../../primitives";

const noun = { one: "vendor", other: "vendors" };

describe("TableFooter", () => {
  it("formats the range", () => {
    expect(tableRangeText(1, 12, 12, noun)).toBe("Showing 1–12 of 12 vendors");
    expect(tableRangeText(2, 10, 25, noun)).toBe("Showing 11–20 of 25 vendors");
    expect(tableRangeText(1, 10, 1, noun)).toBe("Showing 1–1 of 1 vendor");
    expect(tableRangeText(1, 10, 0, noun)).toBe("No vendors");
    expect(tableRangeText(1, 50, 125000, noun)).toBe("Showing 1–50 of 1,25,000 vendors");
  });

  it("renders the range with pagination", () => {
    const { container } = render(<TableFooter page={1} pageSize={12} total={12} noun={noun} onPageChange={() => {}} />);
    expect(screen.getByText("Showing 1–12 of 12 vendors")).toBeInTheDocument();
    expect(container.firstElementChild).not.toHaveClass("pt-table-footer--sticky");
  });

  it("docks to the bottom of its scroll parent when sticky", () => {
    const { container } = render(<TableFooter sticky page={2} pageSize={8} total={20} noun={noun} onPageChange={() => {}} />);
    expect(container.firstElementChild).toHaveClass("pt-table-footer", "pt-table-footer--sticky");
  });
});

describe("BulkActionBar", () => {
  it("renders nothing without a selection", () => {
    const { container } = render(
      <BulkActionBar count={0} noun={noun} onClear={() => {}}>
        <Button>Export</Button>
      </BulkActionBar>,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("shows the count and clears", async () => {
    const user = userEvent.setup();
    const onClear = vi.fn();
    render(
      <BulkActionBar count={2} noun={noun} onClear={onClear}>
        <Button variant="brand">Export</Button>
      </BulkActionBar>,
    );
    expect(screen.getByRole("region", { name: "Bulk actions" })).toHaveTextContent("2 vendors selected");
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(onClear).toHaveBeenCalled();
  });
});

describe("EmptyState", () => {
  it("uses variant defaults", () => {
    render(<EmptyState variant="no-results" secondaryAction={<Button>Clear filters</Button>} />);
    expect(screen.getByRole("status")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3, name: "No results" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Clear filters" })).toBeInTheDocument();
  });

  it("announces errors", () => {
    render(<EmptyState variant="error" title="Couldn't load vendors" headingLevel={2} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Couldn't load vendors");
    expect(screen.getByRole("heading", { level: 2 })).toBeInTheDocument();
  });
});

describe("SortMenu", () => {
  it("shows the current field and changes field and direction", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <SortMenu
        options={[{ value: "name", label: "Name" }, { value: "updated", label: "Last updated" }]}
        value={{ by: "name", direction: "asc" }}
        onValueChange={onValueChange}
      />,
    );
    const trigger = screen.getByRole("button", { name: "Sort: Name" });
    await user.click(trigger);
    expect(await screen.findByRole("menuitemradio", { name: "Name" })).toHaveAttribute("aria-checked", "true");
    await user.click(screen.getByRole("menuitemradio", { name: "Last updated" }));
    expect(onValueChange).toHaveBeenLastCalledWith({ by: "updated", direction: "asc" });

    await user.click(trigger);
    await user.click(await screen.findByRole("menuitemradio", { name: "Descending" }));
    expect(onValueChange).toHaveBeenLastCalledWith({ by: "name", direction: "desc" });
  });
});

describe("ListToolbar", () => {
  it("renders the search and slots", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(
      <ListToolbar
        search={{ value: "", onValueChange, placeholder: "Search vendors" }}
        filters={<Button>Filters</Button>}
        chips={null}
      />,
    );
    await user.type(screen.getByRole("searchbox", { name: "Search vendors" }), "k");
    expect(onValueChange).toHaveBeenCalledWith("k");
    expect(screen.getByRole("button", { name: "Filters" })).toBeInTheDocument();
  });
});
