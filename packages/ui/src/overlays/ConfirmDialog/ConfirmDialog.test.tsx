import { useRef, useState } from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ConfirmDialog } from "./ConfirmDialog";

describe("ConfirmDialog", () => {
  it.each([false, true])("restores the opener or an explicitly handled close-focus destination (override: %s)", async (override) => {
    function Harness() {
      const [open, setOpen] = useState(false);
      const destination = useRef<HTMLButtonElement>(null);
      return <>
        <button onClick={() => setOpen(true)}>Open confirmation</button>
        <button ref={destination}>Return to draft</button>
        <ConfirmDialog open={open} onOpenChange={setOpen} title="Replace draft?" confirmLabel="Replace"
          onConfirm={() => {}} onCloseAutoFocus={override ? (event) => {
            event.preventDefault(); destination.current?.focus();
          } : undefined} />
      </>;
    }
    const user = userEvent.setup();
    render(<Harness />);
    await user.click(screen.getByRole("button", { name: "Open confirmation" }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.getByRole("button", { name: override ? "Return to draft" : "Open confirmation" })).toHaveFocus());
  });
  it("renders an alertdialog with the message and awaits onConfirm before closing", async () => {
    const user = userEvent.setup();
    let resolve!: () => void;
    const onConfirm = vi.fn(() => new Promise<void>((r) => (resolve = r)));
    const onOpenChange = vi.fn();

    render(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Delete Trailmakers Experiences?"
        description="Its services and rate cards are removed. This cannot be undone."
        confirmLabel="Delete vendor"
        onConfirm={onConfirm}
      />,
    );

    const dialog = screen.getByRole("alertdialog", { name: "Delete Trailmakers Experiences?" });
    expect(dialog).toHaveAccessibleDescription("Its services and rate cards are removed. This cannot be undone.");

    const confirm = screen.getByRole("button", { name: "Delete vendor" });
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(confirm).toHaveAttribute("aria-busy", "true");
    expect(confirm).toBeDisabled();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeDisabled();
    expect(dialog).toHaveFocus();

    const backdrop = dialog.closest(".pt-modal-overlay")!;
    expect(fireEvent.pointerDown(backdrop, { pointerType: "mouse", button: 0, cancelable: true })).toBe(false);
    await user.pointer({ target: backdrop, keys: "[MouseLeft]" });
    expect(dialog).toHaveFocus();
    expect(onOpenChange).not.toHaveBeenCalled();

    await user.keyboard("{Tab}");
    expect(dialog).toHaveFocus();

    // Escape is ignored while pending
    await user.keyboard("{Escape}");
    expect(onOpenChange).not.toHaveBeenCalled();

    await act(async () => resolve());
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("preserves a deliberate focus destination chosen while confirmation starts", async () => {
    const user = userEvent.setup();
    let resolve!: () => void;
    render(
      <ConfirmDialog open onOpenChange={() => {}} title="Save vendor?" confirmLabel="Save"
        onConfirm={() => {
          screen.getByRole("textbox", { name: "Progress details" }).focus();
          return new Promise<void>((r) => { resolve = r; });
        }}>
        <input aria-label="Progress details" />
      </ConfirmDialog>,
    );
    await user.click(screen.getByRole("button", { name: "Save" }));
    expect(screen.getByRole("textbox", { name: "Progress details" })).toHaveFocus();
    const field = screen.getByRole("textbox", { name: "Progress details" });
    expect(fireEvent.pointerDown(field, { pointerType: "touch", button: 0, cancelable: true })).toBe(true);
    expect(field).toHaveFocus();
    await act(async () => resolve());
  });

  it("stays open when onConfirm rejects", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onConfirm = vi.fn(() => Promise.reject(new Error("network")));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    render(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Publish rate card?"
        confirmLabel="Publish"
        tone="primary"
        onConfirm={onConfirm}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Publish" }));
    await act(async () => {});
    expect(onOpenChange).not.toHaveBeenCalledWith(false);
    expect(screen.getByRole("button", { name: "Publish" })).not.toBeDisabled();
    expect(consoleError).toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("Cancel closes", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <ConfirmDialog open onOpenChange={onOpenChange} title="Discard changes?" confirmLabel="Discard" onConfirm={() => {}} />,
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("stays open without logging when onConfirm returns false", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const onConfirm = vi.fn(() => false);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ConfirmDialog open onOpenChange={onOpenChange} title="Cancel booking?" confirmLabel="Cancel booking" onConfirm={onConfirm} />,
    );
    const confirm = screen.getByRole("button", { name: "Cancel booking" });
    await user.click(confirm);
    await act(async () => {});
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(confirm).not.toBeDisabled();
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });

  it("stays open when onConfirm resolves false, and closes when it resolves true", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    let valid = false;
    const onConfirm = vi.fn(async () => valid);
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <ConfirmDialog open onOpenChange={onOpenChange} title="Publish rate card?" confirmLabel="Publish" tone="primary" onConfirm={onConfirm} />,
    );
    const confirm = screen.getByRole("button", { name: "Publish" });
    await user.click(confirm);
    await act(async () => {});
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(confirm).not.toBeDisabled();
    expect(consoleError).not.toHaveBeenCalled();

    valid = true;
    await user.click(confirm);
    await act(async () => {});
    expect(onOpenChange).toHaveBeenCalledWith(false);
    consoleError.mockRestore();
  });

  it("closes when onConfirm returns nothing synchronously", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(<ConfirmDialog open onOpenChange={onOpenChange} title="Archive vendor?" confirmLabel="Archive" onConfirm={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Archive" }));
    await act(async () => {});
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
