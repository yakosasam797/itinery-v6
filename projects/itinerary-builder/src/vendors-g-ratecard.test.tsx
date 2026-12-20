import { describe, expect, it } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { gRateCards } from "../site/src/proposal/v4g";
import { RateCardGPage } from "../site/src/vendors/RateCardGPage";

const card = (slug: string) => gRateCards().find(({ id }) => id === `g-${slug}`)!;

describe("V4 · G rate card page", () => {
  it("prices the designer's example on the Wayanad card at ₹21,700 per night in the test panel", async () => {
    render(<RateCardGPage card={card("wayanad-village")} />);
    const panel = screen.getByRole("region", { name: "Test this rate card" });
    const result = within(panel).getByRole("article", { name: "Wayanad Village Resort" }).parentElement!;
    expect(await within(result).findByText("Potential match")).toBeTruthy();
    expect(result.textContent).toContain("₹43,400");
    expect(result.textContent).toMatch(/₹21,700\s*per night/);
    for (const amount of ["₹5,700", "₹5,000", "₹6,000"]) expect(result.textContent).toContain(amount);
  });

  it("shows supplement chips, folds the checks into one line and marks the flagged cells", () => {
    render(<RateCardGPage card={card("wayanad-village")} />);
    const palladium = screen.getByRole("region", { name: "Palladium Cottage" });
    for (const chip of ["Extra child 6–11", "Extra adult 12+", "1 child <6 free"])
      expect(within(palladium).getByRole("button", { name: chip })).toBeTruthy();
    expect(within(palladium).getByRole("button", { name: "3 values to check" }).getAttribute("aria-expanded")).toBe("false");
    expect(within(palladium).getAllByTestId("g-cell-flag")).toHaveLength(3);
    expect(palladium.textContent).not.toContain("Supplements per person per night, as printed");
  });

  it("keeps the source panel last and says what the sheet leaves out in one line", () => {
    render(<RateCardGPage card={card("woodberry-gangtok")} />);
    const regions = screen.getAllByRole("region").map((region) => region.getAttribute("aria-label") ?? region.querySelector("h2")?.textContent);
    expect(regions.at(-1)).toBe("Source and tax");
    expect(screen.getByRole("region", { name: "Terms" }).textContent).toContain("Not on the sheet: check-in and check-out times, payment terms, cancellation, inclusions, special supplements.");
  });
});
