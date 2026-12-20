import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { seedSupply } from "../site/src/supply";
import { buildPriceBreakdown, sum, type SellingService } from "../site/src/proposal/customer/price-breakdown";
import {
  createDraftBooking, customerDocument, freeze, loadOperations, operations, quoteFor, readiness, withVersionResponse,
} from "../site/src/proposal/l-model";
import { activateV4Rates, reconcileV4Rates, v4RateFor } from "../site/src/proposal/v4-rate-quotes";
import type { OperationalProposal } from "../site/src/proposal/l-types";
import { baliComfortBreakdown, baliComfortPayments, baliFamilies, baliPremiumBreakdown, baliPremiumPayments } from "../site/src/proposal/v4b/fixtures";
import {
  addTier, daysForTier, deleteTier, duplicateTier, forkService, mergeTierGroup,
  priceBreakdownFor, servicesForTier,
} from "../site/src/proposal/v4b/contracts";

const now = "2026-11-24T12:00:00.000Z";
const options = { variantB: true, today: "2026-11-24" };
const assignment = new Map([["rahul", "sharma"], ["priya", "sharma"], ["aarav", "sharma"], ["sunita", "sunita"]]);

function pricePins(premium: boolean): SellingService[] {
  const { travellers } = baliComfortBreakdown;
  const [rahul, priya, aarav, sunita] = travellers.map(({ id }) => id);
  const rows = (value: number, travellerIds: string[]) => ({ text: "Sample charge", value, travellerIds });
  const service = (part: SellingService["part"], entries: SellingService["rows"], total = sum(entries.map(({ value }) => value))): SellingService => ({
    serviceId: part, part, title: part, when: "Day 1", detail: "", total, rows: entries,
  });
  return [
    service("stays", [
      rows(premium ? 61488 : 43344, [rahul, priya]),
      rows(premium ? 13104 : 9744, [aarav]),
      rows(premium ? 49392 : 36288, [sunita]),
    ]),
    service("transfers", [rows(44800, [rahul, priya, aarav, sunita])]),
    service("activities", [rows(19689, [rahul, priya, sunita]), rows(4419, [aarav])]),
    service("flights", [rows(90153, [rahul, priya, sunita]), rows(26082, [aarav])]),
    service("visa", [rows(17485, [rahul, priya, sunita, aarav])]),
  ];
}

function bali(version: "m" | "n"): OperationalProposal {
  window.history.replaceState(null, "", `?version=${version}`);
  const supply = seedSupply();
  const seed = loadOperations(supply).records[0];
  const reconciled = reconcileV4Rates(seed, supply, now);
  return activateV4Rates({ ...reconciled, operations: { ...operations(reconciled), ratesReviewed: true } }, supply);
}

beforeEach(() => {
  localStorage.clear();
  vi.setSystemTime(new Date(now));
});

afterEach(() => {
  vi.useRealTimers();
  window.history.replaceState(null, "", "/");
});

