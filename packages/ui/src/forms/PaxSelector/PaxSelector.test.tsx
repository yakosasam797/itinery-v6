import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { PaxSelector, paxSummary, paxTotal, syncChildAges } from "./PaxSelector";
import type { PaxField, PaxLabels, PaxValue } from "./PaxSelector";

function Controlled({ initial, fields, labels }: { initial: PaxValue; fields?: PaxField[]; labels?: PaxLabels }) {
  const [value, setValue] = useState(initial);
  return <PaxSelector label="Travellers" value={value} onValueChange={setValue} fields={fields} labels={labels} />;
}

const BASE: PaxValue = { adults: 2, children: 0, infants: 0, childAges: [] };

describe("paxSummary / paxTotal / syncChildAges", () => {
  it("summarises the party with ages, rooms and beds", () => {
    const value: PaxValue = { adults: 2, children: 2, infants: 1, childAges: [4, 9], rooms: 2, extraBeds: 1 };
    expect(paxSummary(value, ["children", "childAges", "infants", "rooms", "extraBeds"])).toBe("2 adults · 2 children (4, 9) · 1 infant · 2 rooms · 1 extra bed");
    expect(paxSummary({ ...BASE, adults: 1 })).toBe("1 adult");
    expect(paxTotal(value)).toBe(5);
  });

  it("keeps entered ages when the child count changes", () => {
    expect(syncChildAges([5, 8], 3)).toEqual([5, 8, null]);
    expect(syncChildAges([5, 8, 10], 1)).toEqual([5]);
  });
});

describe("PaxSelector", () => {
  it("shows the summary on a trigger named by its label", () => {
    render(<Controlled initial={BASE} />);
    expect(screen.getByRole("button", { name: "Travellers" })).toHaveTextContent("2 adults");
  });

  it("adds a child with an age select and never goes below one adult", async () => {
    const user = userEvent.setup();
    render(<Controlled initial={{ ...BASE, adults: 1 }} />);
    await user.click(screen.getByRole("button", { name: "Travellers" }));
    expect(await screen.findByRole("button", { name: "Fewer adults" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "More children" }));
    expect(screen.getByRole("combobox", { name: "Child 1 age" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Travellers" })).toHaveTextContent("1 adult · 1 child");
  });

  it("offers rooms only when asked", async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Controlled initial={BASE} />);
    await user.click(screen.getByRole("button", { name: "Travellers" }));
    expect(screen.queryByRole("spinbutton", { name: "Rooms" })).not.toBeInTheDocument();
    unmount();
    render(<Controlled initial={{ ...BASE, rooms: 1 }} fields={["children", "childAges", "infants", "rooms"]} />);
    await user.click(screen.getByRole("button", { name: "Travellers" }));
    expect(await screen.findByRole("spinbutton", { name: "Rooms" })).toHaveValue("1");
  });

  it("renames rows everywhere with labels (Rooms → Cabins)", async () => {
    const user = userEvent.setup();
    const labels: PaxLabels = {
      rooms: { label: "Cabins", one: "cabin", other: "cabins" },
      children: { label: "Kids", one: "kid", other: "kids", hint: "5 to 11 years" },
    };
    render(<Controlled initial={{ ...BASE, rooms: 1 }} fields={["children", "childAges", "infants", "rooms"]} labels={labels} />);
    const trigger = screen.getByRole("button", { name: "Travellers" });
    expect(trigger).toHaveTextContent("2 adults · 1 cabin");
    await user.click(trigger);

    const cabins = await screen.findByRole("spinbutton", { name: "Cabins" });
    expect(cabins).toHaveAttribute("aria-valuetext", "1 cabin");
    expect(screen.queryByRole("spinbutton", { name: "Rooms" })).not.toBeInTheDocument();
    // default hint kept for a rename without its own hint; custom hint replaces it
    expect(screen.getByText("Leave at 0 if not decided")).toBeInTheDocument();
    expect(screen.getByText("5 to 11 years")).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription("Adults 12+ · kids 2–11 · infants under 2");

    await user.click(screen.getByRole("button", { name: "More cabins" }));
    await user.click(screen.getByRole("button", { name: "More kids" }));
    expect(screen.getByRole("combobox", { name: "Kid 1 age" })).toBeInTheDocument();
    expect(trigger).toHaveTextContent("2 adults · 1 kid · 2 cabins");
  });

  it("paxSummary uses the same labels", () => {
    const value: PaxValue = { ...BASE, rooms: 2, extraBeds: 1 };
    expect(
      paxSummary(value, ["rooms", "extraBeds"], { rooms: { label: "Cabins", one: "cabin", other: "cabins" }, adults: { label: "Guests", one: "guest", other: "guests" } }),
    ).toBe("2 guests · 2 cabins · 1 extra bed");
  });
});
