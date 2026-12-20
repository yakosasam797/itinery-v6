import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CommandPalette } from "./CommandPalette";
import type { CommandGroup } from "./CommandPalette";

function setup() {
  const onHome = vi.fn();
  const onVendors = vi.fn();
  const onTrailmakers = vi.fn();
  const onOpenChange = vi.fn();
  const groups: CommandGroup[] = [
    {
      id: "pages",
      label: "Pages",
      items: [
        { id: "home", label: "Home", description: "Workspace overview", icon: "home", onSelect: onHome },
        { id: "vendors", label: "Vendors", description: "Browse and manage vendor records", icon: "vendors", onSelect: onVendors },
      ],
    },
    {
      id: "vendor-records",
      label: "Vendors",
      items: [
        {
          id: "v-trailmakers",
          label: "Trailmakers Experiences",
          description: "Kochi, India",
          keywords: ["V-TRAILMAKERS", "kerala"],
          onSelect: onTrailmakers,
        },
      ],
    },
  ];
  render(<CommandPalette open onOpenChange={onOpenChange} groups={groups} />);
  return { onHome, onVendors, onTrailmakers, onOpenChange };
}

describe("CommandPalette", () => {
  it("lists grouped results with the first one active", () => {
    setup();
    const input = screen.getByRole("combobox");
    expect(input).toHaveFocus();
    const listbox = screen.getByRole("listbox");
    expect(within(listbox).getByRole("group", { name: "Pages" })).toBeInTheDocument();
    const options = within(listbox).getAllByRole("option");
    expect(options).toHaveLength(3);
    expect(options[0]).toHaveAttribute("aria-selected", "true");
    expect(input).toHaveAttribute("aria-activedescendant", options[0].id);
  });

  it("filters by label, description and keywords case-insensitively", async () => {
    const user = userEvent.setup();
    setup();
    const input = screen.getByRole("combobox");

    await user.type(input, "KERALA");
    expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual([
      expect.stringContaining("Trailmakers Experiences"),
    ]);

    await user.clear(input);
    await user.type(input, "workspace overview");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option")).toHaveTextContent("Home");

    await user.clear(input);
    await user.type(input, "zzz");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    expect(screen.getByText("No results for “zzz”")).toBeInTheDocument();
  });

  it("moves with arrow keys and Enter selects and closes", async () => {
    const user = userEvent.setup();
    const { onVendors, onHome, onOpenChange } = setup();
    await user.keyboard("{ArrowDown}");
    expect(screen.getAllByRole("option")[1]).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(onVendors).toHaveBeenCalledTimes(1);
    expect(onHome).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("wraps from the first item to the last with ArrowUp and selects on click", async () => {
    const user = userEvent.setup();
    const { onTrailmakers } = setup();
    await user.keyboard("{ArrowUp}");
    expect(screen.getAllByRole("option")[2]).toHaveAttribute("aria-selected", "true");
    await user.click(screen.getByRole("option", { name: /Trailmakers/ }));
    expect(onTrailmakers).toHaveBeenCalledTimes(1);
  });

  it("v2: codes and key hints, Ctrl+Enter alternative, Tab cycles scopes, preview of the active row", async () => {
    const user = userEvent.setup();
    const open = vi.fn();
    const background = vi.fn();
    const onScopeChange = vi.fn();
    render(
      <CommandPalette
        open
        onOpenChange={vi.fn()}
        filter={false}
        scopes={[{ value: "all", label: "All" }, { value: "queries", label: "Queries", count: 12 }]}
        scope="all"
        onScopeChange={onScopeChange}
        renderPreview={(item) => <p>Preview of {item.label}</p>}
        groups={[{ id: "records", label: "Queries", items: [{ id: "q", label: "Goa honeymoon", code: "Q-1078", shortcut: "Ctrl 2", hint: "Switch to", icon: "queries", onSelect: open, onSelectAlt: background }] }]}
      />,
    );
    const option = screen.getByRole("option", { name: /Goa honeymoon/ });
    expect(option).toHaveTextContent("Q-1078");
    expect(option).toHaveTextContent("Switch to");
    expect(within(option).getByText("Ctrl")).toBeInTheDocument();
    expect(screen.getByRole("complementary", { name: "Preview" })).toHaveTextContent("Preview of Goa honeymoon");
    await user.keyboard("{Tab}");
    expect(onScopeChange).toHaveBeenCalledWith("queries");
    expect(screen.getByRole("radio", { name: /Queries/ })).toBeInTheDocument();
    await user.keyboard("{Control>}{Enter}{/Control}");
    expect(background).toHaveBeenCalledTimes(1);
    expect(open).not.toHaveBeenCalled();
  });
});
