import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { IdChip } from "./IdChip";

describe("IdChip", () => {
  it("copies the value to the clipboard and announces it", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });

    render(<IdChip value="BK-240913-07" label="Booking reference" />);
    expect(screen.getByText("BK-240913-07")).toBeInTheDocument();
    await act(async () => {
      await user.click(screen.getByRole("button", { name: "Copy booking reference BK-240913-07" }));
    });
    expect(writeText).toHaveBeenCalledWith("BK-240913-07");
    expect(await screen.findByText("Copied", { selector: "[aria-live]" })).toBeInTheDocument();
  });

  it("omits the copy button when not copyable", () => {
    render(<IdChip value="V-TRAILMAKERS" copyable={false} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
