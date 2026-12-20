import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VisuallyHidden } from "./VisuallyHidden";

describe("VisuallyHidden", () => {
  it("renders screen-reader text in a span that contributes to the accessible name", () => {
    render(
      <button type="button">
        Rate card
        <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
      </button>,
    );
    const button = screen.getByRole("button", { name: "Rate card (opens in a new tab)" });
    const hidden = button.querySelector(".pt-visually-hidden");
    expect(hidden?.tagName).toBe("SPAN");
  });

  it("renders a div with `as` and passes native props (live regions)", () => {
    render(
      <VisuallyHidden as="div" role="status" aria-live="polite" id="board-status" className="placement">
        Moved to Confirmed
      </VisuallyHidden>,
    );
    const status = screen.getByRole("status");
    expect(status.tagName).toBe("DIV");
    expect(status).toHaveAttribute("id", "board-status");
    expect(status).toHaveClass("pt-visually-hidden", "placement");
    expect(status).toHaveTextContent("Moved to Confirmed");
  });
});
