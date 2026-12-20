import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MinorRateMatrix, type MinorRateMatrixProps } from "./MinorRateMatrix";
import { type MinorRateMatrixValues } from "./model";
import { rateCellKey, type RateMatrixGroup } from "../model";

const rows = [{ id: "room", label: "Deluxe" }, { id: "child", label: "Child" }];
const groups: RateMatrixGroup[] = [{ id: "peak", name: "Peak", columns: [{ id: "cp", label: "CP" }, { id: "ap", label: "AP" }] }, { id: "low", name: "Low", columns: [{ id: "cp", label: "CP" }] }];
const key = (row: string, group = "peak", column = "cp") => rateCellKey(row, group, column);
const initial: MinorRateMatrixValues = { [key("room")]: { state: "price", amountMinor: 900719925474099301n }, [key("room", "peak", "ap")]: { state: "na" }, [key("child")]: { state: "free" } };
function Harness(props: Partial<MinorRateMatrixProps> & { onChange?: (next: MinorRateMatrixValues, keys: string[]) => void }) {
  const [values, setValues] = useState(initial);
  const { onChange, ...rest } = props;
  return <MinorRateMatrix aria-label="Rates" rows={rows} groups={groups} currency="INR" mode="edit" values={values} onValuesChange={(next, keys) => { setValues(next); onChange?.(next, keys); }} {...rest} />;
}
function cell(row: string, index = 0) { return within(screen.getByRole("rowheader", { name: row }).closest('[role="row"]') as HTMLElement).getAllByRole("gridcell")[index]; }
function paste(text: string) { fireEvent.paste(screen.getByRole("grid"), { clipboardData: { getData: () => text } }); }

