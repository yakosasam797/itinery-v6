import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./Modal";
import { Sheet } from "../Sheet/Sheet";

const surfaces = [
  ["Modal", Modal],
  ["Sheet", Sheet],
] as const;

describe.each(surfaces)("%s busy", (_name, Surface) => {
  it("blocks Escape, outside clicks and the close button while busy", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Surface open busy onOpenChange={onOpenChange} title="Edit vendor" footer={<button type="button">Save changes</button>}>
        <label>
          Vendor name <input defaultValue="Trailmakers" />
        </label>
      </Surface>,
    );
    const dialog = screen.getByRole("dialog", { name: "Edit vendor" });
    expect(dialog).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("button", { name: "Close" })).toBeDisabled();

    await user.keyboard("{Escape}");
    // Outside click = pointer down on the backdrop, outside the dialog content.
    await user.click(document.querySelector<HTMLElement>(".pt-modal-overlay, .pt-sheet-overlay")!);
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog", { name: "Edit vendor" })).toBeInTheDocument();
  });

  it("dismisses normally once busy is false", async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    const { rerender } = render(
      <Surface open busy onOpenChange={onOpenChange} title="Edit vendor">
        Body
      </Surface>,
    );
    rerender(
      <Surface open busy={false} onOpenChange={onOpenChange} title="Edit vendor">
        Body
      </Surface>,
    );
    expect(screen.getByRole("dialog", { name: "Edit vendor" })).not.toHaveAttribute("aria-busy");
    const close = screen.getByRole("button", { name: "Close" });
    expect(close).not.toBeDisabled();
    await user.click(close);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});
