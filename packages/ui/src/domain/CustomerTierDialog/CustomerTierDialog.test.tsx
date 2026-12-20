import { render, screen, fireEvent } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { CustomerTierDialog } from "./CustomerTierDialog";
import { TierBadge } from "../TierBadge/TierBadge";

describe("CustomerTierDialog", () => {
  it("requires a name, focuses its error and does not close", async () => {
    const onAddTier = vi.fn(), onOpenChange = vi.fn(); const user = userEvent.setup();
    render(<CustomerTierDialog open onOpenChange={onOpenChange} onAddTier={onAddTier} />);
    await user.click(screen.getByRole("button", { name: "Add tier" }));
    expect(screen.getByRole("textbox", { name: /Tier name/ })).toHaveFocus();
    expect(screen.getByText("Enter a tier name.")).toBeInTheDocument(); expect(onAddTier).not.toHaveBeenCalled(); expect(onOpenChange).not.toHaveBeenCalled();
  });
  it("rejects malformed and short hex input, then commits exact custom colour on Enter", async () => {
    const onAddTier = vi.fn(), onOpenChange = vi.fn(); const user = userEvent.setup();
    render(<CustomerTierDialog open onOpenChange={onOpenChange} onAddTier={onAddTier} />);
    await user.type(screen.getByRole("textbox", { name: /Tier name/ }), "  Priority families  ");
    const hex = screen.getByRole("textbox", { name: /Hex color/ }); await user.clear(hex); await user.type(hex, "#abc");
    await user.click(screen.getByRole("button", { name: "Add tier" }));
    expect(hex).toHaveFocus(); expect(onAddTier).not.toHaveBeenCalled(); expect(screen.getByText(/Enter a full hex color/)).toBeInTheDocument();
    await user.clear(hex); await user.type(hex, "#A012EF{Enter}");
    expect(onAddTier).toHaveBeenCalledWith({ name: "Priority families", color: "#a012ef" }); expect(onOpenChange).toHaveBeenCalledWith(false);
  });
  it("rejects duplicate agency names case-insensitively", async () => {
    const onAddTier = vi.fn(); const user = userEvent.setup(); render(<CustomerTierDialog open onOpenChange={() => {}} onAddTier={onAddTier} existingNames={["Travel partners"]} />);
    await user.type(screen.getByRole("textbox", { name: /Tier name/ }), "travel PARTNERS"); await user.click(screen.getByRole("button", { name: "Add tier" }));
    expect(screen.getByText(/already exists/)).toBeInTheDocument(); expect(onAddTier).not.toHaveBeenCalled();
  });
  it("updates hex and preview through the native colour chooser", () => {
    render(<CustomerTierDialog open onOpenChange={() => {}} onAddTier={() => {}} />);
    fireEvent.change(screen.getByLabelText("Choose tier color"), { target: { value: "#004488" } });
    expect(screen.getByRole("textbox", { name: /Hex color/ })).toHaveValue("#004488");
    expect(document.querySelector(".pt-tier-badge__dot")).toHaveStyle({ "--pt-tier-dot": "#004488" });
  });
  it("Cancel/Escape discard draft and the next opening resets name and colour", async () => {
    const onAddTier = vi.fn(); const user = userEvent.setup();
    function Demo() { const [open, setOpen] = useState(true); return <><button onClick={() => setOpen(true)}>Reopen</button><CustomerTierDialog open={open} onOpenChange={setOpen} onAddTier={onAddTier} /></>; }
    render(<Demo />); await user.type(screen.getByRole("textbox", { name: /Tier name/ }), "Discard me"); await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onAddTier).not.toHaveBeenCalled(); await user.click(screen.getByRole("button", { name: "Reopen" })); expect(screen.getByRole("textbox", { name: /Tier name/ })).toHaveValue("");
    await user.keyboard("{Escape}"); expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
describe("custom TierBadge data colours", () => {
  it("accepts only full hex data, while keeping the label semantic", () => {
    const { container, rerender } = render(<TierBadge label="Travel partners" color="#FFFFFF" />);
    expect(container.firstChild).toHaveClass("pt-tier-badge--custom"); expect(container.querySelector(".pt-tier-badge__dot")).toHaveStyle({ "--pt-tier-dot": "#ffffff" });
    rerender(<TierBadge label="Travel partners" color={"url(javascript:x)" as never} />); expect(container.firstChild).toHaveClass("pt-tier-badge--neutral"); expect((container.querySelector(".pt-tier-badge__dot") as HTMLElement).style.getPropertyValue("--pt-tier-dot")).toBe("");
  });
});
