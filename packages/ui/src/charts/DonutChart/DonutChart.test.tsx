import { render, screen } from "@testing-library/react";
import { DonutChart, foldSlices } from "./DonutChart";
import type { DonutChartSlice } from "./DonutChart";

const rowsOf = (container: HTMLElement) =>
  [...container.querySelectorAll("table tr")].map((tr) => [...tr.querySelectorAll("th,td")].map((c) => c.textContent));

const nine: DonutChartSlice[] = ["Dubai", "Thailand", "Kerala", "Maldives", "Bali", "Goa", "Rajasthan", "Kashmir", "Sri Lanka"].map((label, i) => ({
  id: label.toLowerCase(),
  label,
  value: [124, 102, 96, 87, 74, 63, 34, 23, 21][i]! * 100_000,
}));

describe("DonutChart", () => {
  it("keeps the 6 largest in caller order and folds the rest into a neutral Other", () => {
    const shuffled = [nine[8]!, ...nine.slice(0, 8)];
    const slices = foldSlices(shuffled);
    expect(slices.map((s) => s.label)).toEqual(["Dubai", "Thailand", "Kerala", "Maldives", "Bali", "Goa", "Other"]);
    expect(slices[6]!.value).toBe((34 + 23 + 21) * 100_000);
    expect(slices[6]!.color).toBe("var(--pt-color-chart-other)");
    expect(slices[0]!.color).toBe("var(--pt-color-chart-1)");
  });

  it("shows the compact total in the centre and exact values + shares in the legend and table", () => {
    const { container } = render(<DonutChart title="Revenue by destination" data={nine.slice(0, 3)} valueFormat="money" centerLabel="Revenue" />);
    expect(screen.getByRole("img", { name: "Revenue by destination" })).toBeInTheDocument();
    expect(container.querySelector(".pt-donut-chart__value")).toHaveTextContent("₹3.2Cr");
    expect(screen.getByRole("list", { name: "Legend" })).toHaveTextContent("Dubai₹1,24,00,00039%");
    expect(rowsOf(container).at(-1)).toEqual(["Revenue", "₹3,22,00,000", "100%"]);
  });

  it("renders the empty state when every slice is zero", () => {
    render(<DonutChart title="Revenue" data={[{ id: "a", label: "A", value: 0 }]} valueFormat="money" />);
    expect(screen.getByText("No data for this period")).toBeInTheDocument();
  });
});
