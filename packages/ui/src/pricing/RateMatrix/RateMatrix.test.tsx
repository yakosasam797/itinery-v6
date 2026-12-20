import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { RateMatrix, type RateMatrixProps } from "./RateMatrix";
import { rateCellKey, type RateMatrixGroup, type RateMatrixRow, type RateMatrixValues } from "../model";

const rows: RateMatrixRow[] = [
  { id: "deluxe", label: "Deluxe Room", description: "Garden · 28 sqm", icon: "bed", group: "Rooms" },
  { id: "premium", label: "Premium Lake View", group: "Rooms" },
  { id: "extra-adult", label: "Extra adult", group: "Extra guests" },
];
const groups: RateMatrixGroup[] = [
  { id: "peak", name: "Peak", tone: "peak", ranges: [{ from: "2026-12-20", to: "2027-01-05" }], blackouts: [{ from: "2026-12-31", to: "2027-01-01", reason: "New Year" }], columns: [{ id: "cp", label: "CP", description: "Breakfast" }, { id: "map", label: "MAP" }] },
  { id: "high", name: "High", tone: "high", columns: [{ id: "cp", label: "CP" }, { id: "map", label: "MAP" }] },
];
const k = rateCellKey;
const initial: RateMatrixValues = {
  [k("deluxe", "peak", "cp")]: { cost: 9800 },
  [k("deluxe", "peak", "map")]: { cost: 11600 },
  [k("deluxe", "high", "cp")]: { cost: 7200 },
  [k("premium", "peak", "cp")]: { cost: 125000 },
};

function Harness(props: Partial<RateMatrixProps> & { onChange?: (next: RateMatrixValues, keys: string[]) => void }) {
  const { onChange, ...rest } = props;
  const [values, setValues] = useState<RateMatrixValues>(initial);
  return (
    <RateMatrix
      aria-label="Room rates"
      rows={rows}
      groups={groups}
      values={values}
      mode="edit"
      onValuesChange={(next, keys) => {
        setValues(next);
        onChange?.(next, keys);
      }}
      {...rest}
    />
  );
}

const cell = (row: string, col: number) => {
  const rowEl = screen.getByRole("rowheader", { name: new RegExp(row) }).closest('[role="row"]') as HTMLElement;
  return within(rowEl).getAllByRole("gridcell")[col];
};