describe("V4 B family pricing", () => {
  it.each([
    ["T1 Comfort", false, baliComfortBreakdown],
    ["T2 Premium", true, baliPremiumBreakdown],
  ] as const)("reconciles the hand-priced %s sample", (_label, premium, fixture) => {
    const result = buildPriceBreakdown({
      travellers: fixture.travellers, services: pricePins(premium), tripBeforeTax: fixture.tripBeforeTax,
      taxTotal: fixture.taxTotal, total: fixture.total, taxPercent: 5, tcsPercent: 2,
      familyAllocation: { families: baliFamilies, byTraveller: assignment, billing: "per-family" },
    });
    expect(result?.shares).toEqual(fixture.shares);
    expect(result?.familyShares).toEqual(fixture.familyShares);
    expect(result?.tcsByFamily).toEqual(fixture.tcsByFamily);
    expect(result?.roundingNote).toBe(true);
  });

  it("T3 reconciles the live Bali quote, rooms, people and instalments for both options", () => {
    const p = bali("n");
    const doc = customerDocument(p, undefined, options);
    expect(doc.tiers?.map(({ id }) => id)).toEqual(["comfort", "premium"]);
    expect(doc.families).toEqual(baliFamilies);
    expect(doc.leadName).toBe("Rahul Sharma");
    const [comfort, premium] = doc.tiers!;
    expect(comfort.stays.map(({ title, roomType }) => [title, roomType])).toEqual([
      ["Seminyak Family Resort", "Deluxe"], ["Ubud Nature Retreat", "Deluxe Garden"],
    ]);
    expect(premium.stays.map(({ title, roomType }) => [title, roomType])).toEqual([
      ["Seminyak Family Resort", "Premium Pool View"], ["Ubud Valley View Retreat", "Deluxe Valley View"],
    ]);
    expect(premium.differsFrom).toEqual(["Seminyak: Premium Pool View", "Ubud: Ubud Valley View Retreat"]);
    expect(premium.dayStays[4]?.title).toBe("Ubud Valley View Retreat");
    expect(premium.dayStays[7]).toBeNull();
    for (const [view, workedBreakdown, workedPayments] of [
      [comfort, baliComfortBreakdown, baliComfortPayments],
      [premium, baliPremiumBreakdown, baliPremiumPayments],
    ] as const) {
      const { priceBreakdown: breakdown, payments, stays, transport } = view;
      expect(view.quote).toEqual({
        itinerary: workedBreakdown.tripBeforeTax, tax: workedBreakdown.taxTotal, total: workedBreakdown.total,
      });
      expect(breakdown.familyShares?.map(({ total }) => total)).toEqual(workedBreakdown.familyShares?.map(({ total }) => total));
      expect(breakdown.tcsByFamily).toEqual(workedBreakdown.tcsByFamily);
      expect(payments.payers.map(({ steps }) => steps.map(({ pays }) => pays)))
        .toEqual(workedPayments.payers.map(({ steps }) => steps.map(({ pays }) => pays)));
      expect(breakdown.status).toBe("ready");
      expect(transport.filter(({ type }) => type === "Flight")).toHaveLength(2);
      expect(transport.map(({ type }) => type)).toEqual(["Flight", ...Array(6).fill("Transfer"), "Flight"]);
      const transfers = transport.filter(({ type }) => type === "Transfer");
      expect(transfers.map(({ day }) => day)).toEqual([1, 2, 3, 4, 5, 7]);
      expect(transfers[4].detail).toContain("2 days");
      expect(stays.every(({ familyRooms }) => familyRooms[0].extraBeds.includes("Aarav") && familyRooms[1].rooms === 1)).toBe(true);
      expect(sum(breakdown.shares.map(({ total }) => total))).toBe(view.quote.total);
      expect(sum(breakdown.familyShares!.map(({ total }) => total))).toBe(view.quote.total);
      expect(breakdown.familyShares!.flatMap(({ travellerIds }) => travellerIds).sort()).toEqual(
        breakdown.travellers.map(({ id }) => id).sort(),
      );
      for (const family of breakdown.familyShares!) {
        expect(sum(Object.values(family.parts))).toBe(family.beforeTax);
        expect(family.beforeTax + family.tax).toBe(family.total);
      }
      expect(sum(breakdown.parts.map(({ total }) => total))).toBe(view.quote.itinerary);
      expect(sum(breakdown.taxes.map(({ amount }) => amount))).toBe(view.quote.tax);
      expect(sum(Object.values(breakdown.tcsByFamily!))).toBe(breakdown.tcs?.amount);
      expect(breakdown.shares.map(({ parts }) => parts.transfers)).toEqual([11200, 11200, 11200, 11200]);
      expect(breakdown.shares.map(({ parts }) => parts.visa)).toEqual([4372, 4371, 4371, 4371]);
      const stayItems = breakdown.parts.find(({ part }) => part === "stays")!.items;
      const travellerId = (name: string) => breakdown.travellers.find(({ name: value }) => value === name)!.id;
      const child = travellerId("Aarav Sharma"), solo = travellerId("Sunita Sharma");
      expect(breakdown.shares.find(({ travellerId }) => travellerId === child)?.parts.stays)
        .toBe(sum(stayItems.flatMap(({ rows }) => rows.filter(({ travellerIds }) => travellerIds.includes(child)).map(({ amount }) => amount))));
      expect(breakdown.shares.find(({ travellerId }) => travellerId === solo)?.parts.stays)
        .toBe(sum(stayItems.flatMap(({ rows }) => rows.filter(({ travellerIds }) => travellerIds.length === 1 && travellerIds.includes(solo)).map(({ amount }) => amount))));
      expect(payments.payers.map(({ total }) => total)).toEqual(breakdown.familyShares!.map(({ total }) => total));
      for (const payer of payments.payers) {
        expect(sum(payer.steps.map(({ amount }) => amount))).toBe(payer.total);
        expect(sum(payer.steps.map(({ tcs }) => tcs))).toBe(payer.tcs);
        expect(sum(payer.steps.map(({ pays }) => pays))).toBe(payer.pays);
        expect(payer.steps.every(({ due }) => !!due)).toBe(true);
      }
      expect(JSON.stringify(view)).not.toMatch(/Valley Family Hospitality|Bali Family Stays|tierGroup|vendorId|internalNote|supplierTotal|Valid supplier/i);
    }
  });

  it("T4 calculates TCS per payer and keeps lead-mode TCS on the trip", () => {
    const [first, second] = baliComfortBreakdown.travellers;
    const trip = {
      travellers: [first, second], tripBeforeTax: 200050, taxTotal: 0, total: 200050,
      taxPercent: 0, tcsPercent: 2, services: [{
        serviceId: "booking", part: "other" as const, title: "Trip", detail: "", when: "", total: 200050,
        rows: [{ text: "Shared trip", value: 200050, travellerIds: [first.id, second.id] }],
      }],
    };
    const byTraveller = new Map([[first.id, "sharma"], [second.id, "sunita"]]);
    const perFamily = buildPriceBreakdown({ ...trip, familyAllocation: { families: baliFamilies, byTraveller, billing: "per-family" } });
    const lead = buildPriceBreakdown({ ...trip, familyAllocation: { families: baliFamilies, byTraveller, billing: "lead" } });
    expect(perFamily?.tcsByFamily).toEqual({ sharma: 2001, sunita: 2001 });
    expect(perFamily?.tcs?.amount).toBe(4002);
    expect(lead?.tcsByFamily).toBeUndefined();
    expect(lead?.tcs?.amount).toBe(4001);
  });

  it("uses one trip payment when a fixed quote has no family allocation", () => {
    const p = bali("n");
    const doc = customerDocument({ ...p, quotedPrice: 300000, pricing: undefined }, undefined, options);
    expect(doc.billing).toBe("lead");
    expect(doc.priceBreakdown).toMatchObject({ fixed: true, total: 300000, tcs: { amount: 6000 } });
    expect(doc.priceBreakdown?.familyShares).toBeUndefined();
    expect(doc.tiers?.[0].payments.payers).toMatchObject([{ familyId: "all", total: 300000, tcs: 6000 }]);
  });

  it("prices service subsets for flights and visas using the saved selections", () => {
    const p = bali("n");
    const family = p.l!.families![0].id;
    const participantIds = p.l!.travellers.filter(({ familyId }) => familyId === family).map(({ id }) => id);
    const selections = { ...p.l!.selections };
    for (const s of servicesForTier(p).filter(({ type }) => type === "Visa" || type === "Flight")) {
      const selection = selections[s.id] ?? { tierId: "", startDay: 1, endDay: 1, vehicles: 1, bags: 0, handBags: 0 };
      selections[s.id] = { ...selection, participantIds };
    }
    const supply = seedSupply();
    const updated = activateV4Rates(reconcileV4Rates({ ...p, l: { ...p.l!, selections } }, supply, now), supply);
    const breakdown = priceBreakdownFor(updated)!;
    const solo = breakdown.travellers.findIndex(({ name }) => name === "Sunita Sharma");
    expect(breakdown.shares[solo].parts.flights).toBeUndefined();
    expect(breakdown.shares[solo].parts.visa).toBeUndefined();
    expect(breakdown.shares[solo].parts.transfers).toBe(11200);
  });
});

