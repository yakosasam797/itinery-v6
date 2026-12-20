import { describe, expect, it, vi } from "vitest";
import { seedSupply, type SupplyData } from "../../supply";
import { customerDocument } from "../l-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { activityParty, activityPricing, activityPricingDraft } from "../route-first/activity-pricing";
import { directRoomRatesVersion, unifiedRouteFirstVersion } from "../route-first/handoff";
import { withAcrossRajasthanFamilyTrip } from "../route-first/across-rajasthan-example";
import { stayQuoteDrafts } from "../v4q/stay-quote-fields";
import { addOption, makeDifferentIn, removeOptionService } from "../v4j/options";
import { setBooking } from "../v4l/l-day-model";
import { calculateTransportCost, transportCapacityWarnings, transportDescription, transportQuoteDraft } from "../v4s/transport-cost";
import {
  commercialRateCandidate, commercialSummary, reconcileCommercialOptions,
  selectCommercialSource, setCommercialManual, setCommercialPrice, setCommercialRate,
} from "./commercial";
import { oRajasthanProposal, withRajasthanRateCard } from "./demo";
import { roomRateContexts } from "./room-rates-worksheet";
import { makeWorksheetQuote, worksheetRow } from "./worksheet-rates";

const hotelName = "Pink Courtyard Haveli";
const base = "base";

function withoutItems() {
  return { vendors: [], suppliers: [], rateCards: [], links: [] } satisfies SupplyData;
}

function fixture() {
  const proposal = oRajasthanProposal();
  const services = proposal.days.flatMap((day) => day.services);
  const hotel = services.find(({ title }) => title === hotelName)!;
  const transfer = services.find(({ type }) => type === "Transfer")!;
  return { proposal, hotel, transfer, supply: withRajasthanRateCard(withoutItems()) };
}

function manual(p: OperationalProposal, option: string, id: string, amount: number, supplier = "Example supplier") {
  return { ...p, ...setCommercialManual(p, option, id, { amount, supplier, currency: "INR" }) };
}

function editService(p: OperationalProposal, id: string, change: Partial<Service>): OperationalProposal {
  return { ...p, days: p.days.map((day) => ({ ...day, services: day.services.map((service) => service.id === id ? { ...service, ...change } : service) })) };
}

function row(p: OperationalProposal, serviceId: string, option = base) {
  return commercialSummary(p, option).services.find(({ service }) => service.id === serviceId);
}

function addPremium(p: OperationalProposal) {
  const proposal = addOption(p, { name: "Premium", from: base });
  return { proposal, premium: proposal.tiers!.at(-1)!.id };
}

