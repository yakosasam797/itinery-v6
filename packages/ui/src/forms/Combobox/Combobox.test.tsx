import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Combobox } from "../Combobox/Combobox";

describe("Combobox", () => {
  const cities = [
    { value: "kochi", label: "Kochi" },
    { value: "goa", label: "Goa" },
    { value: "jaipur", label: "Jaipur" },
    { value: "munnar", label: "Munnar", disabled: true },
  ];

  it("filters and selects with the keyboard", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Combobox label="City" options={cities} onValueChange={onValueChange} placeholder="Search city…" />);
    const trigger = screen.getByRole("combobox", { name: "City" });
    await user.click(trigger);
    const filter = await screen.findByRole("combobox", { name: "Search…" });
    expect(filter).toHaveFocus();
    expect(screen.getAllByRole("option")).toHaveLength(4);

    await user.keyboard("{ArrowDown}{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith("goa");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();

    await user.click(trigger);
    await user.keyboard("jai");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(onValueChange).toHaveBeenLastCalledWith("jaipur");
  });

  it("closes on Escape without selecting", async () => {
    const user = userEvent.setup();
    const onValueChange = vi.fn();
    render(<Combobox label="City" options={cities} value="kochi" onValueChange={onValueChange} />);
    await user.click(screen.getByRole("combobox", { name: "City" }));
    expect(await screen.findByRole("option", { name: "Kochi" })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(onValueChange).not.toHaveBeenCalled();
  });

  it("exposes a select-only combobox named by its label", async () => {
    const user = userEvent.setup();
    render(<Combobox label="City" options={cities} value="goa" onValueChange={() => {}} />);
    const trigger = screen.getByRole("combobox", { name: "City" });
    expect(trigger).toHaveAttribute("aria-haspopup", "listbox");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    expect(trigger).not.toHaveAttribute("aria-controls");
    expect(trigger).toHaveTextContent("Goa");

    await user.click(trigger);
    const listbox = await screen.findByRole("listbox", { name: "City" });
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", listbox.id);
  });

  it("offers a create action with the typed text (onCreate)", async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn();
    render(<Combobox label="Customer" options={cities} onValueChange={() => {}} onCreate={onCreate} createLabel="New customer" />);
    await user.click(screen.getByRole("combobox", { name: "Customer" }));
    expect(await screen.findByRole("button", { name: "New customer" })).toBeInTheDocument();
    await user.keyboard("Ravi Menon");
    expect(screen.getByText("No matches")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "New customer “Ravi Menon”" }));
    expect(onCreate).toHaveBeenCalledWith("Ravi Menon");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("has no create action without onCreate", async () => {
    const user = userEvent.setup();
    render(<Combobox label="City" options={cities} onValueChange={() => {}} />);
    await user.click(screen.getByRole("combobox", { name: "City" }));
    await screen.findByRole("listbox");
    expect(screen.queryByRole("button", { name: /Create new/ })).not.toBeInTheDocument();
  });

  it("ranks label matches above description-only matches, keeping order within each rank", async () => {
    const user = userEvent.setup();
    const hotels = [
      { value: "backwater", label: "Backwater Retreat", description: "Houseboat stay near Kumarakom" },
      { value: "spice", label: "Spice Village", description: "Plantation resort, Thekkady" },
      { value: "boat-inn", label: "Old Boat Inn", description: "Fort Kochi" },
      { value: "lake", label: "Lake Palace", description: "Boat transfer from the jetty" },
      { value: "boathouse", label: "Boathouse Suites", description: "Alleppey" },
    ];
    render(<Combobox label="Hotel" options={hotels} onValueChange={() => {}} />);
    await user.click(screen.getByRole("combobox", { name: "Hotel" }));
    await screen.findByRole("listbox");
    await user.keyboard("boat");
    const names = screen.getAllByRole("option").map((option) => option.querySelector(".pt-option__label")?.textContent);
    // label starts with → label contains → description only (original order inside each group)
    expect(names).toEqual(["Boathouse Suites", "Old Boat Inn", "Backwater Retreat", "Lake Palace"]);
    const filter = screen.getByRole("combobox", { name: "Search…" });
    expect(filter.getAttribute("aria-activedescendant")).toBe(screen.getAllByRole("option")[0].id);
  });
});
