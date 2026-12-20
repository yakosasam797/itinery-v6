import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CountBadge } from "./CountBadge";

describe("CountBadge", () => {
  it("renders the count with en-IN grouping and caps at max", () => {
    const { rerender } = render(<CountBadge count={1234} max={9999} data-testid="badge" />);
    expect(screen.getByTestId("badge")).toHaveTextContent("1,234");
    rerender(<CountBadge count={120} data-testid="badge" />);
    expect(screen.getByTestId("badge")).toHaveTextContent("99+");
  });

  it("shows 0 by default", () => {
    render(<CountBadge count={0} data-testid="badge" />);
    expect(screen.getByTestId("badge")).toHaveTextContent("0");
  });

  it("renders nothing for 0 with hideZero, and the count otherwise", () => {
    const { container, rerender } = render(<CountBadge count={0} hideZero data-testid="badge" />);
    expect(container).toBeEmptyDOMElement();
    rerender(<CountBadge count={3} hideZero data-testid="badge" />);
    expect(screen.getByTestId("badge")).toHaveTextContent("3");
  });
});
