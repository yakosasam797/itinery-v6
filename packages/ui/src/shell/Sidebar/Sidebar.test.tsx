import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Sidebar } from "./Sidebar";
import type { NavGroup, NavItem } from "../shared/types";

const queries: NavItem = {
  id: "queries", label: "Queries", icon: "queries", href: "#queries", count: 19,
  children: [
    { id: "queries-trip", label: "Trip", icon: "luggage", href: "#queries/trip" },
    { id: "queries-flight", label: "Flight", icon: "plane", href: "#queries/flight" },
  ],
};
const nav = (item: NavItem = queries): NavGroup[] => [{ id: "sales", items: [item] }];

describe("Sidebar child navigation", () => {
  it("reveals the active child and marks its parent without marking two destinations current", () => {
    const { container } = render(<Sidebar navGroups={nav()} activeNavId="queries-flight" />);
    expect(screen.getByRole("button", { name: "Collapse Queries" })).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("link", { name: "Flight" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: /Queries/ })).not.toHaveAttribute("aria-current");
    expect(container.querySelector(".pt-sidebar__branch")).toHaveAttribute("data-active", "true");
    expect(screen.getByRole("group", { name: "Queries, contains current page" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Queries/ }).querySelector(".pt-count-badge")).toHaveClass("pt-count-badge--selected");
    expect(container.querySelectorAll('[aria-current="page"]')).toHaveLength(1);
  });

  it("keeps parent navigation independent from its disclosure and hides children from navigation", async () => {
    const onSelect = vi.fn();
    const onNavigate = vi.fn();
    render(<Sidebar navGroups={nav({ ...queries, onSelect })} activeNavId="home" onNavigate={onNavigate} />);
    await userEvent.click(screen.getByRole("button", { name: "Expand Queries" }));
    expect(onSelect).not.toHaveBeenCalled();
    expect(onNavigate).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Trip" })).toBeVisible();
    await userEvent.click(screen.getByRole("link", { name: /Queries/ }));
    expect(onSelect).toHaveBeenCalledOnce();
    expect(onNavigate).toHaveBeenCalledOnce();
    await userEvent.click(screen.getByRole("button", { name: "Collapse Queries" }));
    expect(screen.queryByRole("link", { name: "Trip" })).not.toBeInTheDocument();
  });

  it("honors deliberate collapse until a different route reveals the branch", async () => {
    const { rerender } = render(<Sidebar navGroups={nav()} activeNavId="queries-flight" />);
    await userEvent.click(screen.getByRole("button", { name: "Collapse Queries" }));
    rerender(<Sidebar navGroups={nav()} activeNavId="queries-flight" />);
    expect(screen.getByRole("button", { name: "Expand Queries" })).toHaveAttribute("aria-expanded", "false");
    rerender(<Sidebar navGroups={nav()} activeNavId="queries-trip" />);
    expect(screen.getByRole("link", { name: "Trip" })).toBeVisible();
  });

  it("reports controlled toggles and returns focus when external collapse hides the focused child", async () => {
    const onExpandedChange = vi.fn();
    const { rerender } = render(<Sidebar navGroups={nav({ ...queries, expanded: true, onExpandedChange })} activeNavId="queries-flight" />);
    await userEvent.click(screen.getByRole("button", { name: "Collapse Queries" }));
    expect(onExpandedChange).toHaveBeenCalledWith(false);
    expect(screen.getByRole("link", { name: "Flight" })).toBeVisible();
    screen.getByRole("link", { name: "Flight" }).focus();
    rerender(<Sidebar navGroups={nav({ ...queries, expanded: false, onExpandedChange })} activeNavId="queries-flight" />);
    expect(screen.getByRole("button", { name: "Expand Queries" })).toHaveFocus();
    expect(screen.queryByRole("link", { name: "Flight" })).not.toBeInTheDocument();
  });

  it("requests expansion for controlled ancestors on a new child route", () => {
    const onExpandedChange = vi.fn();
    const { rerender } = render(<Sidebar navGroups={nav({ ...queries, expanded: false, onExpandedChange })} activeNavId="home" />);
    rerender(<Sidebar navGroups={nav({ ...queries, expanded: false, onExpandedChange })} activeNavId="queries-trip" />);
    expect(onExpandedChange).toHaveBeenCalledWith(true);
    expect(screen.getByRole("button", { name: "Expand Queries" })).toHaveAttribute("aria-expanded", "false");
  });

  it("uses one keyboard disclosure for a parent without a destination", async () => {
    render(<Sidebar navGroups={nav({ ...queries, href: undefined })} activeNavId="home" />);
    const toggle = screen.getByRole("button", { name: "Expand Queries" });
    toggle.focus();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("link", { name: "Trip" })).toBeVisible();
    await userEvent.keyboard(" ");
    expect(screen.queryByRole("link", { name: "Trip" })).not.toBeInTheDocument();
  });

  it("keeps module and child destinations available in the icon rail and closes its popover after navigation", async () => {
    const onNavigate = vi.fn();
    render(<Sidebar navGroups={nav()} activeNavId="queries-flight" collapsed onNavigate={onNavigate} />);
    await userEvent.click(screen.getByRole("button", { name: "Queries navigation" }));
    const dialog = await screen.findByRole("dialog", { name: "Queries" });
    expect(within(dialog).getByRole("link", { name: /Queries/ })).toHaveAttribute("href", "#queries");
    await userEvent.click(within(dialog).getByRole("link", { name: "Flight" }));
    expect(onNavigate).toHaveBeenCalledOnce();
    expect(screen.queryByRole("dialog", { name: "Queries" })).not.toBeInTheDocument();
  });

  it("keeps drawer child navigation expanded even when the desktop rail is collapsed", () => {
    render(<Sidebar navGroups={nav()} activeNavId="queries-flight" collapsed variant="drawer" />);
    expect(screen.getByRole("link", { name: "Flight" })).toBeVisible();
    expect(screen.queryByRole("button", { name: "Queries navigation" })).not.toBeInTheDocument();
  });
});