describe("proposal option costing", () => {
  it("blocks incomplete itemized room quotes from saving and pricing an existing V5 K proposal", () => {
    vi.stubGlobal("location", { search: `?version=${directRoomRatesVersion}` });
    vi.stubGlobal("localStorage", { getItem: () => null });
    try {
      const [proposal] = withAcrossRajasthanFamilyTrip([]);
      const optionId = proposal.tiers![0].id;
      const booked = commercialSummary(proposal, optionId).services.find(({ service }) => service.title === "Clarks Safari Pushkar")!;
      const id = booked.service.id;
      const option = proposal.commercialOptions![optionId];
      const line = option.lines[id];
      const quote = { ...line.manual!, amount: 7_850,
        stayCharges: line.manual!.stayCharges!.filter(({ label }) => label !== "Room 01 · Standard") };
      expect(booked.supplierCost).toBe(13_750);
      expect(() => setCommercialManual(proposal, optionId, id, quote)).toThrow(/each assigned room/);
      const previous = { ...proposal, commercialOptions: { ...proposal.commercialOptions, [optionId]: {
        ...option, lines: { ...option.lines, [id]: { ...line, manual: quote } },
      } } };
      expect(row(previous, id, optionId)).toMatchObject({ supplierCost: null, incompleteRoomRates: true });
      expect(commercialSummary(previous, optionId)).toMatchObject({ missing: 1, sellingTotal: null });
      const repairedDraft = stayQuoteDrafts(previous, booked.service, quote.stayCharges, roomRateContexts(previous, booked.service));
      expect(repairedDraft).toContainEqual(expect.objectContaining({ label: "Room 01 · Standard", rate: null }));
      expect(repairedDraft).toContainEqual(expect.objectContaining({ label: "Room 02 · Deluxe", rate: 7400 }));
      const allIn = { ...previous, ...setCommercialManual(previous, optionId, id, { ...quote, stayCharges: undefined, amount: 12_000 }) };
      expect(row(allIn, id, optionId)?.supplierCost).toBe(12_000);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("costs a mixed vehicle leg once and shows the full arrangement to customers", () => {
    vi.stubGlobal("location", { search: `?version=${unifiedRouteFirstVersion}` });
    vi.stubGlobal("localStorage", { getItem: () => null });
    try {
      const { proposal, transfer } = fixture();
      const model = "2 × Sedan + 1 × Toyota Innova Crysta + 1 × 12-seat Tempo Traveller";
      const vehicle = { type: model, seats: 26, bags: 0, fleet: [
        { name: "Sedan", units: 2, seatsPerVehicle: 4, bagsPerVehicle: 2 },
        { name: "Toyota Innova Crysta", units: 1, seatsPerVehicle: 6, bagsPerVehicle: 4 },
        { name: "12-seat Tempo Traveller", units: 1, seatsPerVehicle: 12 },
      ] };
      const p = editService({ ...proposal, travelers: 27 }, transfer.id, { vehicle });
      const service = row(p, transfer.id)!.service;
      const draft = transportQuoteDraft(p, service);
      expect(draft.vehicle).toMatchObject({ mixed: true, model, count: 4 });
      expect(draft.vehicle.seatsPerVehicle).toBeUndefined();
      expect(draft.vehicle.bagsPerVehicle).toBeUndefined();
      expect(transportDescription(draft)).toBe(model);
      expect(transportCapacityWarnings(p, service, { ...draft, vehicle: { ...draft.vehicle, checkedBags: 10 } })).toEqual([
        expect.stringContaining("26 passenger seats for 27 travellers"),
      ]);

      const rate = worksheetRow(p, row(p, transfer.id)!);
      expect(rate).toMatchObject({ units: 4, rateUnit: "total", canEditRate: true });
      expect(commercialRateCandidate(p, transfer.id)).toMatchObject({ quote: null, reason: expect.stringContaining("all-in") });
      const quote = { ...makeWorksheetQuote(p, rate, 10500), supplier: "Private Jaipur DMC", note: "Private vehicle quote" };
      const invalid = { ...draft, pricing: { kind: "fixed", rate: 2625 } as const };
      expect(calculateTransportCost(invalid)).toBeNull();
      expect(() => setCommercialManual(p, base, transfer.id, { ...quote, transport: invalid })).toThrow(/all-in/);
      const priced = { ...p, ...setCommercialManual(p, base, transfer.id, quote) };
      expect(row(priced, transfer.id)).toMatchObject({ supplierCost: 10500, manual: {
        transport: { vehicle: { mixed: true, model, count: 4 }, pricing: { kind: "total" } },
      } });
      const publicDocument = customerDocument(priced);
      expect(publicDocument.tiers?.[0].transport.find(({ id }) => id === transfer.id)?.detail).toContain(model);
      expect(JSON.stringify(publicDocument)).not.toMatch(/Private Jaipur DMC|Private vehicle quote|10500/);

      const changed = editService(priced, transfer.id, { vehicle: { ...vehicle, type: model.replace("Sedan", "Electric sedan"),
        fleet: vehicle.fleet.map((group) => group.name !== "Sedan" ? group : { ...group, name: "Electric sedan" }) } });
      expect(row(changed, transfer.id)?.supplierCost).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("preserves existing GST-inclusive prices and supports an exclusive package amount", () => {
    const { proposal } = fixture();
    const p = commercialSummary(proposal, base).services.filter(({ required }) => required)
      .reduce((current, { service }) => manual(current, base, service.id, 500), proposal);
    const inclusive = { ...p, ...setCommercialPrice(p, base, { mode: "package", amount: 10_500, taxPercent: 5 }) };
    const exclusive = { ...p, ...setCommercialPrice(p, base, { mode: "package", amount: 10_000, gstBasis: "exclusive", taxPercent: 5, tcsPercent: 2 }) };
    expect(commercialSummary(inclusive, base)).toMatchObject({ preTaxTotal: 10_000, customerTax: 500, sellingTotal: 10_500, tcsRate: 0 });
    expect(commercialSummary(exclusive, base)).toMatchObject({ preTaxTotal: 10_000, customerTax: 500, sellingTotal: 10_500, tcsRate: 2 });
    expect(() => setCommercialPrice(p, base, { mode: "package", amount: 10_000, tcsPercent: NaN })).toThrow(/TCS/);
  });

  it("adds flat markup before tax and rejects applying percentage markup at the same time", () => {
    const { proposal } = fixture();
    const p = commercialSummary(proposal).services.filter(({ required }) => required)
      .reduce((current, { service }) => manual(current, base, service.id, 1000), proposal);
    const supplierTotal = commercialSummary(p, base).supplierTotal;
    const price = { mode: "markup", markupPercent: 0, flatMarkup: 5000, taxPercent: 5 } as const;
    const priced = { ...p, ...setCommercialPrice(p, base, price) };
    expect(commercialSummary(priced, base)).toMatchObject({ preTaxTotal: supplierTotal + 5000, margin: 5000,
      sellingTotal: supplierTotal + 5000 + Math.round((supplierTotal + 5000) * 0.05) });
    expect(() => setCommercialPrice(p, base, { ...price, markupPercent: 12 })).toThrow(/markup/);
  });

  it("retains the per-guest basis of a supplier activity cost", () => {
    const { proposal } = fixture();
    const activity = commercialSummary(proposal).services.find(({ service }) => service.type === "Experience")!.service;
    const quote = { amount: 750.75, supplier: "Guide", currency: "INR", perGuest: { quantity: 3, rate: 250.25 } };
    const p = { ...proposal, ...setCommercialManual(proposal, base, activity.id, quote) };
    expect(row(p, activity.id)).toMatchObject({ supplierCost: 750.75, manual: { perGuest: quote.perGuest } });
    expect(() => setCommercialManual(proposal, base, activity.id, { ...quote, amount: 750 })).toThrow(/guest rate/);
  });

  it("stores an activity's group and traveller-band rates as private supplier costs", () => {
    const { proposal } = fixture();
    const activity = commercialSummary(proposal).services.find(({ service }) => service.type === "Experience")!.service;
    const party = activityParty(proposal, activity.id);
    const draft = { mode: "rates", group: null, rates: { adults: 550.5, children: 275.25, infants: 0 } } as const;
    const pricing = activityPricing(draft, party);
    const expected = party.adults * 550.5 + party.children * 275.25;
    expect(pricing.amount).toBe(expected);
    expect(pricing.perTraveller?.adults).toEqual({ quantity: party.adults, rate: 550.5 });
    const quote = { supplier: "Guide", currency: "INR", amount: expected, perTraveller: pricing.perTraveller };
    const p = { ...proposal, ...setCommercialManual(proposal, base, activity.id, quote) };
    expect(row(p, activity.id)).toMatchObject({ supplierCost: expected, manual: { perTraveller: pricing.perTraveller } });
    expect(activityPricingDraft(row(p, activity.id)?.manual).mode).toBe("rates");
    vi.stubGlobal("localStorage", { getItem: () => null });
    try {
      expect(JSON.stringify(customerDocument(p))).not.toContain("perTraveller");
    } finally {
      vi.unstubAllGlobals();
    }
    expect(() => setCommercialManual(proposal, base, activity.id, { ...quote, amount: expected + 1 })).toThrow(/traveller rates/);

    const newParty = { ...party, adults: party.adults + 1 };
    const changed = reconcileCommercialOptions({
      ...p, travelers: p.travelers + 1,
      l: { ...p.l!, party: newParty },
    });
    expect(row(changed, activity.id)).toMatchObject({
      supplierCost: null, activityNeedsReview: true, manual: { perTraveller: pricing.perTraveller },
    });
    const reviewed = activityPricing(activityPricingDraft(row(changed, activity.id)?.manual), newParty);
    expect(reviewed.amount).toBe(expected + 550.5);
    const updated = { ...changed, ...setCommercialManual(changed, base, activity.id,
      { ...quote, amount: reviewed.amount!, perTraveller: reviewed.perTraveller }) };
    expect(row(updated, activity.id)?.supplierCost).toBe(expected + 550.5);
    expect(row(updated, activity.id)?.activityNeedsReview).toBeUndefined();
    const differentActivity = reconcileCommercialOptions(editService(changed, activity.id, { title: "Different tour" }));
    expect(row(differentActivity, activity.id)?.manual).toBeUndefined();
  });

  it("distinguishes pending, partly entered, and free rates for an activity", () => {
    const party = { adults: 7, children: 2, infants: 1 };
    expect(activityPricing({ mode: "group", group: null, rates: {} }, party)).toEqual({ amount: null });
    expect(activityPricing({ mode: "group", group: 0, rates: {} }, party)).toEqual({ amount: 0 });
    expect(activityPricing({ mode: "rates", group: null, rates: {} }, party)).toEqual({ amount: null });
    expect(activityPricing({ mode: "rates", group: null, rates: { adults: 500, children: 250 } }, party))
      .toMatchObject({ amount: null, issue: expect.stringContaining("infant") });
    expect(activityPricing({ mode: "rates", group: null, rates: { adults: 500, children: 250, infants: 0 } }, party))
      .toMatchObject({ amount: 4000, perTraveller: { infants: { quantity: 1, rate: 0 } } });
  });

  it("defaults TCS only for an overseas package with multiple components in R", () => {
    vi.stubGlobal("location", { search: "?version=ac" });
    try {
      const { proposal, hotel } = fixture();
      const overseas = { ...proposal, destination: "Bali", updated: "2026-12-02T12:00:00Z",
        requirements: { ...proposal.requirements!, destinationType: "International" as const } };
      const hotelOnly = { ...overseas, days: overseas.days.map((day) => ({
        ...day, services: day.services.filter(({ id }) => id === hotel.id),
      })) };
      expect(commercialSummary(overseas, base).defaultTcsRate).toBe(2);
      expect(commercialSummary(hotelOnly, base).defaultTcsRate).toBe(0);
      const domestic = { ...overseas, requirements: { ...overseas.requirements!, destinationType: "Domestic" as const } };
      expect(commercialSummary(domestic, base).defaultTcsRate).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("lists every structured itinerary service without assuming a price or using booking status", () => {
    const { proposal, hotel } = fixture();
    const initial = commercialSummary(proposal, base);
    expect(initial.required).toBeGreaterThan(0);
    expect(initial.services).toHaveLength(proposal.days.flatMap((day) => day.services).length);
    expect(initial).toMatchObject({ state: "not-priced", costed: 0, missing: initial.required, sellingTotal: null });
    expect(row(proposal, hotel.id)).toMatchObject({ source: null, supplierCost: null });
    const booked = setBooking(manual(proposal, base, hotel.id, 18_300), hotel.id, { booked: false });
    expect(row(booked, hotel.id)).toMatchObject({ source: "manual", supplierCost: 18_300 });
  });

  it("uses an applicable active hotel card, prices the selected rooms and board, and keeps the resolved tariff", () => {
    const { proposal, hotel, supply } = fixture();
    const candidate = commercialRateCandidate(proposal, hotel.id, supply);
    expect(candidate.reason).toBeNull();
    expect(candidate.quote).toMatchObject({ supplier: hotelName, revision: 1, currency: "INR",
      request: { kind: "stay", date: "2027-02-06", nights: 2, rooms: 2, roomTypeId: "deluxe", mealPlanId: "CP" },
      result: { status: "priced" },
    });
    expect(candidate.quote?.lines).toEqual(expect.arrayContaining([expect.objectContaining({ date: "2027-02-06", season: "Winter" })]));
    let p = { ...proposal, ...setCommercialRate(proposal, base, hotel.id, candidate.quote!) };
    expect(row(p, hotel.id)?.supplierCost).toBe(candidate.quote?.amount);
    p = { ...p, ...setCommercialManual(p, base, hotel.id, { amount: 18_300, supplier: hotelName, currency: "INR", note: "WhatsApp confirmation" }) };
    expect(row(p, hotel.id)).toMatchObject({
      source: "manual", supplierCost: 18_300, rateCard: { cardId: candidate.quote?.cardId, amount: candidate.quote?.amount },
      manual: { amount: 18_300, note: "WhatsApp confirmation" },
    });
    const newSupply = { ...supply, rateCards: supply.rateCards.map((card) => ({ ...card, revision: 2 })) };
    expect(commercialRateCandidate(p, hotel.id, newSupply).quote?.revision).toBe(2);
    expect(row(p, hotel.id)?.rateCard?.revision).toBe(1);
    p = { ...p, ...selectCommercialSource(p, base, hotel.id, "rate-card") };
    expect(row(p, hotel.id)).toMatchObject({ source: "rate-card", supplierCost: candidate.quote?.amount, manual: { amount: 18_300 } });
  });

  it("reports missing, draft, unavailable and mismatched hotel tariffs while leaving manual pricing available", () => {
    const { proposal, hotel, transfer, supply } = fixture();
    const draft = { ...supply, rateCards: supply.rateCards.map((card) => ({ ...card, draft: true })) };
    const expired = { ...supply, rateCards: supply.rateCards.map((card) => ({ ...card, validTo: "2027-02-06" })) };
    const wrongRoom = editService(proposal, hotel.id, { customerStay: { ...hotel.customerStay!, roomType: "Presidential Suite" } });
    const wrongMeal = editService(proposal, hotel.id, { customerStay: { ...hotel.customerStay!, mealPlan: "All meals" } });
    for (const result of [
      commercialRateCandidate(proposal, hotel.id, withoutItems()),
      commercialRateCandidate(proposal, hotel.id, draft),
      commercialRateCandidate(proposal, hotel.id, expired),
      commercialRateCandidate(wrongRoom, hotel.id, supply),
      commercialRateCandidate(wrongMeal, hotel.id, supply),
      commercialRateCandidate(proposal, transfer.id, seedSupply()),
    ]) expect(result).toMatchObject({ quote: null, reason: expect.stringContaining("No applicable rate card available.") });
    expect(row(manual(proposal, base, transfer.id, 8_500), transfer.id)).toMatchObject({ source: "manual", supplierCost: 8_500 });
  });

  it("uses the hotel meal plan for every room in Q and invalidates a price when the plan changes", () => {
    vi.stubGlobal("location", { search: "?version=ab" });
    try {
      const { proposal, hotel, supply } = fixture();
      const halfBoard = { id: "MAPAI", name: "Breakfast and dinner" };
      const cards = {
        ...supply,
        rateCards: supply.rateCards.map((card) => card.kind !== "stay" ? card : {
          ...card, pricing: { ...card.pricing, mealPlans: [...card.pricing.mealPlans, halfBoard],
            prices: { deluxe: { ...card.pricing.prices.deluxe, MAPAI: { winter: 4900 } } },
            singleOccupancyPrices: { deluxe: { ...card.pricing.singleOccupancyPrices?.deluxe, MAPAI: { winter: 4500 } } } },
        }),
      };
      const breakfast = commercialRateCandidate(proposal, hotel.id, cards).quote!;
      const originalRequest = breakfast.request;
      if (originalRequest?.kind !== "stay" || !originalRequest.roomAllocations)
        throw new Error("The fixture must resolve individual rooms.");
      const originalOperations = proposal.operations!;
      const withSavedRoomPlans: OperationalProposal = {
        ...proposal,
        operations: { ...originalOperations, rateQuotes: {
          ...originalOperations.rateQuotes,
          [hotel.id]: { options: {
            kind: "stay", roomTypeId: "deluxe", mealPlanId: "CP",
            roomAllocations: originalRequest.roomAllocations.map((room) => ({ ...room, mealPlanId: "CP" })),
          } },
        } },
      };
      const priced = { ...withSavedRoomPlans, ...setCommercialRate(withSavedRoomPlans, base, hotel.id,
        commercialRateCandidate(withSavedRoomPlans, hotel.id, cards).quote!) };
      const forMeal = (mealPlan: string) => editService(priced, hotel.id, { customerStay: { ...hotel.customerStay!, mealPlan } });
      expect(row(priced, hotel.id)?.supplierCost).toBe(breakfast.amount);
      const withDinner = forMeal("Breakfast and dinner");
      expect(row(withDinner, hotel.id)?.supplierCost).toBeNull();
      expect(commercialRateCandidate(withDinner, hotel.id, cards).quote).toMatchObject({
        amount: breakfast.amount + 2400,
        request: { kind: "stay", mealPlanId: halfBoard.id, roomAllocations: [
          expect.objectContaining({ mealPlanId: halfBoard.id }), expect.objectContaining({ mealPlanId: halfBoard.id }),
        ] },
      });
      expect(commercialRateCandidate(forMeal("All meals"), hotel.id, cards)).toMatchObject({
        quote: null, reason: expect.stringContaining("meal plan"),
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("retains a properly itemized manual meal supplement as part of the total", () => {
    const { proposal, hotel } = fixture();
    const stayCharges = [
      { label: "Room rates", basis: "night", quantity: 2, rate: 4300 },
      { label: "Breakfast supplement", kind: "meal-supplement", basis: "night", quantity: 3, rate: 250 },
    ] as const;
    const saved = { ...proposal, ...setCommercialManual(proposal, base, hotel.id, {
      supplier: hotelName, currency: "INR", amount: 18_700, stayCharges: [...stayCharges],
    }) };
    expect(row(saved, hotel.id)).toMatchObject({ supplierCost: 18_700, manual: { stayCharges } });
  });

  it("charges the selected child bed allowance and invalidates that stay when its rooming changes", () => {
    const { proposal, hotel, supply } = fixture();
    const party = proposal.l!;
    const child = party.travellers.find(({ category }) => category === "Child")!;
    const withChildBed = (bed: "With bed" | "Without bed") => ({
      ...party,
      selections: { ...party.selections, [hotel.id]: { ...party.selections[hotel.id], childBeds: { [child.id]: bed } } },
    });
    const p = { ...proposal, l: withChildBed("Without bed") };
    const noBed = commercialRateCandidate(p, hotel.id, supply).quote!;
    const costed = { ...p, ...setCommercialRate(p, base, hotel.id, noBed) };
    const editorial = editService(costed, hotel.id, { description: "Courtyard-facing rooms", internalNote: "Call supplier" });
    expect(row(editorial, hotel.id)?.supplierCost).toBe(noBed.amount);
    const extraBed = { ...costed, l: withChildBed("With bed") };
    expect(row(extraBed, hotel.id)?.supplierCost).toBeNull();
    expect(() => setCommercialRate(extraBed, base, hotel.id, noBed)).toThrow(/Resolve the rate again/);
    expect(commercialRateCandidate(extraBed, hotel.id, supply).quote?.amount).toBe(noBed.amount + 500);
  });

  it("keeps each option independent, preserves the common itinerary and only invalidates the updated service", () => {
    const { proposal, hotel, transfer } = fixture();
    const standard = manual(manual(proposal, base, hotel.id, 18_300, hotelName), base, transfer.id, 8_500, "Rajputana Cabs");
    const { proposal: copied, premium } = addPremium(standard);
    expect(copied.days.map(({ plan }) => plan)).toEqual(standard.days.map(({ plan }) => plan));
    expect(commercialSummary(copied, premium)).toMatchObject({ state: "partial", costed: 2, supplierTotal: 26_800, price: null });
    const fork = makeDifferentIn(copied, transfer.id, premium);
    let p = fork.proposal;
    expect(row(p, fork.service.id, premium)?.supplierCost).toBe(8_500);
    p = reconcileCommercialOptions(editService(p, fork.service.id, { title: "Airport pickup by Innova" }));
    expect(row(p, fork.service.id, premium)?.supplierCost).toBeNull();
    expect(row(p, hotel.id, premium)?.supplierCost).toBe(18_300);
    expect(row(p, transfer.id, base)?.supplierCost).toBe(8_500);
    expect(p.commercialOptions?.[premium].lines[fork.service.id]).toBeUndefined();
    const removed = reconcileCommercialOptions(removeOptionService(p, p.days[0].id, hotel.id, premium));
    expect(row(removed, hotel.id, premium)).toBeUndefined();
    expect(removed.commercialOptions?.[premium].lines[hotel.id]).toBeUndefined();
    expect(row(removed, hotel.id, base)?.supplierCost).toBe(18_300);
  });

  it("blocks incomplete package pricing and prices each option independently with finance rounding", () => {
    const { proposal, hotel, transfer } = fixture();
    const initial = manual(proposal, base, hotel.id, 18_300.42);
    expect(() => setCommercialPrice(initial, base, { mode: "package", amount: 85_000 })).toThrow(/Complete supplier costing/);
    const fullyCosted = commercialSummary(initial).services.filter(({ service }) => service.id !== hotel.id)
      .reduce((p, { service }) => manual(p, base, service.id, service.id === transfer.id ? 8_500 : 0), initial);
    const priced = { ...fullyCosted, ...setCommercialPrice(fullyCosted, base, { mode: "package", amount: 85_000 }) };
    expect(commercialSummary(priced, base)).toMatchObject({ state: "priced", supplierTotal: 26_800.42,
      sellingTotal: 85_000, preTaxTotal: 80_952, customerTax: 4_048, margin: 54_151.58,
    });
    const { proposal: copied, premium } = addPremium(priced);
    expect(commercialSummary(copied, premium)).toMatchObject({ state: "partial", sellingTotal: null, missing: 0 });
    const premiumPrice = setCommercialPrice(copied, premium, { mode: "markup", markupPercent: 10, serviceFee: 100, discount: 50, adjustment: -50, taxPercent: 0 });
    const p = { ...copied, ...premiumPrice };
    expect(commercialSummary(p, premium)).toMatchObject({ state: "priced", supplierTotal: 26_800.42,
      preTaxTotal: 29_480, sellingTotal: 29_480, customerTax: 0, margin: 2679.58,
    });
    expect(commercialSummary(p, base).sellingTotal).toBe(85_000);
    expect(commercialSummary(editService(p, hotel.id, { title: "Another hotel" }), premium).sellingTotal).toBeNull();
  });

  it("does not total an unconverted supplier quote or optional add-ons", () => {
    const { proposal, hotel, transfer } = fixture();
    const optional = editService(proposal, transfer.id, { optional: true });
    let p = manual(optional, base, transfer.id, 99_000);
    const quote = { amount: 120, supplier: hotelName, currency: "usd" };
    p = { ...p, ...setCommercialManual(p, base, hotel.id, quote) };
    expect(row(p, hotel.id)).toMatchObject({ supplierCost: null, manual: { currency: "USD", amount: 120 } });
    expect(commercialSummary(p).supplierTotal).toBe(0);
    p = { ...p, ...setCommercialManual(p, base, hotel.id, { ...quote, amountInINR: 10_451.14 }) };
    expect(commercialSummary(p)).toMatchObject({ supplierTotal: 10_451.14, costed: 1 });
    expect(row(p, transfer.id)).toMatchObject({ required: false, supplierCost: 99_000 });
  });
});
