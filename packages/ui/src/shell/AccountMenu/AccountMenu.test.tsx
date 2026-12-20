import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AccountMenu } from "./AccountMenu";

describe("AccountMenu", () => {
  it("shows the identity (name, subtitle, meta), rich rows with chevrons and Sign out last", async () => {
    render(
      <AccountMenu
        name="Asha Sharma"
        subtitle="Owner · Sharma Travels"
        meta="asha@sharmatravels.in"
        items={[
          { id: "out", label: "Sign out", description: "End this session on this device.", icon: "logout", destructive: true, onSelect: vi.fn() },
          { id: "profile", label: "My profile", description: "Name, photo and contact details.", icon: "user", onSelect: vi.fn() },
        ]}
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Account, Asha Sharma" }));
    expect(await screen.findByText("Owner · Sharma Travels")).toBeInTheDocument();
    expect(screen.getByText("asha@sharmatravels.in")).toBeInTheDocument();
    const items = screen.getAllByRole("menuitem");
    expect(items[0]).toHaveTextContent("My profile");
    expect(items[0].querySelector(".pt-menu__chevron")).not.toBeNull();
    expect(items[items.length - 1]).toHaveTextContent("Sign out");
  });

  it("has a keyboard-reachable Theme switch and Shortcuts in the footer", async () => {
    const onTheme = vi.fn();
    const onShortcuts = vi.fn();
    render(<AccountMenu name="Asha Sharma" items={[{ id: "p", label: "My profile", onSelect: vi.fn() }]} theme={{ value: "light", onValueChange: onTheme }} onShortcuts={onShortcuts} />);
    await userEvent.click(screen.getByRole("button", { name: "Account, Asha Sharma" }));
    const group = await screen.findByRole("group", { name: "Theme" });
    expect(screen.getByRole("menuitemradio", { name: "Light" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Dark" }));
    expect(onTheme).toHaveBeenCalledWith("dark");
    expect(group).toBeInTheDocument();
    await userEvent.click(screen.getByRole("menuitem", { name: /Shortcuts/ }));
    expect(onShortcuts).toHaveBeenCalled();
  });
});
