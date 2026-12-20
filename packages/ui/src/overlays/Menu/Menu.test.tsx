import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Menu, arrangeMenuItems } from "./Menu";
import type { MenuItem } from "./Menu";

const noop = () => {};

describe("arrangeMenuItems", () => {
  it("moves destructive items last behind one separator and drops stray separators", () => {
    const items: MenuItem[] = [
      { type: "separator", id: "lead" },
      { id: "delete", label: "Delete", destructive: true, onSelect: noop },
      { id: "edit", label: "Edit", onSelect: noop },
      { type: "separator", id: "mid" },
      { type: "separator", id: "double" },
      { id: "duplicate", label: "Duplicate", onSelect: noop },
      { type: "label", id: "dangling", label: "Nothing follows" },
    ];
    expect(arrangeMenuItems(items).map((item) => item.id)).toEqual([
      "edit",
      "mid",
      "duplicate",
      "pt-menu-destructive-separator",
      "delete",
    ]);
  });

  it("adds no separator when every item is destructive", () => {
    const items: MenuItem[] = [{ id: "delete", label: "Delete", destructive: true, onSelect: noop }];
    expect(arrangeMenuItems(items).map((item) => item.id)).toEqual(["delete"]);
  });
});

describe("Menu", () => {
  it("renders destructive items last after a separator and calls onSelect", async () => {
    const user = userEvent.setup();
    const onEdit = vi.fn();
    const onArchive = vi.fn();
    render(
      <Menu
        trigger={<button type="button">Actions</button>}
        items={[
          { id: "archive", label: "Archive vendor", icon: "archive", destructive: true, onSelect: onArchive },
          { id: "edit", label: "Edit vendor", icon: "pencil", onSelect: onEdit },
          { id: "copy", label: "Copy vendor ID", icon: "copy", shortcut: "Ctrl C", onSelect: noop },
        ]}
      />,
    );

    await user.click(screen.getByRole("button", { name: "Actions" }));
    const menu = screen.getByRole("menu");
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map((item) => item.textContent)).toEqual(["Edit vendor", "Copy vendor IDCtrl C", "Archive vendor"]);
    expect(within(menu).getByRole("separator")).toBeInTheDocument();
    expect(items[2]).toHaveAttribute("data-destructive", "true");

    await user.click(within(menu).getByRole("menuitem", { name: "Edit vendor" }));
    expect(onEdit).toHaveBeenCalledTimes(1);
    expect(onArchive).not.toHaveBeenCalled();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("supports keyboard selection and does not fire disabled items", async () => {
    const user = userEvent.setup();
    const onOpen = vi.fn();
    const onDisabled = vi.fn();
    render(
      <Menu
        trigger={<button type="button">More</button>}
        items={[
          { type: "label", id: "l", label: "Record" },
          { id: "open", label: "Open", onSelect: onOpen },
          { id: "locked", label: "Locked", disabled: true, onSelect: onDisabled },
        ]}
      />,
    );
    screen.getByRole("button", { name: "More" }).focus();
    await user.keyboard("{Enter}");
    expect(screen.getByText("Record")).toBeInTheDocument();
    await user.keyboard("{Enter}");
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onDisabled).not.toHaveBeenCalled();
  });

  it("renders a non-interactive header above the items", async () => {
    const user = userEvent.setup();
    render(
      <Menu
        trigger={<button type="button">Account</button>}
        header={<p>Vrushabh Jain · Personal account</p>}
        items={[
          { id: "profile", label: "Profile", description: "Name, photo and sign-in", navigates: true, onSelect: noop },
          { id: "out", label: "Sign out", destructive: true, onSelect: noop },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Account" }));
    const menu = screen.getByRole("menu");
    const header = within(menu).getByText("Vrushabh Jain · Personal account");
    expect(header.closest(".pt-menu__header")).not.toBeNull();
    expect(header.closest("[role=menuitem]")).toBeNull();
    // Arrow keys skip the header and land on the first item.
    await user.keyboard("{ArrowDown}");
    expect(within(menu).getByRole("menuitem", { name: /Profile/ })).toHaveFocus();
    expect(within(menu).getByRole("menuitem", { name: /Profile/ }).querySelector(".pt-menu__chevron")).not.toBeNull();
    expect(within(menu).getByRole("menuitem", { name: "Sign out" }).querySelector(".pt-menu__chevron")).toBeNull();
  });

  it("supports checkbox items and radio groups with checked state", async () => {
    const user = userEvent.setup();
    const onArchived = vi.fn();
    const onSort = vi.fn();
    render(
      <Menu
        trigger={<button type="button">View</button>}
        items={[
          { type: "checkbox", id: "archived", label: "Show archived", checked: false, onCheckedChange: onArchived, keepOpen: true },
          { type: "separator", id: "s" },
          {
            type: "radio-group",
            id: "sort",
            label: "Sort by",
            value: "name",
            onValueChange: onSort,
            items: [
              { value: "name", label: "Name" },
              { value: "updated", label: "Last updated" },
            ],
          },
        ]}
      />,
    );
    await user.click(screen.getByRole("button", { name: "View" }));
    const menu = screen.getByRole("menu");

    const archived = within(menu).getByRole("menuitemcheckbox", { name: "Show archived" });
    expect(archived).toHaveAttribute("aria-checked", "false");
    await user.click(archived);
    expect(onArchived).toHaveBeenCalledWith(true);
    // keepOpen: the menu stays open for another toggle.
    expect(screen.getByRole("menu")).toBeInTheDocument();

    expect(within(menu).getByRole("group", { name: "Sort by" })).toBeInTheDocument();
    expect(within(menu).getByRole("menuitemradio", { name: "Name" })).toHaveAttribute("aria-checked", "true");
    expect(within(menu).getByRole("menuitemradio", { name: "Last updated" })).toHaveAttribute("aria-checked", "false");
    await user.click(within(menu).getByRole("menuitemradio", { name: "Last updated" }));
    expect(onSort).toHaveBeenCalledWith("updated");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });
});
