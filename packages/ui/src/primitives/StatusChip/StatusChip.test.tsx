import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusChip } from "./StatusChip";

describe("StatusChip", () => {
  it("renders a tone class and a decorative dot by default", () => {
    render(<StatusChip tone="success">Active</StatusChip>);
    const chip = screen.getByText("Active").closest(".pt-status-chip")!;
    expect(chip).toHaveClass("pt-status-chip--success", "pt-status-chip--md");
    const dot = chip.querySelector(".pt-status-chip__dot");
    expect(dot).not.toBeNull();
    expect(dot).toHaveAttribute("aria-hidden", "true");
  });

  it("can hide the dot", () => {
    render(<StatusChip tone="warning" dot={false} size="sm">Pending</StatusChip>);
    const chip = screen.getByText("Pending").closest(".pt-status-chip")!;
    expect(chip.querySelector(".pt-status-chip__dot")).toBeNull();
    expect(chip).toHaveClass("pt-status-chip--sm");
  });
});
