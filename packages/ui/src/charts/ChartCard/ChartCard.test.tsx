import { render, screen } from "@testing-library/react";
import { Money } from "../../content";
import { BarChart } from "../BarChart/BarChart";
import { ChartCard } from "./ChartCard";

const bar = <BarChart categories={[{ id: "a", label: "Hotels" }]} data={[{ id: "s", label: "Services", points: [{ x: "a", y: 4 }] }]} valueFormat="number" />;

describe("ChartCard", () => {
  it("is a region named by its title with a headline value and period slot", () => {
    render(
      <ChartCard title="Revenue vs cost" description="Monthly, last 12 months" value={<Money value={62_495_000} />} valueLabel="Revenue" period={<button type="button">Year</button>}>
        {bar}
      </ChartCard>,
    );
    expect(screen.getByRole("region", { name: "Revenue vs cost" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "Revenue vs cost" })).toBeInTheDocument();
    expect(screen.getByText("₹6,24,95,000")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Year" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Revenue vs cost" })).toBeInTheDocument();
  });

  it("colours the trend by goodWhen and always states the direction in text", () => {
    const { container, rerender } = render(
      <ChartCard title="Collections due" value={1200} trend={{ value: 5.8, label: "vs Aug", goodWhen: "down" }}>
        {bar}
      </ChartCard>,
    );
    expect(container.querySelector(".pt-chart-card__trend")).toHaveAttribute("data-tone", "bad");
    expect(screen.getByText("Up 5.8%")).toBeInTheDocument();
    expect(screen.getByText("1,200")).toBeInTheDocument();
    rerender(
      <ChartCard title="Revenue" trend={{ value: 12.4 }}>
        {bar}
      </ChartCard>,
    );
    expect(container.querySelector(".pt-chart-card__trend")).toHaveAttribute("data-tone", "good");
  });

  it("passes loading to the chart inside", () => {
    render(
      <ChartCard title="Services" value={4} valueLabel="Services this month" loading headingLevel={3}>
        {bar}
      </ChartCard>,
    );
    expect(screen.getByText("Services this month")).toBeInTheDocument();
    expect(screen.queryByText("4")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Services" })).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Loading Services");
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 3 })).toBeInTheDocument();
  });
});