describe("MinorRateMatrix", () => {
  it("renders four states with exact money and no edit controls in view mode", () => {
    render(<MinorRateMatrix aria-label="Rates" rows={rows} groups={groups} currency="INR" values={initial} />);
    expect(cell("Deluxe")).toHaveTextContent("₹9,00,71,99,25,47,40,993.01");
    expect(cell("Deluxe", 1)).toHaveTextContent("Not applicable");
    expect(cell("Child")).toHaveTextContent("Free");
    expect(cell("Child", 1)).toHaveTextContent("Not priced");
    expect(screen.getByRole("grid")).toHaveAttribute("aria-readonly", "true");
    expect(screen.queryByRole("button", { name: "Undo" })).not.toBeInTheDocument();
  });
  it("counts each consecutive row-group header in the accessible grid dimensions", () => {
    const grouped = [{ id: "a", label: "A", group: "Rooms" }, { id: "b", label: "B", group: "Extras" }, { id: "c", label: "C", group: "Rooms" }];
    render(<MinorRateMatrix aria-label="Grouped rates" rows={grouped} groups={groups} currency="INR" values={{}} />);
    expect(screen.getByRole("grid")).toHaveAttribute("aria-rowcount", "8");
    expect(screen.getAllByRole("row").at(-1)).toHaveAttribute("aria-rowindex", "8");
  });

  it("edits a huge decimal, keeps invalid precision open, then commits exact bigint", async () => {
    const user = userEvent.setup(); const changed = vi.fn(); render(<Harness onChange={changed} />);
    await user.click(cell("Deluxe")); await user.keyboard("{Enter}");
    const input = screen.getByRole("textbox", { name: /Deluxe, Peak CP/ });
    expect(input).toHaveValue("9007199254740993.01");
    await user.clear(input); await user.paste("9007199254740993.123"); await user.keyboard("{Enter}");
    expect(input).toHaveAttribute("aria-invalid", "true"); expect(changed).not.toHaveBeenCalled();
    await user.clear(input); await user.paste("9007199254740993.99"); await user.keyboard("{Enter}");
    expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ [key("room")]: { state: "price", amountMinor: 900719925474099399n } }), [key("room")]);
    expect(cell("Child")).toHaveFocus();
  });
  it("rejects a whole paste with ambiguous dash then accepts an explicit choice", async () => {
    const user = userEvent.setup(); const changed = vi.fn(); const { rerender } = render(<Harness onChange={changed} />);
    await user.click(cell("Deluxe")); paste("100.01\t-\tFree\nNA\t0\t");
    expect(changed).not.toHaveBeenCalled(); expect(screen.getByText(/Paste rejected/)).toHaveTextContent("No rates changed");
    rerender(<Harness onChange={changed} dashState="na" />); paste("100.01\t-\tFree\nNA\t0\t");
    expect(cell("Deluxe")).toHaveTextContent("₹100.01"); expect(cell("Deluxe", 1)).toHaveAttribute("data-rate-state", "na");
    expect(cell("Child", 1)).toHaveTextContent("₹0.00"); expect(cell("Child", 1)).toHaveAttribute("data-rate-state", "price");
  });
  it("fills a range by paste, adjusts priced cells by 1.25% and undoes full commands", async () => {
    const user = userEvent.setup(); render(<Harness />);
    await user.click(cell("Deluxe")); await user.keyboard("{Shift>}{ArrowRight}{ArrowDown}{/Shift}"); paste("100.00");
    expect(cell("Child", 1)).toHaveTextContent("₹100.00");
    await user.type(screen.getByRole("textbox", { name: "Change selected rates by percent" }), "1.25");
    await user.click(screen.getByRole("button", { name: "Apply %" })); expect(cell("Child", 1)).toHaveTextContent("₹101.25");
    await user.click(screen.getByRole("button", { name: "Undo" })); expect(cell("Child", 1)).toHaveTextContent("₹100.00");
    fireEvent.keyDown(screen.getByRole("grid"), { key: "z", ctrlKey: true });
    expect(cell("Deluxe", 1)).toHaveAttribute("data-rate-state", "na"); expect(cell("Child")).toHaveAttribute("data-rate-state", "free");
  });
  it("fills from top-left and copies states without silently converting free to zero", async () => {
    const user = userEvent.setup(); render(<Harness />);
    await user.click(cell("Child")); await user.keyboard("{Shift>}{ArrowRight}{/Shift}");
    await user.click(screen.getByRole("button", { name: "Fill selection" })); expect(cell("Child", 1)).toHaveAttribute("data-rate-state", "free");
    const setData = vi.fn(); fireEvent.copy(screen.getByRole("grid"), { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith("text/plain", "Free\tFree");
  });
  it("copies the first season to later seasons and undo restores all values", async () => {
    const user = userEvent.setup(); render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Actions for Deluxe" })); await user.click(await screen.findByRole("menuitem", { name: "Copy Peak rates to all seasons" }));
    expect(cell("Deluxe", 2)).toHaveTextContent("₹9,00,71,99,25,47,40,993.01");
    await user.click(screen.getByRole("button", { name: "Undo" })); expect(cell("Deluxe", 2)).toHaveAttribute("data-rate-state", "blank");
  });
  it("preserves undo when a consumer recreates equivalent row and group arrays", async () => {
    function InlineAxes() {
      const [values, setValues] = useState(initial);
      return <MinorRateMatrix aria-label="Rates" rows={rows.map((row) => ({ ...row }))} groups={groups.map((group) => ({ ...group, columns: [...group.columns] }))} currency="INR" mode="edit" values={values} onValuesChange={setValues} />;
    }
    const user = userEvent.setup(); render(<InlineAxes />);
    await user.click(cell("Deluxe")); await user.keyboard("{Delete}");
    expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: "Undo" }));
    expect(cell("Deluxe")).toHaveTextContent("₹9,00,71,99,25,47,40,993.01");
  });

  it("pastes a copied blank and preserves a final blank row", async () => {
    const user = userEvent.setup(); render(<Harness />);
    await user.click(cell("Deluxe")); paste("Blank"); expect(cell("Deluxe")).toHaveAttribute("data-rate-state", "blank");
    paste("12.00\nBlank");
    expect(cell("Deluxe")).toHaveTextContent("₹12.00"); expect(cell("Child")).toHaveAttribute("data-rate-state", "blank");
  });

  it("clears undo after an external replacement so old commands cannot overwrite it", async () => {
    const user = userEvent.setup(); const changed = vi.fn(); const { rerender } = render(<Harness onChange={changed} />);
    await user.click(cell("Deluxe")); await user.keyboard("{Delete}"); expect(screen.getByRole("button", { name: "Undo" })).toBeEnabled();
    rerender(<Harness onChange={changed} values={{ [key("room")]: { state: "price", amountMinor: 300n } }} />);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    fireEvent.keyDown(screen.getByRole("grid"), { key: "z", ctrlKey: true }); expect(changed).toHaveBeenCalledTimes(1);
  });
});
