import { describe, expect, it } from "vitest";
import { journeyAtlasExamples } from "../example-journey-atlas";
import { withExampleRoomsE } from "../customer/example-rooms-e";
import { customerTermsFor } from "../customer/customer-terms";
import { uniqueStayNights } from "../customer/stay-nights";

describe("customer option accuracy", () => {
  const rajasthan = withExampleRoomsE(journeyAtlasExamples.rajasthan);
  const comfort = rajasthan.tiers!.find(({ name }) => name === "Comfort")!;
  const premium = rajasthan.tiers!.find(({ name }) => name === "Premium")!;

  it("counts the shared Pushkar night once while keeping both hotels", () => {
    for (const option of [comfort, premium]) {
      expect(option.stays).toHaveLength(5);
      expect(option.stays.reduce((sum, { nights }) => sum + nights, 0)).toBe(9);
      expect(uniqueStayNights(option.stays)).toBe(8);
    }
  });

  it("shows the structured balance date without repeating the old payment terms", () => {
    expect(comfort.payments.payers[0].scheduledSteps?.at(-1)?.due).toEqual({ kind: "before-travel", days: 7 });
    expect(comfort.customerTerms?.followsPaymentSchedule).toBe(true);
    expect(comfort.customerTerms?.terms).not.toMatch(/21 days before arrival|once the rooms and arrangements are confirmed/);
    expect(comfort.customerTerms?.terms).toContain("The deposit is refundable for cancellations made at least 30 days before arrival.");
    expect(comfort.customerTerms?.terms).toContain("Within seven days of arrival, the full trip price applies.");
  });

  it("qualifies dinner for the option's stays and leaves other dinners separate", () => {
    expect(comfort.customerTerms?.inclusions).not.toContain("Dinner is included");
    expect(premium.customerTerms?.inclusions).toContain("Rambagh Palace and Taj Lake Palace");
    expect(premium.customerTerms?.exclusions).toContain("dinners outside the included hotel meal plans, and gratuities");
    const custom = customerTermsFor({ inclusions: "", exclusions: "Special dinners. Dinner cruises.", terms: "Your balance is due 21 days before arrival." },
      [{ title: "The Lake", mealPlan: "Half board" }]);
    expect(custom.inclusions).toContain("The Lake");
    expect(custom.exclusions).toBe("Special dinners. Dinner cruises.");
    expect(custom.terms).toBe("Your balance is due 21 days before arrival.");
    expect(custom.followsPaymentSchedule).toBe(false);
  });
});
