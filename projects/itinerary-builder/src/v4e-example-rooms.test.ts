import { afterEach, describe, expect, it } from "vitest";
import { withExampleOptions } from "../site/src/proposal/customer/example-options";
import { customerTemplateExamples } from "../site/src/proposal/example-journey-atlas";
import type { CustomerTierView } from "../site/src/proposal/v4b/contracts";
import { roomGuests } from "../site/src/proposal/customer/stay-rooms-e";
import { travellerLabels } from "../site/src/proposal/v4e/traveller-labels";
import { twoFamilyTravellers } from "../site/src/proposal/v4e/example-party";

// V4 · E: the four template examples are the two-family scenario, priced room by room by the occupancy engine.
const layouts = Object.keys(customerTemplateExamples) as (keyof typeof customerTemplateExamples)[];
const at = (version: string) => window.history.replaceState(null, "", "?version=" + version);
afterEach(() => window.history.replaceState(null, "", "/"));

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
const stayLines = (tier: CustomerTierView) => tier.priceBreakdown.parts.find(({ part }) => part === "stays")?.items ?? [];

describe("V4 · E template examples", () => {
  for (const layout of layouts) it(`${layout}: ten travellers in two families, every amount reconciles`, () => {
    at("q");
    const doc = withExampleOptions(customerTemplateExamples[layout]);
    expect(doc.client).toBe("Maya's and Arjun's families");
    expect([doc.travelers, doc.children, doc.infants]).toEqual([10, 4, 1]);
    expect(doc.families?.map(({ name, people }) => `${name}: ${people}`)).toEqual([
      "Maya's family: 2 adults, 3 children (13, 9, 4)", "Arjun's family: 3 adults, 1 child (7), 1 infant"]);
    expect(doc.tiers?.map(({ name }) => name)).toEqual(["Comfort", "Premium"]);
    for (const tier of doc.tiers!) {
      const { priceBreakdown: breakdown, quote, payments } = tier;
      expect(breakdown.status).toBe("ready");
      expect(sum(breakdown.familyShares!.map(({ total }) => total))).toBe(quote.total);
      expect(sum(breakdown.shares.map(({ total }) => total))).toBe(quote.total);
      expect(breakdown.tripBeforeTax + breakdown.taxTotal).toBe(quote.total);
      // One whole-trip schedule: families are only a price breakdown, never separate payers.
      expect(payments.billing).toBe("lead");
      expect(payments.payers).toHaveLength(1);
      expect(payments.payers[0].total).toBe(quote.total);
      for (const payer of payments.payers) expect(sum(payer.steps.map(({ amount }) => amount))).toBe(payer.total);
      // The infant travels free; the 4-year-old's room charge is the without-bed rate.
      expect(breakdown.shares.find(({ travellerId }) => travellerId === "edge-ved")?.total).toBe(0);
      expect(stayLines(tier).flatMap(({ rows }) => rows).some(({ text }) => text === "Stay for a child, age 4, without bed")).toBe(true);
      // One night the families sleep at different hotels, and someone has a single room.
      const split = tier.stays.filter((stay) => tier.stays.some((other) => other !== stay && other.startDay <= stay.startDay
        && other.endDay > stay.startDay && (other.roomsByFamily ?? []).some(({ familyId }) =>
          !(stay.roomsByFamily ?? []).some((own) => own.familyId === familyId))));
      expect(split.length).toBeGreaterThan(0);
      expect(tier.stays.some((stay) => stay.roomsByFamily?.some(({ rooms }) => rooms.some(({ single }) => single)))).toBe(true);
      expect(tier.stays.flatMap((stay) => stay.roomsByFamily ?? []).flatMap(({ rooms }) => rooms)
        .some(({ infants }) => infants === 1)).toBe(true);
    }
    // Comfort and Premium book different hotels.
    const [comfort, premium] = doc.tiers!;
    expect(comfort.stays.map(({ title }) => title)).not.toEqual(premium.stays.map(({ title }) => title));
    expect(premium.quote.total).toBeGreaterThan(comfort.quote.total);
    // The agency records family names only: no traveller's name reaches the customer document.
    expect(JSON.stringify(doc)).not.toMatch(/(Rohan|Isha|Kabir|Tara|Neha|Vikram|Riya|Ved|Iyer|Rao)/);
    expect(doc.leadName).toBe("Maya's family");
    expect(doc.tiers![0].stays[0].roomsByFamily?.[0].rooms[0]).toMatchObject({ adults: 2, children: 0 });
    // Customer copy (stays, transfers, price lines) never carries cost words.
    expect(JSON.stringify(doc.tiers!.map(({ stays, transport, priceBreakdown, differsFrom }) =>
      ({ stays, transport, priceBreakdown, differsFrom })))).not.toMatch(/\b(cost|margin|supplier|markup)\b/i);
  });

  it("room prices come from the occupancy engine (Bali, Comfort, Seminyak)", () => {
    at("q");
    const tier = withExampleOptions(customerTemplateExamples["trip-guide"]).tiers![0];
    const seminyak = stayLines(tier).find(({ serviceId }) => serviceId === "coast-stay")!;
    // Two nights: parents Standard 7,200; kids Deluxe (Isha prices as the room's adult: single 7,600, Kabir with bed
    // 2,200, Tara without bed 1,000); Arjun, Neha, Riya, Ved Deluxe (8,800 + 2,200 + infant free); Vikram single 6,200.
    expect(seminyak.total).toBe(2 * (7200 + 7600 + 2200 + 1000 + 8800 + 2200 + 6200));
  });

  it("names rooms by who is in them, by count, and staff label travellers by family, category and age", () => {
    expect(roomGuests({ type: "Standard", adults: 2, children: 0 })).toBe("2 adults");
    expect(roomGuests({ type: "Deluxe", adults: 0, children: 3, withoutBed: 1 })).toBe("3 children, 1 without bed");
    expect(roomGuests({ type: "Deluxe", adults: 0, children: 1, withoutBed: 1 })).toBe("1 child without bed");
    expect(roomGuests({ type: "Deluxe", adults: 2, children: 1, infants: 1 })).toBe("2 adults, 1 child + infant");
    expect(roomGuests({ type: "Standard", adults: 1, children: 0, single: true })).toBe("1 adult");
    const labels = travellerLabels(twoFamilyTravellers());
    expect(twoFamilyTravellers().map(({ id }) => labels.get(id))).toEqual([
      "Adult 1", "Adult 2", "Child · 13", "Child · 9", "Child · 4", "Adult 1", "Adult 2", "Adult 3", "Child · 7", "Infant · 1"]);
  });

  it("D keeps the two-adult examples", () => {
    at("p");
    const doc = withExampleOptions(customerTemplateExamples["trip-guide"]);
    expect(doc.travelers).toBe(2);
    expect(doc.families?.map(({ people }) => people)).toEqual(["1 adult", "1 adult"]);
    expect(doc.tiers?.[0].stays.some(({ roomsByFamily }) => roomsByFamily)).toBe(false);
  });
});
