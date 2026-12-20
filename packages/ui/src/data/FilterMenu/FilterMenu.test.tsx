import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { FilterMenu } from "./FilterMenu";
import { FilterChips } from "./FilterChips";
import type { FilterGroup, FilterValue } from "../types";

const groups: FilterGroup[] = [
  {
    id: "service",
    label: "Service category",
    chipLabel: "Service",
    options: [
      { value: "accommodation", label: "Accommodation", icon: "bed" },
      { value: "transport", label: "Transport", icon: "car", count: 4 },
      { value: "flight", label: "Flights", icon: "plane" },
      { value: "visa", label: "Visa", icon: "passport" },
    ],
  },
  { id: "type", label: "Supplier type", selection: "single", options: [{ value: "dmc", label: "DMC" }, { value: "direct", label: "Direct supplier" }] },
  { id: "balance", label: "Balance", selection: "toggle", options: [{ value: "outstanding", label: "Outstanding balance" }] },
];

function Harness({ initial = {} }: { initial?: FilterValue }) {
  const [value, setValue] = useState<FilterValue>(initial);
  return (
    <>
      <FilterMenu groups={groups} value={value} onValueChange={setValue} />
      <FilterChips groups={groups} value={value} onValueChange={setValue} />
      <output data-testid="value">{JSON.stringify(value)}</output>
    </>
  );
}

const current = () => JSON.parse(screen.getByTestId("value").textContent ?? "{}");

describe("FilterMenu", () => {
  it("toggles options instantly and shows the active count", async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const trigger = screen.getByRole("button", { name: "Filters" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog", { name: "Filters" });

    await user.click(within(dialog).getByRole("checkbox", { name: "Transport" }));
    await user.click(within(dialog).getByText("Flights"));
    expect(current()).toEqual({ service: ["transport", "flight"] });
    expect(screen.getByRole("button", { name: "Filters, 2 active" })).toBeInTheDocument();

    await user.click(within(dialog).getByRole("radio", { name: "DMC" }));
    await user.click(within(dialog).getByRole("switch", { name: "Outstanding balance" }));
    expect(current()).toEqual({ service: ["transport", "flight"], type: ["dmc"], balance: ["outstanding"] });

    await user.click(within(dialog).getByRole("checkbox", { name: "Transport" }));
    expect(current()).toEqual({ service: ["flight"], type: ["dmc"], balance: ["outstanding"] });
  });

  it("clears everything with Clear all and closes on Escape", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ service: ["visa"] }} />);
    const trigger = screen.getByRole("button", { name: "Filters, 1 active" });
    await user.click(trigger);
    const dialog = await screen.findByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Clear all" }));
    expect(current()).toEqual({});
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Filters" })).toHaveFocus();
  });
});

describe("FilterChips", () => {
  it("renders one chip per active group and removes it", async () => {
    const user = userEvent.setup();
    render(<Harness initial={{ service: ["accommodation", "transport", "visa"], balance: ["outstanding"] }} />);
    const chips = screen.getByRole("group", { name: "Active filters" });
    const items = within(chips).getAllByRole("listitem");
    expect(items).toHaveLength(2);
    expect(items[0]).toHaveTextContent("Service:Accommodation, Transport +1");
    expect(items[1]).toHaveTextContent("Outstanding balance");

    await user.click(within(chips).getByRole("button", { name: "Remove filter Service: Accommodation, Transport, Visa" }));
    expect(current()).toEqual({ balance: ["outstanding"] });
  });

  it("Clear all calls onClearAll or resets, and renders nothing when empty", async () => {
    const user = userEvent.setup();
    const onClearAll = vi.fn();
    const { rerender, container } = render(
      <FilterChips groups={groups} value={{ type: ["dmc"] }} onValueChange={() => {}} onClearAll={onClearAll} />,
    );
    await user.click(screen.getByRole("button", { name: "Clear all" }));
    expect(onClearAll).toHaveBeenCalled();
    rerender(<FilterChips groups={groups} value={{}} onValueChange={() => {}} />);
    expect(container).toBeEmptyDOMElement();
  });
});
