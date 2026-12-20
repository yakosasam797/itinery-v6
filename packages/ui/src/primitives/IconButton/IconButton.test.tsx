import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./IconButton";

describe("IconButton", () => {
  it("uses the required label as its accessible name", async () => {
    const onClick = vi.fn();
    render(<IconButton icon="bell" label="Notifications" onClick={onClick} />);
    const button = screen.getByRole("button", { name: "Notifications" });
    expect(button).toHaveAttribute("aria-label", "Notifications");
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("renders the alert dot when badge is set", () => {
    render(<IconButton icon="bell" label="Notifications" badge tooltip={false} />);
    expect(screen.getByRole("button").querySelector(".pt-icon-button__badge")).not.toBeNull();
  });

  it("renders a capped count chip for a numeric badge and nothing at 0", () => {
    const { rerender } = render(<IconButton icon="bell" label="Notifications, 128 unread" badge={128} tooltip={false} />);
    const chip = screen.getByRole("button").querySelector(".pt-icon-button__count");
    expect(chip).toHaveTextContent("99+");
    expect(chip).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByRole("button").querySelector(".pt-icon-button__badge")).toBeNull();
    rerender(<IconButton icon="bell" label="Notifications" badge={0} tooltip={false} />);
    expect(screen.getByRole("button").querySelector(".pt-icon-button__count")).toBeNull();
  });

  it("applies variant and size classes", () => {
    render(<IconButton icon="more-vertical" label="More actions" variant="ghost" size="xs" tooltip={false} />);
    expect(screen.getByRole("button", { name: "More actions" })).toHaveClass("pt-icon-button--ghost", "pt-icon-button--xs");
  });

  it("activates a named primary action with the keyboard and prevents it when disabled", async () => {
    const onClick = vi.fn();
    const { rerender } = render(<IconButton icon="plus" label="Upgrade credits" variant="primary" onClick={onClick} />);
    screen.getByRole("button", { name: "Upgrade credits" }).focus();
    await userEvent.keyboard("{Enter}");
    expect(onClick).toHaveBeenCalledOnce();
    rerender(<IconButton icon="plus" label="Upgrade credits" variant="primary" onClick={onClick} disabled />);
    await userEvent.click(screen.getByRole("button", { name: "Upgrade credits" }));
    expect(onClick).toHaveBeenCalledOnce();
  });
});
