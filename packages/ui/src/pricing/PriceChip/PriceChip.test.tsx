import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { PriceChip, priceTrend } from "./PriceChip";

describe("PriceChip", () => {
  it("shows a cost increase as a warning with the percentage", () => {
    const { container } = render(<PriceChip value={7600} previous={7000} previousLabel="v3" />);
    const chip = container.firstElementChild!;
    expect(chip).toHaveAttribute("data-trend", "up");
    expect(chip).toHaveAttribute("data-tone", "warning");
    expect(chip).toHaveTextContent("₹7,600");
    expect(chip).toHaveTextContent("8.6%");
    expect(screen.getByText(/up 8.6% from v3 \(₹7,000\)/)).toBeInTheDocument();
  });

  it("treats a decrease as good news for costs and bad news when up is good", () => {
    const { container, rerender } = render(<PriceChip value={6500} previous={7000} />);
    expect(container.firstElementChild).toHaveAttribute("data-tone", "success");
    rerender(<PriceChip value={6500} previous={7000} goodDirection="up" />);
    expect(container.firstElementChild).toHaveAttribute("data-tone", "warning");
  });

  it("handles unchanged, new and uncompared prices", () => {
    expect(priceTrend(5, 5)).toBe("same");
    expect(priceTrend(5, null)).toBe("new");
    expect(priceTrend(5, undefined)).toBe("none");
    const { container, rerender } = render(<PriceChip value={5200} previous={null} />);
    expect(container).toHaveTextContent("New");
    rerender(<PriceChip value={5200} />);
    expect(container.querySelector(".pt-price-chip__delta")).toBeNull();
    expect(container).toHaveTextContent("₹5,200");
  });
});
