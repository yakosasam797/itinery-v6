import { fireEvent, render, screen } from "@testing-library/react";
import type { ChartSeries } from "../shared/types";
import { BarChart } from "./BarChart";
import type { BarChartCategory } from "./BarChart";

const rowsOf = (container: HTMLElement) =>
  [...container.querySelectorAll("table tr")].map((tr) => [...tr.querySelectorAll("th,td")].map((c) => c.textContent));

const categories: BarChartCategory[] = [
  { id: "b2b", label: "B2B agent", icon: "handshake" },
  { id: "b2c", label: "B2C", icon: "user" },
];
const buckets: ChartSeries[] = [
  { id: "0-30", label: "0–30 days", points: [{ x: "b2b", y: 1_420_000 }, { x: "b2c", y: 680_000 }] },
  { id: "90+", label: "90+ days", points: [{ x: "b2b", y: 220_000 }, { x: "b2c", y: 40_000 }, { x: "unknown", y: 5 }] },
];

describe("BarChart", () => {
  it("renders a named chart with a highest-category summary", () => {
    render(<BarChart title="Collections ageing" categories={categories} data={buckets} valueFormat="money" />);
    const img = screen.getByRole("img", { name: "Collections ageing" });
    expect(img.querySelector("desc")?.textContent).toContain("Highest: B2B agent, ₹16,40,000");
  });

  it("adds a Total column to the data table when stacked, and ignores unknown categories", () => {
    const { container } = render(
      <BarChart title="Ageing" categories={categories} data={buckets} valueFormat="money" orientation="horizontal" layout="stacked" colorScheme="ordinal" />,
    );
    expect(rowsOf(container)).toEqual([
      ["Category", "0–30 days", "90+ days", "Total"],
      ["B2B agent", "₹14,20,000", "₹2,20,000", "₹16,40,000"],
      ["B2C", "₹6,80,000", "₹40,000", "₹7,20,000"],
    ]);
  });

  it("uses the ordinal ramp for ordered series", () => {
    const { container } = render(
      <BarChart title="Ageing" categories={categories} data={buckets} valueFormat="money" layout="stacked" colorScheme="ordinal" />,
    );
    const swatches = [...container.querySelectorAll(".pt-chart__legend .pt-chart__swatch")].map((s) => (s as HTMLElement).style.getPropertyValue("--pt-chart-swatch"));
    expect(swatches).toEqual(["var(--pt-color-chart-ordinal-1)", "var(--pt-color-chart-ordinal-5)"]);
  });

  it("paints bars with categorical tokens by default", () => {
    const { container } = render(<BarChart title="Services" categories={categories} data={[buckets[0]!]} valueFormat="number" />);
    const fills = [...container.querySelectorAll(".ts-chart__bar [fill]")].map((r) => r.getAttribute("fill"));
    expect(fills).toContain("var(--pt-color-chart-1)");
    expect(screen.queryByRole("list", { name: "Legend" })).not.toBeInTheDocument();
  });

  it("shows the empty state when no category has a value", () => {
    render(<BarChart title="Services" categories={categories} data={[]} valueFormat="number" emptyText="No bookings in this period" />);
    expect(screen.getByText("No bookings in this period")).toBeInTheDocument();
  });

  it("calls onSelect with category and series ids for the keyboard-focused bar", () => {
    const onSelect = vi.fn();
    const { container } = render(<BarChart title="Services" categories={categories} data={[buckets[0]!]} valueFormat="number" onSelect={onSelect} />);
    expect(container.querySelector(".pt-chart")).toHaveAttribute("data-selectable", "true");
    const img = screen.getByRole("img", { name: "Services" });
    expect(img.querySelector("desc")?.textContent).toContain("Press Enter to open the focused bar.");
    img.focus();
    fireEvent.keyDown(img, { key: "ArrowRight" });
    fireEvent.keyDown(img, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0]![0]).toEqual({ categoryId: expect.any(String), seriesId: "0-30" });
  });

  it("is not selectable without onSelect", () => {
    const { container } = render(<BarChart title="Services" categories={categories} data={[buckets[0]!]} valueFormat="number" />);
    expect(container.querySelector(".pt-chart")).not.toHaveAttribute("data-selectable");
    expect(screen.getByRole("img").querySelector("desc")?.textContent).not.toContain("Press Enter");
  });

  it("maskValues hides every amount: table cells, Total column, summary and value-axis labels", () => {
    const { container } = render(
      <BarChart title="Ageing" categories={categories} data={buckets} valueFormat="money" layout="stacked" maskValues />,
    );
    expect(rowsOf(container)).toEqual([
      ["Category", "0–30 days", "90+ days", "Total"],
      ["B2B agent", "Hidden", "Hidden", "Hidden"],
      ["B2C", "Hidden", "Hidden", "Hidden"],
    ]);
    const desc = screen.getByRole("img").querySelector("desc")?.textContent ?? "";
    expect(desc).toContain("Highest: B2B agent.");
    expect(desc).not.toContain("₹");
    expect(container.querySelector("svg")?.textContent ?? "").not.toContain("₹");
  });
});
