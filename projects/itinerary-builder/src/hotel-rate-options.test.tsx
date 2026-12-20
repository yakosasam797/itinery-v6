import { describe, expect, it } from "vitest";
import {
  hotelCardFor,
  hotelRateOfferings,
  initialHotelRate,
  changeHotelOptions,
  hotelRatePatch,
} from "../site/src/proposal/hotel-rate-model";
import {
  calculateVendorCost,
  costingContext,
  vendorCards,
} from "../site/src/proposal/vendor-rates";
import {
  initialOperationalProposal,
  isOperationalProposal,
} from "../site/src/proposal/operations-model";

describe("Hotel rate selection", () => {
  it("matches a saved vendor's card without substituting another hotel's rates", () => {
    const offer = hotelRateOfferings.find(
      (s) => s.vendorName === "Example Hospitality",
    )!;
    expect(hotelCardFor(offer)?.id).toBe("rc-acc-2627");
    expect(
      hotelCardFor({
        ...offer,
        vendorId: "unknown",
        vendorName: "Unlinked hotel",
      }),
    ).toBeUndefined();
  });
  it("uses consecutive stop nights and the chosen category and meal plan for the nightly tariff", () => {
    const p = initialOperationalProposal();
    p.start = "2026-10-12";
    const s = p.days[0].services.find((s) => s.type === "Stay")!;
    const card = vendorCards.find((c) => c.id === "rc-acc-2627")!;
    const base = initialHotelRate(p, s, 1, card);
    expect(base.endDay).toBe(3);
    const result = calculateVendorCost(p, s, base);
    const changed = changeHotelOptions(base, {
      roomType: "Lake View Suite",
      mealPlan: "AP",
    });
    const expensive = calculateVendorCost(p, s, changed);
    expect(expensive.subtotal).toBeGreaterThan(result.subtotal);
    expect(
      expensive.rows.some(
        (row) =>
          row.label.includes("Lake View Suite") && row.label.includes("AP"),
      ),
    ).toBe(true);
    const next = { ...p, ...hotelRatePatch(p, s, changed) };
    expect(next.operations!.facts[s.id].basis).toBe("Total");
    expect(next.operations!.facts[s.id].roomType).toBe("Lake View Suite");
    expect(next.operations!.facts[s.id].mealPlan).toBe("AP");
    expect(next.operations!.rates[s.id]).toBe("Unpriced");
    expect(isOperationalProposal(next)).toBe(true);
  });
  it("clears old variant overrides and confirmations and invalidates location-specific pricing after a city change", () => {
    const p = initialOperationalProposal();
    p.start = "2026-10-12";
    const s = p.days[0].services.find((s) => s.type === "Stay")!;
    const base = initialHotelRate(
      p,
      s,
      1,
      vendorCards.find((c) => c.id === "rc-acc-2627")!,
    );
    base.overrides["old-night"] = {
      amount: 500,
      reason: "Previous room quote",
    };
    base.detail!.rateConfirmed = true;
    base.detail!.availabilityConfirmed = true;
    base.detail!.sellingOverride = {
      amount: 9000,
      reason: "Old selling quote",
    };
    base.noCharge = true;
    const next = changeHotelOptions(base, { mealPlan: "MAP" });
    expect(next.overrides).toEqual({});
    expect(next.noCharge).toBe(false);
    expect(next.detail!.rateConfirmed).toBe(false);
    expect(next.detail!.availabilityConfirmed).toBe(false);
    expect(next.detail!.sellingOverride).toBeUndefined();
    const previous = costingContext(p, s);
    p.days[0] = { ...p.days[0], location: "Another city" };
    expect(costingContext(p, s)).not.toBe(previous);
  });
});
