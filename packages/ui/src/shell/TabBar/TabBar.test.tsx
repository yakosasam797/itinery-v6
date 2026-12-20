import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { TabBar } from "./TabBar";
import type { TabBarItem } from "./TabBar";

const ITEMS: TabBarItem[] = [
  { value: "vendors", label: "Vendors", count: 12 },
  { value: "services", label: "Services", count: 11 },
  { value: "archived", label: "Archived", count: 0, disabled: true },
  { value: "drafts", label: "Drafts" },
];

function Harness({ onChange }: { onChange?: (v: string) => void }) {
  const [value, setValue] = useState("vendors");
  return (
    <TabBar
      aria-label="Vendor views"
      items={ITEMS}
      value={value}
      onValueChange={(v) => {
        setValue(v);
        onChange?.(v);
      }}
    />
  );
}

describe("TabBar", () => {
  it("exposes tablist semantics with counts, hiding zero counts", () => {
    render(<Harness />);
    expect(screen.getByRole("tablist", { name: "Vendor views" })).toBeInTheDocument();
    const selected = screen.getByRole("tab", { selected: true });
    expect(selected).toHaveTextContent("Vendors12");
    expect(selected).toHaveAttribute("tabindex", "0");
    expect(screen.getByRole("tab", { name: "Services 11" })).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("tab", { name: "Archived" })).toHaveTextContent(/^Archived$/);
  });

  it("moves with arrow keys, skips disabled tabs, wraps, and calls onValueChange", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await userEvent.click(screen.getByRole("tab", { name: /Vendors/ }));
    expect(onChange).not.toHaveBeenCalled();

    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("services");
    expect(screen.getByRole("tab", { name: /Services/ })).toHaveFocus();

    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("drafts");

    await userEvent.keyboard("{ArrowRight}");
    expect(onChange).toHaveBeenLastCalledWith("vendors");

    await userEvent.keyboard("{ArrowLeft}");
    expect(onChange).toHaveBeenLastCalledWith("drafts");

    await userEvent.keyboard("{Home}");
    expect(onChange).toHaveBeenLastCalledWith("vendors");
    await userEvent.keyboard("{End}");
    expect(onChange).toHaveBeenLastCalledWith("drafts");
  });

  it("selects on click", async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await userEvent.click(screen.getByRole("tab", { name: /Services/ }));
    expect(onChange).toHaveBeenCalledWith("services");
    expect(screen.getByRole("tab", { name: /Services/ })).toHaveAttribute("aria-selected", "true");
  });

  it("keeps explicit zero counts when requested while omitting unknown counts", () => {
    render(<TabBar items={ITEMS} value="vendors" onValueChange={() => undefined} showZeroCounts />);
    expect(screen.getByRole("tab", { name: "Archived 0" })).toHaveTextContent("Archived0");
    expect(screen.getByRole("tab", { name: "Drafts" })).toHaveTextContent(/^Drafts$/);
  });
});
