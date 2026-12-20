import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AppShell } from "./AppShell";
import type { AppShellProps, NavGroup } from "../index";

const NAV: NavGroup[] = [
  {
    id: "workspace",
    label: "Workspace",
    items: [
      { id: "home", label: "Home", icon: "home", href: "/home" },
      { id: "tasks", label: "All tasks", icon: "tasks", href: "/tasks", count: 4 },
    ],
  },
  {
    id: "crm",
    label: "CRM",
    items: [
      { id: "customers", label: "Customers", icon: "customers", href: "/customers" },
      { id: "vendors", label: "Vendors", icon: "vendors", href: "/vendors" },
    ],
  },
];

function renderShell(props: Partial<AppShellProps> = {}) {
  return render(
    <AppShell
      navGroups={NAV}
      activeNavId="vendors"
      breadcrumbs={[{ label: "CRM", href: "/crm" }, { label: "Vendors" }]}
      account={{ name: "Vrushabh Jain", subtitle: "Personal account" }}
      {...props}
    >
      <p>Page content</p>
    </AppShell>,
  );
}

describe("AppShell", () => {
  it("renders breadcrumbs with aria-current on the last item only", () => {
    renderShell({ breadcrumbs: [{ label: "CRM", href: "/crm" }, { label: "Vendors", href: "/vendors" }, { label: "Trailmakers" }] });
    const crumbs = screen.getByRole("navigation", { name: "Breadcrumb" });
    expect(within(crumbs).getByRole("link", { name: "CRM" })).toHaveAttribute("href", "/crm");
    expect(within(crumbs).getByRole("link", { name: "Vendors" })).not.toHaveAttribute("aria-current");
    const current = within(crumbs).getByText("Trailmakers");
    expect(current).toHaveAttribute("aria-current", "page");
    expect(current.tagName).toBe("SPAN");
  });

  it("shows the back button only when onBack is given", async () => {
    const { unmount } = renderShell();
    expect(screen.queryByRole("button", { name: "Back" })).not.toBeInTheDocument();
    unmount();

    const onBack = vi.fn();
    renderShell({ onBack, backLabel: "Back to vendors" });
    await userEvent.click(screen.getByRole("button", { name: "Back to vendors" }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("opens search from the trigger and from Ctrl+K / ⌘+K", async () => {
    const onOpen = vi.fn();
    renderShell({ search: { onOpen } });
    await userEvent.click(screen.getByRole("button", { name: "Search anything" }));
    expect(onOpen).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    fireEvent.keyDown(window, { key: "K", metaKey: true });
    expect(onOpen).toHaveBeenCalledTimes(3);

    fireEvent.keyDown(window, { key: "k" });
    expect(onOpen).toHaveBeenCalledTimes(3);
  });

  it("marks the active nav item with aria-current and shows counts", () => {
    renderShell();
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Vendors" })).toHaveAttribute("aria-current", "page");
    expect(within(nav).getByRole("link", { name: "Home" })).not.toHaveAttribute("aria-current");
    expect(within(nav).getByRole("link", { name: /All tasks/ })).toHaveTextContent("4");
    expect(within(nav).getByRole("group", { name: "CRM" })).toBeInTheDocument();
  });

  it("renders nav items without href as buttons and uses renderLink for links", async () => {
    const onSelect = vi.fn();
    const renderLink = vi.fn(({ href, children, ...rest }) => (
      <a data-router="" href={`#${href}`} {...rest}>
        {children}
      </a>
    ));
    renderShell({
      renderLink,
      navGroups: [{ id: "g", items: [{ id: "home", label: "Home", icon: "home", href: "/home" }, { id: "news", label: "News", icon: "news", onSelect }] }],
    });
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Home" })).toHaveAttribute("href", "#/home");
    await userEvent.click(within(nav).getByRole("button", { name: "News" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
  });

  it("collapses the sidebar (uncontrolled) and reports the change", async () => {
    const onChange = vi.fn();
    const { container } = renderShell({ onSidebarCollapsedChange: onChange });
    await userEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(onChange).toHaveBeenCalledWith(true);
    expect(container.querySelector(".pt-shell")).toHaveClass("pt-shell--collapsed");
    // Labels stay in the accessible name when collapsed.
    expect(within(screen.getByRole("navigation", { name: "Main" })).getByRole("link", { name: "Vendors" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Expand sidebar" })).toBeInTheDocument();
  });

  it("returns keyboard focus to the mobile navigation opener after Escape", async () => {
    renderShell();
    const opener = screen.getByRole("button", { name: "Open navigation" });
    opener.focus();
    await userEvent.keyboard("{Enter}");
    expect(await screen.findByRole("dialog", { name: "Navigation" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Navigation" })).not.toBeInTheDocument());
    await waitFor(() => expect(opener).toHaveFocus());
  });

  it("renders notes, credits and a notifications badge", async () => {
    const onNotesOpen = vi.fn();
    const onAdd = vi.fn();
    const onUpgrade = vi.fn();
    renderShell({
      notes: { label: "Module notes", onOpen: onNotesOpen, onAdd },
      credits: { used: 720, total: 1000, onUpgrade },
      notifications: { unread: 3, onOpen: vi.fn() },
    });
    await userEvent.click(screen.getByRole("button", { name: "Module notes" }));
    expect(onNotesOpen).toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Add to module notes" }));
    expect(onAdd).toHaveBeenCalled();
    expect(screen.getByText("Credits 72%")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Upgrade credits" }));
    expect(onUpgrade).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Notifications, 3 unread" })).toBeInTheDocument();
  });

  it("opens the account menu with identity and destructive sign out last", async () => {
    const signOut = vi.fn();
    renderShell({
      account: {
        name: "Vrushabh Jain",
        subtitle: "Personal account",
        menu: [
          { id: "out", label: "Sign out", icon: "logout", destructive: true, onSelect: signOut },
          { id: "profile", label: "My profile", icon: "user", description: "Name, photo and contact details.", onSelect: vi.fn() },
        ],
      },
    });
    await userEvent.click(screen.getByRole("button", { name: "Account, Vrushabh Jain" }));
    const menu = await screen.findByRole("menu");
    expect(within(menu).getByText("Personal account")).toBeInTheDocument();
    const items = within(menu).getAllByRole("menuitem");
    expect(items.map((i) => i.textContent)).toEqual([expect.stringContaining("My profile"), "Sign out"]);
    await userEvent.click(items[1]);
    expect(signOut).toHaveBeenCalled();
  });

  it("has a skip link and a focusable main region", async () => {
    renderShell();
    const skip = screen.getByRole("link", { name: "Skip to content" });
    const main = screen.getByRole("main");
    expect(skip.getAttribute("href")).toBe(`#${main.id}`);
    await userEvent.click(skip);
    expect(main).toHaveFocus();
  });
});
