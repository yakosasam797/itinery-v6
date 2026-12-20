import { useState } from "react";
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { MultiSelect } from "../MultiSelect/MultiSelect";

describe("MultiSelect", () => {
  it("shows selected values as removable tags with +N overflow", async () => {
    const user = userEvent.setup();
    const options = ["Kerala", "Goa", "Rajasthan", "Sikkim", "Ladakh"].map((label) => ({ value: label.toLowerCase(), label }));
    function Harness() {
      const [value, setValue] = useState<string[]>(["kerala", "goa", "rajasthan", "sikkim"]);
      return <MultiSelect label="Regions" options={options} value={value} onValueChange={setValue} max={2} />;
    }
    render(<Harness />);
    expect(screen.getByText("+2")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Remove Kerala" }));
    expect(screen.getByText("+1")).toBeInTheDocument();
    const trigger = screen.getByRole("combobox", { name: "Regions" });
    expect(trigger).toHaveAttribute("aria-haspopup", "listbox");
    expect(trigger).toHaveAttribute("aria-expanded", "false");
    await user.click(trigger);
    const listbox = await screen.findByRole("listbox");
    expect(trigger).toHaveAttribute("aria-expanded", "true");
    expect(trigger).toHaveAttribute("aria-controls", listbox.id);
    expect(listbox).toHaveAttribute("aria-multiselectable", "true");
    await user.click(screen.getByRole("option", { name: "Ladakh" }));
    expect(screen.getByRole("option", { name: "Ladakh" })).toHaveAttribute("aria-selected", "true");
  });

  it("ranks label matches above description-only matches when filtering", async () => {
    const user = userEvent.setup();
    const options = [
      { value: "munnar", label: "Munnar", description: "Tea hills of Kerala" },
      { value: "kerala-backwaters", label: "Kerala backwaters" },
      { value: "kovalam", label: "Kovalam", description: "Beach town, Kerala" },
      { value: "south-kerala", label: "South Kerala coast" },
    ];
    render(<MultiSelect label="Destinations" options={options} value={[]} onValueChange={() => {}} />);
    await user.click(screen.getByRole("combobox", { name: "Destinations" }));
    await screen.findByRole("listbox");
    await user.keyboard("kerala");
    const names = screen.getAllByRole("option").map((option) => option.querySelector(".pt-option__label")?.textContent);
    expect(names).toEqual(["Kerala backwaters", "South Kerala coast", "Munnar", "Kovalam"]);
  });

  it("separates matching options by group and keeps keyboard selection in visual order", async () => {
    const user = userEvent.setup();
    const change = vi.fn();
    render(<MultiSelect label="Travellers" options={[
      { value: "maya-adult", label: "Adult 1", group: "Maya's family" },
      { value: "arjun-adult", label: "Adult 1", group: "Arjun's family" },
      { value: "maya-child", label: "Child · 4", group: "Maya's family" },
    ]} value={["arjun-adult"]} onValueChange={change} />);
    await user.click(screen.getByRole("combobox", { name: "Travellers" }));
    expect(screen.getByRole("group", { name: "Maya's family" })).toHaveTextContent("Child · 4");
    expect(screen.getByRole("group", { name: "Arjun's family" })).toHaveTextContent("Adult 1");
    await user.keyboard("arjun{Enter}");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(change).toHaveBeenCalledWith([]);
  });

  it("identifies same-name selections by group in tags, accessible labels, and overflow", async () => {
    const user = userEvent.setup();
    const options = [
      { value: "maya-adult", label: "Adult 2", group: "Maya's family" },
      { value: "arjun-adult", label: "Adult 2", group: "Arjun's family" },
      { value: "maya-child", label: "Child · 4", group: "Maya's family" },
    ];
    const change = vi.fn();
    function Harness({ max }: { max: number }) {
      const [value, setValue] = useState(["maya-adult", "arjun-adult", "maya-child"]);
      return <MultiSelect label="Travellers" options={options} value={value} max={max} onValueChange={(next) => {
        change(next);
        setValue(next);
      }} />;
    }

    const { rerender } = render(<Harness max={3} />);
    const trigger = screen.getByRole("combobox", { name: "Travellers" });
    expect(screen.getByText("Adult 2 · Maya's family")).toBeInTheDocument();
    expect(screen.getByText("Adult 2 · Arjun's family")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Remove Child · 4" })).toBeInTheDocument();
    expect(trigger).toHaveAccessibleDescription("3 selected: Adult 2 · Maya's family, Adult 2 · Arjun's family, Child · 4");

    rerender(<Harness max={1} />);
    expect(screen.getByText("+2")).toHaveAttribute("title", "Adult 2 · Arjun's family, Child · 4");
    await user.click(trigger);
    const maya = screen.getByRole("group", { name: "Maya's family" });
    const arjun = screen.getByRole("group", { name: "Arjun's family" });
    expect(within(maya).getByRole("option", { name: /^Adult 2$/ })).toHaveAttribute("aria-selected", "true");
    expect(within(arjun).getByRole("option", { name: /^Adult 2$/ })).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Escape}");
    screen.getByRole("button", { name: "Remove Adult 2 · Maya's family" }).focus();
    await user.keyboard("{Enter}");
    expect(trigger).toHaveFocus();
    expect(change).toHaveBeenCalledWith(["arjun-adult", "maya-child"]);
    expect(screen.getByRole("button", { name: "Remove Adult 2 · Arjun's family" })).toBeInTheDocument();
  });

  it("uses a selected label when the surrounding content identifies the group", async () => {
    const user = userEvent.setup();
    render(<MultiSelect label="Travellers" options={[
      { value: "maya-adult", label: "Adult 2", group: "Maya's family", selectedLabel: "Adult 2" },
      { value: "arjun-adult", label: "Adult 2", group: "Arjun's family" },
    ]} value={["maya-adult"]} onValueChange={() => {}} />);
    const trigger = screen.getByRole("combobox", { name: "Travellers" });
    expect(trigger).toHaveAccessibleDescription("1 selected: Adult 2");
    expect(screen.getByRole("button", { name: /^Remove Adult 2$/ })).toBeInTheDocument();
    await user.click(trigger);
    const maya = screen.getByRole("group", { name: "Maya's family" });
    const arjun = screen.getByRole("group", { name: "Arjun's family" });
    expect(within(maya).getByRole("option", { name: /^Adult 2$/ })).toHaveAttribute("aria-selected", "true");
    expect(within(arjun).getByRole("option", { name: /^Adult 2$/ })).toHaveAttribute("aria-selected", "false");
  });
});