describe("RateMatrix", () => {
  it("renders a labelled grid with season and sub-column headers and INR money", () => {
    render(<RateMatrix aria-label="Room rates" rows={rows} groups={groups} values={initial} />);
    const grid = screen.getByRole("grid", { name: "Room rates" });
    expect(grid).toHaveAttribute("aria-readonly", "true");
    expect(grid).toHaveAttribute("aria-colcount", "5");
    expect(screen.getByRole("columnheader", { name: /^Peak 20 Dec/ })).toHaveAttribute("aria-colspan", "2");
    expect(screen.getByRole("columnheader", { name: "Room type" })).toBeInTheDocument();
    expect(screen.getAllByRole("columnheader", { name: /Peak CP/ })).toHaveLength(1);
    expect(screen.getByText("New Year", { exact: false })).toBeInTheDocument();
    expect(cell("Deluxe", 0)).toHaveTextContent("₹9,800");
    expect(cell("Premium", 0)).toHaveTextContent("₹1,25,000");
    expect(cell("Premium", 1)).toHaveTextContent("—");
    expect(cell("Premium", 1)).toHaveTextContent("Not priced");
    expect(screen.getByRole("rowheader", { name: "Rooms" })).toHaveAttribute("aria-colspan", "5");
  });

  it("shows the pricing unit in the corner and uses it as the grid description", () => {
    render(<RateMatrix aria-label="Room rates" unit="Per room per night" rows={rows} groups={groups} values={initial} />);
    expect(screen.getByRole("grid")).toHaveAccessibleDescription("Per room per night");
  });

  it("moves the active cell with arrows, Home/End and keeps one tab stop", async () => {
    const user = userEvent.setup();
    render(<RateMatrix aria-label="Room rates" rows={rows} groups={groups} values={initial} />);
    const tabbable = screen.getAllByRole("gridcell").filter((el) => el.tabIndex === 0);
    expect(tabbable).toHaveLength(1);
    await user.click(cell("Deluxe", 0));
    expect(cell("Deluxe", 0)).toHaveFocus();
    await user.keyboard("{ArrowRight}");
    expect(cell("Deluxe", 1)).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(cell("Premium", 1)).toHaveFocus();
    await user.keyboard("{End}");
    expect(cell("Premium", 3)).toHaveFocus();
    await user.keyboard("{Home}");
    expect(screen.getByRole("rowheader", { name: /Premium Lake View/ })).toHaveFocus();
    await user.keyboard("{Control>}{End}{/Control}");
    expect(cell("Extra adult", 3)).toHaveFocus();
  });

  it("extends a selection with Shift+arrows", async () => {
    const user = userEvent.setup();
    render(<RateMatrix aria-label="Room rates" rows={rows} groups={groups} values={initial} />);
    await user.click(cell("Deluxe", 0));
    await user.keyboard("{Shift>}{ArrowRight}{ArrowDown}{/Shift}");
    expect(cell("Deluxe", 0)).toHaveAttribute("aria-selected", "true");
    expect(cell("Premium", 1)).toHaveAttribute("aria-selected", "true");
    expect(cell("Extra adult", 0)).toHaveAttribute("aria-selected", "false");
  });

  it("does not edit in view mode", async () => {
    const user = userEvent.setup();
    const onValuesChange = vi.fn();
    render(<RateMatrix aria-label="Room rates" rows={rows} groups={groups} values={initial} onValuesChange={onValuesChange} />);
    await user.click(cell("Deluxe", 0));
    await user.keyboard("{Enter}5{Delete}");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(onValuesChange).not.toHaveBeenCalled();
  });

  it("edits with Enter, commits on Enter and moves down", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(cell("Deluxe", 0));
    await user.keyboard("{Enter}");
    const input = screen.getByRole("textbox", { name: /Deluxe Room, Peak CP, cost/ });
    expect(input).toHaveValue("9800");
    await user.clear(input);
    await user.type(input, "10,400{Enter}");
    expect(onChange).toHaveBeenLastCalledWith(expect.objectContaining({ [k("deluxe", "peak", "cp")]: { cost: 10400 } }), [k("deluxe", "peak", "cp")]);
    expect(cell("Deluxe", 0)).toHaveTextContent("₹10,400");
    expect(cell("Premium", 0)).toHaveFocus();
  });

  it("starts editing by typing, Tab commits and moves right", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(cell("Premium", 1));
    await user.keyboard("8");
    const input = screen.getByRole("textbox");
    expect(input).toHaveValue("8");
    await user.keyboard("400{Tab}");
    expect(cell("Premium", 1)).toHaveTextContent("₹8,400");
    expect(cell("Premium", 2)).toHaveFocus();
  });

  it("F2 edits and Escape cancels without changing the value", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(cell("Deluxe", 1));
    await user.keyboard("{F2}");
    await user.keyboard("{Control>}a{/Control}99{Escape}");
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    expect(cell("Deluxe", 1)).toHaveTextContent("₹11,600");
    expect(cell("Deluxe", 1)).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("keeps the editor open with an error for text that is not an amount", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(cell("Deluxe", 0));
    await user.keyboard("{Enter}{Control>}a{/Control}abc{Enter}");
    const input = screen.getByRole("textbox");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("alert")).toHaveTextContent("Enter an amount");
  });

  it("flags negative values as errors and sell below cost as warnings", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<Harness />);
    await user.click(cell("Deluxe", 0));
    await user.keyboard("{Enter}{Control>}a{/Control}-500{Enter}");
    expect(cell("Deluxe", 0)).toHaveAttribute("aria-invalid", "true");
    expect(cell("Deluxe", 0)).toHaveAttribute("data-issue", "error");
    expect(cell("Deluxe", 0)).toHaveTextContent("Cost cannot be negative");

    rerender(<RateMatrix aria-label="Sell" rows={rows} groups={groups} display="sell" values={{ [k("deluxe", "peak", "cp")]: { cost: 9800, sell: 9000 } }} />);
    expect(cell("Deluxe", 0)).toHaveAttribute("data-issue", "warning");
    expect(cell("Deluxe", 0)).toHaveTextContent("Sell is below cost");
  });

  it("shows sell with a margin hint and cost with a change hint", () => {
    const { rerender } = render(<RateMatrix aria-label="Sell" rows={rows} groups={groups} values={initial} display="sell" markupPercent={18} />);
    expect(cell("Deluxe", 0)).toHaveTextContent("₹11,564");
    expect(cell("Deluxe", 0)).toHaveTextContent("15.3% margin");
    rerender(<RateMatrix aria-label="Cost" rows={rows} groups={groups} values={initial} previousValues={{ [k("deluxe", "peak", "cp")]: { cost: 9000 } }} previousLabel="v3" />);
    expect(cell("Deluxe", 0)).toHaveTextContent("up 8.9% from v3");
  });

  it("marks cells that differ from the baseline as changed", () => {
    render(<RateMatrix aria-label="Rates" rows={rows} groups={groups} values={{ ...initial, [k("deluxe", "high", "cp")]: { cost: 7500 } }} baseline={initial} />);
    expect(cell("Deluxe", 2)).toHaveAttribute("data-changed", "true");
    expect(cell("Deluxe", 0)).not.toHaveAttribute("data-changed");
  });

  it("clears the selection with Delete", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(cell("Deluxe", 0));
    await user.keyboard("{Shift>}{ArrowRight}{/Shift}{Delete}");
    expect(onChange).toHaveBeenCalledWith(expect.anything(), [k("deluxe", "peak", "cp"), k("deluxe", "peak", "map")]);
    expect(cell("Deluxe", 0)).toHaveTextContent("—");
  });

  it("pastes a tab-separated block from a spreadsheet at the active cell", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await user.click(cell("Premium", 0));
    const grid = screen.getByRole("grid");
    act(() => {
      fireEvent.paste(grid, { clipboardData: { getData: () => "12,500\t14300\t9400\n2800\tabc\t\n" } });
    });
    expect(cell("Premium", 0)).toHaveTextContent("₹12,500");
    expect(cell("Premium", 1)).toHaveTextContent("₹14,300");
    expect(cell("Premium", 2)).toHaveTextContent("₹9,400");
    expect(cell("Extra adult", 0)).toHaveTextContent("₹2,800");
    expect(cell("Extra adult", 1)).toHaveTextContent("—");
    expect(screen.getByText(/Pasted 4 prices, skipped 1 value/)).toBeInTheDocument();
  });

  it("fills a selected range when pasting a single value", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(cell("Premium", 2));
    await user.keyboard("{Shift>}{ArrowRight}{ArrowDown}{/Shift}");
    act(() => {
      fireEvent.paste(screen.getByRole("grid"), { clipboardData: { getData: () => "1500" } });
    });
    for (const [row, col] of [["Premium", 2], ["Premium", 3], ["Extra adult", 2], ["Extra adult", 3]] as const) {
      expect(cell(row, col)).toHaveTextContent("₹1,500");
    }
  });

  it("copies the selection as tab-separated text", async () => {
    const user = userEvent.setup();
    render(<RateMatrix aria-label="Room rates" rows={rows} groups={groups} values={initial} />);
    await user.click(cell("Deluxe", 0));
    await user.keyboard("{Shift>}{ArrowRight}{ArrowDown}{/Shift}");
    const setData = vi.fn();
    fireEvent.copy(screen.getByRole("grid"), { clipboardData: { setData } });
    expect(setData).toHaveBeenCalledWith("text/plain", "9800\t11600\n125000\t");
  });

  it("row menu copies the first season's rates to every season", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Actions for Deluxe Room" }));
    await user.click(await screen.findByRole("menuitem", { name: "Copy Peak rates to all seasons" }));
    expect(cell("Deluxe", 2)).toHaveTextContent("₹9,800");
    expect(cell("Deluxe", 3)).toHaveTextContent("₹11,600");
  });

  it("opens the row menu from the keyboard on the row header", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(cell("Deluxe", 0));
    await user.keyboard("{Home}{Enter}");
    expect(await screen.findByRole("menuitem", { name: "Clear row" })).toBeInTheDocument();
  });
});
