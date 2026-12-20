import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { MiniCalendar } from "./MiniCalendar";

const TODAY = "2026-09-27";

describe("MiniCalendar", () => {
  it("renders a date grid named by the month with today, marks and weekday headers", () => {
    render(<MiniCalendar today={TODAY} marks={{ "2026-09-28": 3 }} />);
    const grid = screen.getByRole("grid", { name: "Sep 2026" });
    expect(within(grid).getAllByRole("columnheader")[0]).toHaveAccessibleName("Sunday");
    expect(within(grid).getByRole("gridcell", { name: "Sunday, 27 September 2026, today" })).toHaveAttribute("aria-current", "date");
    expect(within(grid).getByRole("gridcell", { name: "Monday, 28 September 2026, 3 events" })).toBeInTheDocument();
  });

  it("moves focus with arrows/PageDown and selects with Enter", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    const onMonthChange = vi.fn();
    render(<MiniCalendar today={TODAY} onValueChange={onValueChange} onMonthChange={onMonthChange} />);
    const start = screen.getByRole("gridcell", { name: /27 September/ });
    expect(start).toHaveAttribute("tabindex", "0");
    start.focus();
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("gridcell", { name: /28 September/ })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("gridcell", { name: /^Monday, 5 October/ })).toHaveFocus();
    expect(onMonthChange).toHaveBeenLastCalledWith("2026-10");
    await user.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith("2026-10-05");
    await user.keyboard("{PageDown}");
    expect(screen.getByRole("grid", { name: "Nov 2026" })).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: /^Thursday, 5 November/ })).toHaveFocus();
  });

  it("does not select disabled days and highlights the range", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<MiniCalendar today={TODAY} min={TODAY} max="2026-10-03" range={{ from: TODAY, to: "2026-10-03" }} onValueChange={onValueChange} />);
    const past = screen.getByRole("gridcell", { name: /26 September/ });
    expect(past).toHaveAttribute("aria-disabled", "true");
    await user.click(past);
    expect(onValueChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole("gridcell", { name: /29 September/ }));
    expect(onValueChange).toHaveBeenCalledWith("2026-09-29");
    expect(screen.getByRole("gridcell", { name: /29 September/ })).toHaveAttribute("aria-selected", "true");
  });

  it("collapses to one week and steps by week", async () => {
    const user = userEvent.setup();
    function Harness() {
      const [collapsed, setCollapsed] = useState(true);
      return <MiniCalendar today={TODAY} collapsible collapsed={collapsed} onCollapsedChange={setCollapsed} />;
    }
    render(<Harness />);
    expect(screen.getAllByRole("gridcell")).toHaveLength(7);
    await user.click(screen.getByRole("button", { name: "Next week" }));
    expect(screen.getByRole("grid", { name: "Oct 2026" })).toBeInTheDocument();
    expect(screen.getByRole("gridcell", { name: /^Sunday, 4 October/ })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Show whole month" }));
    expect(screen.getAllByRole("gridcell").length).toBeGreaterThan(27);
  });
  it("selects both named endpoints only in range-selection mode", () => {
    const { rerender } = render(<MiniCalendar value="2026-09-29" range={{ from: "2026-09-28", to: "2026-09-30" }} today={TODAY} selectionMode="range" />);
    expect(screen.getByRole("gridcell", { name: /28 September.*start date/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("gridcell", { name: /30 September.*end date/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("gridcell", { name: /29 September/ })).toHaveAttribute("aria-selected", "false");
    rerender(<MiniCalendar value="2026-09-29" range={{ from: "2026-09-28", to: "2026-09-30" }} today={TODAY} />);
    expect(screen.getByRole("gridcell", { name: /29 September/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("gridcell", { name: /28 September/ })).toHaveAttribute("aria-selected", "false");
  });

  it("autofocuses a valid selected day on mount and selects the next day by keyboard", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<MiniCalendar autoFocus today={TODAY} value="2026-09-28" onValueChange={change} />);
    expect(screen.getByRole("gridcell", { name: /28 September/ })).toHaveFocus();
    expect(screen.queryByRole("tooltip")).not.toBeInTheDocument();
    await user.keyboard("{ArrowRight}{Enter}");
    expect(change).toHaveBeenLastCalledWith("2026-09-29");
  });
  it("autofocuses the nearest valid bound when the selected date and today are unavailable", () => {
    render(<MiniCalendar autoFocus today={TODAY} value="2026-09-20" min="2026-11-02" max="2026-11-30" />);
    expect(screen.getByRole("gridcell", { name: /^Monday, 2 November/ })).toHaveFocus();
    expect(screen.getByRole("gridcell", { name: /^Monday, 2 November/ })).not.toHaveAttribute("aria-disabled");
  });

  it("retains the visible roving tab stop for a navigator whose enabled bounds are in another month", async () => {
    const user = userEvent.setup(); const change = vi.fn();
    render(<MiniCalendar today={TODAY} min="2026-11-02" max="2026-11-30" onValueChange={change} />);
    expect(screen.getByRole("grid", { name: "Sep 2026" })).toBeInTheDocument();
    const day = screen.getByRole("gridcell", { name: /^Sunday, 27 September/ });
    expect(day).toHaveAttribute("tabindex", "0");
    expect(day).toHaveAttribute("aria-disabled", "true");
    day.focus(); await user.keyboard("{ArrowRight}{Enter}");
    expect(screen.getByRole("gridcell", { name: /^Monday, 28 September/ })).toHaveFocus();
    expect(change).not.toHaveBeenCalled();
  });

});
