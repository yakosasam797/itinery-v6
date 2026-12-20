import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Checkbox } from "./Checkbox";

describe("Checkbox", () => {
  it("indeterminate exposes aria-checked=mixed and resolves to true", async () => {
    const onCheckedChange = vi.fn();
    render(<Checkbox checked="indeterminate" onCheckedChange={onCheckedChange} aria-label="Select all" />);
    const box = screen.getByRole("checkbox", { name: "Select all" });
    expect(box).toHaveAttribute("aria-checked", "mixed");
    await userEvent.click(box);
    expect(onCheckedChange).toHaveBeenCalledWith(true);
  });

  it("toggles via its visible label", async () => {
    function Controlled() {
      const [checked, setChecked] = useState(false);
      return <Checkbox checked={checked} onCheckedChange={setChecked} label="Send confirmation" description="Emails the customer" />;
    }
    render(<Controlled />);
    const box = screen.getByRole("checkbox", { name: "Send confirmation" });
    expect(box).toHaveAttribute("aria-checked", "false");
    expect(box).toHaveAccessibleDescription("Emails the customer");
    await userEvent.click(screen.getByText("Send confirmation"));
    expect(box).toHaveAttribute("aria-checked", "true");
    await userEvent.click(box);
    expect(box).toHaveAttribute("aria-checked", "false");
  });
});