describe("V4 B option snapshots", () => {
  it("T11 forks and merges without changing the Comfort price", () => {
    const a = bali("m");
    const p = addTier(a, { id: "premium", name: "Premium" });
    const stay = servicesForTier(p).find(({ inventoryItemId }) => inventoryItemId === "ubud-nature")!;
    const { proposal, service } = forkService(p, stay.id, "premium");
    const comfort = servicesForTier(proposal, "base").find(({ id }) => id === stay.id);
    expect(comfort).toMatchObject({ tierIds: ["base"], tierGroup: stay.id });
    expect(service).toMatchObject({ tierIds: ["premium"], tierGroup: stay.id });
    expect(v4RateFor(proposal, service)?.pin?.result).toEqual(v4RateFor(p, stay)?.pin?.result);
    expect(quoteFor(proposal, "base")).toEqual(quoteFor(p, "base"));
    const merged = mergeTierGroup(proposal, service.id);
    expect(servicesForTier(merged, "base").some(({ id }) => id === stay.id)).toBe(false);
    expect(servicesForTier(merged, "base").find(({ id }) => id === service.id)?.tierIds).toBeUndefined();
    expect(quoteFor(merged, "base")).toEqual(quoteFor(merged, "premium"));
  });

  it("T12 deletes option-only services and retains shared services and duplicated options", () => {
    const p = bali("n");
    const duplicate = duplicateTier(p, "premium", { id: "extra", name: "Extra" });
    expect(servicesForTier(duplicate, "extra")).toEqual(servicesForTier(duplicate, "premium"));
    const remaining = deleteTier(p, "premium");
    expect(remaining.tiers?.map(({ id }) => id)).toEqual(["comfort"]);
    expect(servicesForTier(remaining).map(({ id }) => id)).toEqual(servicesForTier(p, "comfort").map(({ id }) => id));
    expect(servicesForTier(remaining).every(({ tierIds, tierGroup }) => !tierIds && !tierGroup)).toBe(true);
    for (const s of servicesForTier(p, "premium").filter(({ tierIds }) => tierIds?.length === 1)) {
      expect(operations(remaining).rateQuotes?.[s.id]).toBeUndefined();
      expect(remaining.l?.selections[s.id]).toBeUndefined();
    }
  });

  it("T14 preserves A pricing and the recommended-only read gate for a B record", () => {
    const a = bali("m");
    const live = customerDocument(a);
    expect(live.tiers).toBeUndefined();
    expect(live.families).toBeUndefined();
    expect(live.customerQuote?.total).toBe(306604);
    expect(live.priceBreakdown?.shares.map(({ total }) => total)).toEqual([77551, 77550, 92896, 58607]);
    const b = bali("n");
    window.history.replaceState(null, "", "?version=m");
    const preview = customerDocument(b);
    expect(preview.tiers).toBeUndefined();
    expect(preview.customerQuote?.total).toBe(live.customerQuote?.total);
    expect(preview.days.flatMap(({ services }) => services.filter(({ type }) => type === "Stay").map(({ title }) => title)))
      .toEqual(["Seminyak Family Resort", "Ubud Nature Retreat"]);
    expect(daysForTier(b).flatMap(({ services }) => services.filter(({ type }) => type === "Stay"))).toHaveLength(2);
    expect(readiness(b)).toEqual([]);
    const version = freeze(b);
    const accepted = withVersionResponse(version, { status: "Accepted", at: now, name: b.client, note: "" });
    const booking = createDraftBooking(b, accepted);
    expect(booking.snapshot.sellingTotal).toBe(306604);
    expect(booking.snapshot.proposal.days.flatMap(({ services }) => services.filter(({ type }) => type === "Stay").map(({ title }) => title)))
      .toEqual(["Seminyak Family Resort", "Ubud Nature Retreat"]);
  });

  it("names incomplete options and freezes only when every option is ready", () => {
    const p = bali("n");
    const premiumId = servicesForTier(p, "premium").find(({ inventoryItemId }) => inventoryItemId === "valley-retreat")!.id;
    const missing = { ...p, operations: { ...operations(p), rateQuotes: {
      ...operations(p).rateQuotes,
      [premiumId]: { blocker: "Rate needs confirmation." },
    } } };
    expect(readiness(missing, { variantB: true })).toContain("Premium: Ubud Valley View Retreat: Rate needs confirmation.");
    expect(readiness(missing, { variantB: true, tierId: "comfort" })).toEqual([]);
    expect(customerDocument(missing, undefined, options).tiers?.map(({ priceBreakdown }) => priceBreakdown.status))
      .toEqual(["ready", "pending"]);
    expect(() => freeze(missing, undefined, true)).toThrow(/Premium/);
    const v = freeze(p, undefined, true);
    expect(Object.keys(v.commercial!.tiers!)).toEqual(["comfort", "premium"]);
    const accepted = withVersionResponse(v, { status: "Accepted", tierId: "premium", at: "2026-12-15T10:00:00Z", name: p.client, note: "" });
    expect(accepted.response).toMatchObject({ tierId: "premium", acceptedBy: "Rahul Sharma" });
    expect(accepted.document.tiers?.[1].payments).toMatchObject({ acceptedAt: "2026-12-15T10:00:00Z" });
    expect(accepted.document.tiers?.[1].payments.payers[0].steps[0].dueDate).toBe("2026-12-15");
    const booking = createDraftBooking(p, accepted);
    expect(booking.snapshot.sellingTotal).toBe(accepted.document.tiers?.[1].quote.total);
    expect(booking.snapshot.proposal.days.flatMap(({ services }) => services.filter(({ type }) => type === "Stay").map(({ title }) => title)))
      .toEqual(["Seminyak Family Resort", "Ubud Valley View Retreat"]);
    expect(booking.snapshot.proposal.tiers?.map(({ id }) => id)).toEqual(["premium"]);
    expect(createDraftBooking(p, accepted)).toEqual(booking);
    const tampered = structuredClone(accepted);
    tampered.commercial!.tiers!.premium.sellingTotal++;
    expect(() => createDraftBooking(p, tampered)).toThrow(/does not reconcile/);
    delete tampered.commercial!.tiers;
    expect(() => createDraftBooking(p, tampered)).toThrow(/does not reconcile/);
  });
});
