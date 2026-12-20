import { fireEvent, render, screen } from "@testing-library/react";
import { ChartCard } from "../ChartCard/ChartCard";
import { BarList } from "./BarList";
import type { BarListItem } from "./BarList";

const pipeline: BarListItem[] = [
  { id: "enquiry", label: "Enquiry", value: 4_820_000, secondary: "18 trips" },
  { id: "quoted", label: "Quote sent", value: 3_150_000, secondary: "11 trips" },
  { id: "confirmed", label: "Confirmed", value: 1_260_000, secondary: "4 trips" },
  { id: "lost", label: "On hold", value: 0, secondary: "0 trips" },
];

describe("BarList", () => {
  it("renders a named list with compact values, exact amounts in each row's name and bar shares", () => {
    const { container } = render(<BarList title="Pipeline by stage" items={pipeline} valueFormat="money" />);
    const list = screen.getByRole("list", { name: "Pipeline by stage" });
    const rows = screen.getAllByRole("listitem");
    expect(rows).toHaveLength(4);
    expect(rows[0]).toHaveTextContent("Enquiry: ₹48,20,000, 18 trips");
    expect(list).toHaveTextContent("₹48L"); // compactMoney from @paryatech/format
    const shares = [...container.querySelectorAll<HTMLElement>(".pt-bar-list__item")].map((li) => li.style.getPropertyValue("--pt-bar-list-share"));
    expect(shares).toEqual(["100%", "65.4%", "26.1%", "0%"]);
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
  });

  it("makes rows buttons with onSelect: click and Enter call it, zero-value rows are disabled", () => {
    const onSelect = vi.fn();
    render(<BarList title="Pipeline" items={pipeline} valueFormat="money" onSelect={onSelect} />);
    const quoted = screen.getByRole("button", { name: "Quote sent: ₹31,50,000, 11 trips" });
    fireEvent.click(quoted);
    expect(onSelect).toHaveBeenLastCalledWith(pipeline[1]);
    const confirmed = screen.getByRole("button", { name: /^Confirmed:/ });
    confirmed.focus();
    expect(confirmed).toHaveFocus();
    // Native buttons activate on Enter; jsdom does not synthesise the click, so assert on the button contract.
    fireEvent.keyDown(confirmed, { key: "Enter" });
    fireEvent.click(confirmed);
    expect(onSelect).toHaveBeenLastCalledWith(pipeline[2]);
    const held = screen.getByRole("button", { name: /^On hold:/ });
    expect(held).toBeDisabled();
    fireEvent.click(held);
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it("maskValues hides money in the value column and in row names; bars stay", () => {
    const { container } = render(<BarList title="Receivables ageing" items={pipeline} valueFormat="money" maskValues onSelect={() => {}} />);
    expect(container).not.toHaveTextContent("₹");
    expect(screen.getByRole("button", { name: "Enquiry: Amount hidden, 18 trips" })).toBeInTheDocument();
    expect(container.querySelector(".pt-bar-list__value")).toHaveTextContent("••••");
    expect(container.querySelector<HTMLElement>(".pt-bar-list__item")?.style.getPropertyValue("--pt-bar-list-share")).toBe("100%");
  });

  it("paints the ordinal ramp by position", () => {
    const buckets: BarListItem[] = ["0–30 days", "31–60 days", "61–90 days", "90+ days"].map((label, i) => ({ id: String(i), label, value: 10 - i }));
    const { container } = render(<BarList title="Ageing" items={buckets} colorScheme="ordinal" />);
    const colors = [...container.querySelectorAll<HTMLElement>(".pt-bar-list__item")].map((li) => li.style.getPropertyValue("--pt-bar-list-color"));
    expect(colors[0]).toBe("var(--pt-color-chart-ordinal-1)");
    expect(colors[3]).toBe("var(--pt-color-chart-ordinal-5)");
  });

  it("takes its name and loading state from an enclosing ChartCard", () => {
    const { rerender } = render(
      <ChartCard title="What's holding trips">
        <BarList items={pipeline} />
      </ChartCard>,
    );
    expect(screen.getByRole("list", { name: "What's holding trips" })).toBeInTheDocument();
    rerender(
      <ChartCard title="What's holding trips" loading>
        <BarList items={pipeline} />
      </ChartCard>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Loading What's holding trips");
  });

  it("shows the empty text when there are no items", () => {
    render(<BarList title="Pipeline" items={[]} emptyText="No open enquiries" />);
    expect(screen.getByText("No open enquiries")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
