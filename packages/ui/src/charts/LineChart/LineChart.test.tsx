import { fireEvent, render, screen } from "@testing-library/react";
import { AreaChart } from "../AreaChart/AreaChart";
import { ChartCard } from "../ChartCard/ChartCard";
import type { ChartSeries } from "../shared/types";
import { LineChart } from "./LineChart";

const rowsOf = (container: HTMLElement) =>
  [...container.querySelectorAll("table tr")].map((tr) => [...tr.querySelectorAll("th,td")].map((c) => c.textContent));

const revenue: ChartSeries = { id: "revenue", label: "Revenue", points: [{ x: "2026-08", y: 4_176_000 }, { x: "2026-09", y: 5_493_000 }, { x: "2026-07", y: 3_364_000 }] };
const cost: ChartSeries = { id: "cost", label: "Cost", points: [{ x: "2026-07", y: 2_911_000 }, { x: "2026-08", y: null }, { x: "2026-09", y: 4_589_000 }] };

describe("LineChart", () => {
  it("renders a named SVG image with a generated value summary", () => {
    render(<LineChart title="Revenue by month" data={[revenue]} valueFormat="money" />);
    const img = screen.getByRole("img", { name: "Revenue by month" });
    expect(img.tagName.toLowerCase()).toBe("svg");
    expect(img.querySelector("desc")?.textContent).toContain("Jul 2026 – Sep 2026");
    expect(img.querySelector("desc")?.textContent).toContain("peak ₹54,93,000 in Sep 2026");
  });

  it("paints series with chart tokens, never raw colours", () => {
    const { container } = render(<LineChart title="Revenue" data={[revenue, cost]} valueFormat="money" />);
    const strokes = [...container.querySelectorAll("path[stroke]")].map((p) => p.getAttribute("stroke"));
    expect(strokes).toContain("var(--pt-color-chart-1)");
    expect(strokes).toContain("var(--pt-color-chart-2)");
  });

  it("gives screen readers a sorted data table with exact values and gaps as dashes", () => {
    const { container } = render(<LineChart title="Revenue and cost" data={[revenue, cost]} valueFormat="money" />);
    expect(container.querySelector("caption")).toHaveTextContent("Revenue and cost");
    expect(rowsOf(container)).toEqual([
      ["Month", "Revenue", "Cost"],
      ["Jul 2026", "₹33,64,000", "₹29,11,000"],
      ["Aug 2026", "₹41,76,000", "—"],
      ["Sep 2026", "₹54,93,000", "₹45,89,000"],
    ]);
  });

  it("shows a legend for two or more series only", () => {
    const { rerender } = render(<LineChart title="Revenue" data={[revenue]} valueFormat="money" />);
    expect(screen.queryByRole("list", { name: "Legend" })).not.toBeInTheDocument();
    rerender(<LineChart title="Revenue" data={[revenue, cost]} valueFormat="money" />);
    expect(screen.getByRole("list", { name: "Legend" })).toHaveTextContent("RevenueCost");
  });

  it("renders the empty and loading states instead of the plot", () => {
    const { rerender } = render(<LineChart title="Revenue" data={[]} valueFormat="money" emptyText="No revenue yet" />);
    expect(screen.getByText("No revenue yet")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    rerender(<LineChart title="Revenue" data={[revenue]} valueFormat="money" loading />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading Revenue");
  });

  it("takes its accessible name from an enclosing ChartCard", () => {
    render(
      <ChartCard title="Revenue vs cost">
        <LineChart data={[revenue]} valueFormat="money" />
      </ChartCard>,
    );
    expect(screen.getByRole("img", { name: "Revenue vs cost" })).toBeInTheDocument();
  });
});

describe("AreaChart", () => {
  it("stacks series: the table keeps each series' own values", () => {
    const a: ChartSeries = { id: "direct", label: "Direct", points: [{ x: "2026-09", y: 60 }] };
    const b: ChartSeries = { id: "web", label: "Website", points: [{ x: "2026-09", y: 40 }] };
    const { container } = render(<AreaChart title="Bookings" data={[a, b]} valueFormat="number" stacked />);
    expect(rowsOf(container)[1]).toEqual(["Sep 2026", "60", "40"]);
    expect(container.querySelector(".pt-chart--area")).toBeInTheDocument();
  });

  it("calls onSelect with the period and series id for the keyboard-focused point", () => {
    const onSelect = vi.fn();
    const { container } = render(<AreaChart title="Revenue" data={[revenue]} valueFormat="money" onSelect={onSelect} />);
    expect(container.querySelector(".pt-chart")).toHaveAttribute("data-selectable", "true");
    const img = screen.getByRole("img", { name: "Revenue" });
    expect(img.querySelector("desc")?.textContent).toContain("Press Enter to open the focused period.");
    img.focus();
    fireEvent.keyDown(img, { key: "ArrowRight" });
    fireEvent.keyDown(img, { key: "Enter" });
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect.mock.calls[0]![0]).toEqual({ x: expect.stringMatching(/^2026-0[789]$/), seriesId: "revenue" });
  });

  it("maskValues keeps the shape but hides values in the table, summary and axis", () => {
    const { container } = render(<LineChart title="Revenue and cost" data={[revenue, cost]} valueFormat="money" maskValues />);
    expect(rowsOf(container)).toEqual([
      ["Month", "Revenue", "Cost"],
      ["Jul 2026", "Hidden", "Hidden"],
      ["Aug 2026", "Hidden", "—"],
      ["Sep 2026", "Hidden", "Hidden"],
    ]);
    const desc = screen.getByRole("img").querySelector("desc")?.textContent ?? "";
    expect(desc).toBe("Jul 2026 – Sep 2026, values hidden. Series: Revenue, Cost.");
    expect(container.querySelector("svg")?.textContent ?? "").not.toContain("₹");
    expect(container.querySelectorAll("path[stroke]").length).toBeGreaterThan(0);
  });
});
