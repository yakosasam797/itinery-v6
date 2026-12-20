import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Spinner } from "./Spinner";

describe("Spinner", () => {
  it("announces a labelled refresh while preserving the refresh glyph", () => {
    render(<Spinner variant="refresh" label="Refreshing availability" />);
    const spinner = screen.getByRole("status", { name: "Refreshing availability" });
    expect(spinner).not.toHaveAttribute("aria-hidden");
    expect(spinner.querySelector('[data-icon="refresh"]')).not.toBeNull();
  });

  it("keeps an unlabelled loader decorative inside a busy control", () => {
    const { container } = render(<Spinner />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector('[data-icon="loader"]')).not.toBeNull();
  });
});
