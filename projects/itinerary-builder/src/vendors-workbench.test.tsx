import { afterEach, describe, expect, it, vi } from "vitest";
import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { getRateCard, resetSupply, saveRateCard, seedSupply } from "../site/src/supply";
import { PricingWorkbench } from "../site/src/pricing-workbench/PricingWorkbench";
import { makeStay, stayExample, stayPricing } from "../site/src/pricing-workbench/stays";

const cards = seedSupply().rateCards.filter((card) => card.kind === "stay");

describe("room plan pricing", () => {
  it("prices a three-night family stay with and without an extra bed", () => {
    const [line] = stayExample(cards, "family");
    const result = stayPricing([line], cards);
    expect(result.complete).toBe(true);
    expect(result.totals).toEqual([{ currency: "INR", supplier: 24300, gst: 0, cost: 24300, sell: 27945 }]);

    const withBed = stayPricing([{ ...line, guests: { ...line.guests, extraBeds: 1 } }], cards);
    expect(withBed.complete).toBe(true);
    expect(withBed.totals).toEqual([{ currency: "INR", supplier: 26400, gst: 0, cost: 26400, sell: 30360 }]);
  });

  it("combines different room types for matching bookings and tracks rooms separately by night", () => {
    const lines = stayExample(cards, "mixed");
    const result = stayPricing(lines, cards);
    expect(result.nights).toEqual([
      { date: "2026-10-12", rooms: 4, properties: 2 },
      { date: "2026-10-13", rooms: 1, properties: 1 },
      { date: "2026-10-14", rooms: 1, properties: 1 },
    ]);
    expect(result.quotes[0]?.request.roomAllocations?.map(({ roomTypeId }) => roomTypeId))
      .toEqual(["garden-view", "garden-view", "sea-view"]);
    expect(result.quotes[0]?.quote.subtotal).toBe(23400);
    expect(
      result.quotes.some(({ quote }) => quote.blockers.some((message) => message.includes("Heating charge"))),
    ).toBe(true);
    expect(result.complete).toBe(false);
    expect(result.totals[0]?.sell).toBeNull();
  });

  it("flags booking-wide minimum stays when adjacent blocks may be one booking", () => {
    const card = structuredClone(cards.find((item) => item.id === "rc-acc-2627")!);
    card.pricing.minimumNights = [{ from: "2026-10-12", to: "2026-10-14", nights: 2 }];
    const result = stayPricing(
      [makeStay(card, "2026-10-12", "2026-10-13"), makeStay(card, "2026-10-13", "2026-10-15")],
      [card],
    );
    expect(result.review).toEqual([card.id]);
    expect(result.complete).toBe(false);
  });
});

describe("workbench markup", () => {
  afterEach(() => {
    resetSupply();
    history.replaceState(null, "", "/");
    delete document.documentElement.dataset.theme;
    vi.unstubAllGlobals();
  });

  async function openFamilyStay() {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false })),
    );
    history.replaceState(null, "", "/pricing.html");
    resetSupply();
    const user = userEvent.setup();
    render(<PricingWorkbench />);
    await user.click(screen.getByRole("button", { name: "Examples" }));
    await user.click(screen.getByRole("menuitem", { name: "Three-night family stay" }));
    const receipt = within(screen.getByRole("region", { name: "Price breakdown" }));
    return { receipt };
  }

  it("shows the saved markup and selling price with a link to the card", async () => {
    const { receipt } = await openFamilyStay();
    expect(receipt.getByText("₹27,945")).toBeInTheDocument();
    expect(screen.getByText("Saved markup").closest("li")).toHaveTextContent("15%");
    expect(screen.getByRole("link", { name: "Open Taxes & markup" })).toHaveAttribute("href", expect.stringContaining("tab=taxes"));
    expect(screen.queryByRole("button", { name: "Save markup" })).not.toBeInTheDocument();
  });

  it("reflects changes saved from the vendor card", async () => {
    const { receipt } = await openFamilyStay();
    const card = getRateCard("rc-acc-2627")!;
    act(() => saveRateCard({ ...card, markupPercent: 0 }));
    expect(receipt.getByText("Selling price").closest("li")).toHaveTextContent("₹24,300");
  });
});
