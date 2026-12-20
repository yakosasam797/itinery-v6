import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode, useState } from "react";
import { describe, expect, it } from "vitest";
import { Modal } from "../Modal/Modal";
import { Drawer } from "./Drawer";
import type { DrawerMode } from "./Drawer";

function Harness({ mode }: { mode?: DrawerMode }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const [confirm, setConfirm] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Bell</button>
      <button type="button" onClick={() => setCount(count + 1)}>Page action {count}</button>
      <Drawer open={open} onOpenChange={setOpen} label="Notifications" mode={mode}>
        <h2>Notifications</h2>
        <button type="button">First action</button>
        <input type="search" aria-label="Find notifications" defaultValue="query" />
        <button type="button" onClick={() => setConfirm(true)}>Confirm action</button>
        <button type="button" onClick={() => setOpen(false)}>Close notifications</button>
        <Modal open={confirm} onOpenChange={setConfirm} title="Confirm notification action">Confirm details</Modal>
      </Drawer>
    </>
  );
}

describe("Drawer", () => {
  it("defaults to a labelled modal dialog that takes focus and returns it on Escape", async () => {
    render(<Harness />);
    const bell = screen.getByRole("button", { name: "Bell" });
    await userEvent.click(bell);
    const dialog = screen.getByRole("dialog", { name: "Notifications" });
    expect(dialog).toHaveClass("pt-drawer", "pt-drawer--sm");
    expect(dialog).toHaveFocus();
    expect(screen.queryByRole("button", { name: "Page action 0" })).toBeNull();
    expect(document.body).toHaveStyle({ pointerEvents: "none" });
    expect(document.querySelector(".pt-sheet-overlay")).not.toBeNull();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bell).toHaveFocus();
  });

  it("traps Tab inside the default modal drawer", async () => {
    render(<Harness />);
    await userEvent.click(screen.getByRole("button", { name: "Bell" }));
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "First action" })).toHaveFocus();
    screen.getByRole("button", { name: "Close notifications" }).focus();
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "First action" })).toHaveFocus();
  });

  it("keeps scrim dismissal in the default modal mode", async () => {
    render(<Harness />);
    const bell = screen.getByRole("button", { name: "Bell" });
    await userEvent.click(bell);
    await userEvent.click(document.querySelector(".pt-sheet-overlay")!);
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(bell).toHaveFocus();
  });

  it("opens a labelled nonmodal region without hiding or blocking the page", async () => {
    render(<Harness mode="nonmodal" />);
    const bell = screen.getByRole("button", { name: "Bell" });
    await userEvent.click(bell);
    const region = screen.getByRole("region", { name: "Notifications" });
    expect(region).toHaveFocus();
    expect(region).not.toHaveAttribute("aria-modal");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.querySelector(".pt-sheet-overlay")).toBeNull();
    expect(document.body.style.pointerEvents).not.toBe("none");
    await userEvent.click(screen.getByRole("button", { name: "Page action 0" }));
    expect(screen.getByRole("button", { name: "Page action 1" })).toHaveFocus();
    expect(region).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region")).toBeNull();
    expect(bell).toHaveFocus();
  });

  it("lets Tab and Shift Tab leave the nonmodal region while it stays open", async () => {
    render(<Harness mode="nonmodal" />);
    await userEvent.click(screen.getByRole("button", { name: "Bell" }));
    const region = screen.getByRole("region");
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "First action" })).toHaveFocus();
    await userEvent.tab({ shift: true });
    expect(screen.getByRole("button", { name: "Page action 0" })).toHaveFocus();
    screen.getByRole("button", { name: "Close notifications" }).focus();
    await userEvent.tab();
    expect(region.contains(document.activeElement)).toBe(false);
    expect(region).toBeInTheDocument();
  });

  it("returns focus on explicit close, including StrictMode", async () => {
    render(<StrictMode><Harness mode="nonmodal" /></StrictMode>);
    const bell = screen.getByRole("button", { name: "Bell" });
    await userEvent.click(bell);
    expect(screen.getByRole("region")).toHaveFocus();
    await userEvent.click(screen.getByRole("button", { name: "Close notifications" }));
    expect(screen.queryByRole("region")).toBeNull();
    expect(bell).toHaveFocus();
  });

  it("gives editable fields and nested overlays first refusal on Escape", async () => {
    render(<Harness mode="nonmodal" />);
    await userEvent.click(screen.getByRole("button", { name: "Bell" }));
    const search = screen.getByRole("searchbox");
    search.focus();
    await userEvent.keyboard("{Escape}");
    expect(screen.getByRole("region")).toBeInTheDocument();
    fireEvent.keyDown(search, { key: "Escape", isComposing: true });
    expect(screen.getByRole("region")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Confirm action" }));
    expect(screen.getByRole("dialog", { name: "Confirm notification action" })).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.getByRole("region")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region")).toBeNull();
  });
});
