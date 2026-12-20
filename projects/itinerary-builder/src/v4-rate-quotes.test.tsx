import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it } from "vitest";
import {
  getRateCard,
  getSupplySnapshot,
  quoteService,
  resetSupply,
  saveRateCard,
} from "../site/src/supply";
import {
  addInventoryLine,
  applySelection,
  readInventory,
} from "../site/src/proposal/l-inventory";
import { editLService } from "../site/src/proposal/l-itinerary-model";
import {
  applyBaliPlan,
  customerDocument,
  details,
  initialOperationalProposal,
  lineAmount,
  operations,
  partyPatch,
  quoteFor,
  rateState,
  supplierCostFor,
  type OperationalProposal,
} from "../site/src/proposal/l-model";
import { OperationsDocument } from "../site/src/proposal/operations-document";
import { ReferencePresentation } from "../site/src/proposal/reference-presentation";
import { CustomerProposalPreview } from "../site/src/proposal/customer-proposal-preview";
import { customerPreviewLayouts } from "../site/src/proposal/customer-preview-layouts";
import { quoteVendorOffering } from "../site/src/proposal/v4-offering-quotes";
import {
  activateV4Rates,
  proposalTestRequest,
  reconcileV4Rates,
  resolveV4Rate,
  supplyOfferings,
  v4RateCardUpdated,
  v4RateFor,
} from "../site/src/proposal/v4-rate-quotes";

const first = "2026-11-23T10:00:00Z";
const second = "2026-11-23T11:00:00Z";
const bali = () => applyBaliPlan(initialOperationalProposal());
const lines = (p: OperationalProposal) => p.days.flatMap((day) => day.services);
const stay = (p: OperationalProposal) =>
  lines(p).find(({ inventoryItemId }) => inventoryItemId === "sem-resort")!;
function inV4(p: OperationalProposal, now = first) {
  const supply = getSupplySnapshot();
  return activateV4Rates(reconcileV4Rates(p, supply, now), supply);
}

describe("V4 proposal rate cards", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSupply();
  });

  it("replays every Bali CRM service with the same supplier price, allocation and blockers", () => {
    const proposal = inV4(bali());
    for (const service of lines(proposal)) {
      const pin = v4RateFor(proposal, service)?.pin;
      if (!pin) continue;
      const card = getRateCard(pin.cardId)!;
      const request = proposalTestRequest(proposal, service.id, card)!;
      expect(request, service.title).toEqual(pin.request);
      expect(quoteService(card, request), service.title).toEqual(pin.result);
    }
  });

  it("prices twelve linked Bali lines and exposes the unpriced butterfly visit", () => {
    const original = bali();
    const p = inV4(original);
    const linked = lines(p).filter((service) => v4RateFor(p, service));
    expect(linked).toHaveLength(13);
    const blocked = linked.filter((service) => rateState(p, service) === "Unpriced");
    expect(blocked.map(({ inventoryItemId }) => inventoryItemId)).toEqual(["family-butterfly"]);
    for (const service of linked.filter((row) => !blocked.includes(row))) {
      expect(rateState(p, service), service.title).toBe("Priced");
      expect(lineAmount(p, service), service.title).toBeGreaterThan(0);
    }
    expect(v4RateFor(p, stay(p))?.pin).toMatchObject({
      cardId: "rc-sem-resort",
      revision: 1,
      pricedAt: first,
      request: {
        kind: "stay",
        roomTypeId: "deluxe",
        mealPlanId: "CP",
        nights: 3,
        rooms: 2,
      },
      result: { total: 38400, sellEstimate: 43008 },
    });
    const flight = lines(p).find((service) => service.type === "Flight")!;
    expect(rateState(p, flight)).toBe("Unpriced");
    expect(lineAmount(p, flight)).toBe(0);
    expect(quoteFor(p)).toMatchObject({
      complete: false,
      base: 269227 - lineAmount(original, flight),
      supplier: 244225 - supplierCostFor(original, flight),
    });
    const extra = quoteFor({
      ...p,
      pricing: {
        taxPercent: 5,
        marginMode: "overall",
        marginPercent: 10,
        serviceMargins: {},
      },
    });
    expect(extra.margin).toBe(Math.round(extra.base * 0.1));
    expect(extra.tax).toBe(Math.round((extra.base + extra.margin) * 0.05));
  });

  it("re-quotes changes to child ages, party, rooming, dates, nights and room choice", () => {
    const p = inV4(bali());
    const service = stay(p);
    const { travellers, rooms } = details(p);
    const child = travellers.find(({ category }) => category === "Child")!;
    const older = travellers.map((person) =>
      person.id === child.id ? { ...person, age: 9 } : person,
    );
    const aged = inV4({ ...p, ...partyPatch(p, older, rooms) }, second);
    expect(v4RateFor(aged, service)?.pin).toMatchObject({
      pricedAt: second,
      request: { party: { children: [{ age: 9 }] } },
    });
    const adults = travellers.filter(({ id }) => id !== child.id);
    const noChild = rooms.map((room) => ({
      ...room,
      travellerIds: room.travellerIds.filter((id) => id !== child.id),
    }));
    const fewer = inV4(
      { ...p, ...partyPatch(p, adults, noChild), start: "2027-01-18" },
      second,
    );
    expect(v4RateFor(fewer, service)?.pin?.request).toMatchObject({
      date: "2027-01-18",
      party: { adults: 3, children: [] },
    });
    expect(lineAmount(fewer, service)).toBeLessThan(lineAmount(p, service));
    const activity = lines(p).find(({ type }) => type === "Experience")!;
    expect(v4RateFor(fewer, activity)?.pin?.request).toMatchObject({
      party: { adults: 3, children: [] },
    });
    expect(rateState(fewer, activity)).toBe("Priced");
    expect(lineAmount(fewer, activity)).toBeLessThan(lineAmount(p, activity));
    const familyRoom = [
      { ...rooms[0], travellerIds: travellers.map(({ id }) => id) },
    ];
    const oneRoom = inV4(
      { ...p, ...partyPatch(p, travellers, familyRoom) },
      second,
    );
    expect(v4RateFor(oneRoom, service)?.pin?.request).toMatchObject({
      rooms: 1,
    });
    const rate = resolveV4Rate(
      fewer,
      service,
      getSupplySnapshot(),
      {
        ...v4RateFor(fewer, service),
        options: { kind: "stay", nights: 2, roomTypeId: "premium" },
      },
      { now: second },
    );
    expect(rate?.pin?.request).toMatchObject({
      nights: 2,
      roomTypeId: "premium",
    });
    expect(rate?.pin?.result).toMatchObject({ status: "priced", total: 28600 });
  });

  it("keeps a saved revision until explicit refresh, including when proposal inputs change", () => {
    const p = inV4(bali());
    const service = stay(p);
    saveRateCard({ ...getRateCard("rc-sem-resort")!, markupPercent: 25 });
    const restored = inV4(JSON.parse(JSON.stringify(p)), second);
    expect(v4RateCardUpdated(restored, v4RateFor(restored, service)!)).toBe(
      true,
    );
    expect(v4RateFor(restored, service)?.pin).toMatchObject({
      revision: 1,
      pricedAt: first,
    });
    expect(lineAmount(restored, service)).toBe(43008);
    const moved = inV4({ ...restored, start: "2027-01-19" }, second);
    expect(v4RateFor(moved, service)?.pin).toMatchObject({
      revision: 1,
      request: { date: "2027-01-19" },
    });
    expect(lineAmount(moved, service)).toBe(43008);
    const refreshed = resolveV4Rate(
      moved,
      service,
      getSupplySnapshot(),
      v4RateFor(moved, service),
      { refresh: true, now: second },
    );
    expect(refreshed?.pin).toMatchObject({
      revision: 2,
      result: { sellEstimate: 48000 },
      pricedAt: second,
    });
    expect(v4RateCardUpdated(moved, refreshed!)).toBe(false);
  });

  it("uses a previously stored exact card link and re-quotes a moved service", () => {
    const p = bali();
    const original = stay(p);
    const linked = {
      ...original,
      inventoryItemId: undefined,
      vendorId: "rate-card:rc-sem-resort",
    };
    const row = inV4({
      ...p,
      ...editLService(p, linked, p.days[1].id, 0, "chronological"),
    });
    expect(v4RateFor(row, linked)).toMatchObject({
      cardLinkId: "rc-sem-resort",
      pin: {
        cardId: "rc-sem-resort",
        request: { date: "2027-01-18", nights: 3 },
      },
    });
    expect(rateState(row, linked)).toBe("Priced");
    expect(lineAmount(row, linked)).toBe(43008);
  });

  it("offers a supply-only visa and quotes the saved party after eligibility inputs are set", () => {
    const supply = getSupplySnapshot();
    const p = bali();
    const offering = supplyOfferings(supply).find(
      ({ inventoryItemId }) => inventoryItemId === "indonesia-evoa",
    )!;
    const draft = inV4({
      ...p,
      ...addInventoryLine(p, offering, p.days[0].id),
    });
    const visa = lines(draft).find(({ type }) => type === "Visa")!;
    const before = v4RateFor(draft, visa);
    expect(before?.mode).not.toBe("manual");
    expect(rateState(draft, visa)).toBe("Unpriced");
    const rated = resolveV4Rate(draft, visa, supply, {
      ...before,
      options: {
        kind: "visa",
        nationality: "India",
        applicationCountry: "India",
        processing: "standard",
      },
    });
    expect(rated?.pin?.result).toMatchObject({
      status: "priced",
      subtotal: 15000,
      total: 15612,
      sellEstimate: 17485,
    });
  });

  it("finds another applicable card by date and excludes uncovered or incomplete services", () => {
    const p = inV4(bali());
    const service = stay(p);
    const card = getRateCard("rc-sem-resort")!;
    saveRateCard({
      ...card,
      id: "sem-resort-2728",
      code: "SEM-2728",
      revision: undefined,
      validFrom: "2027-04-01",
      validTo: "2028-03-31",
      yearLabel: "2027–28",
    });
    const next = inV4({ ...p, start: "2027-04-17" }, second);
    expect(v4RateFor(next, service)?.pin?.cardId).toBe("sem-resort-2728");
    expect(rateState(next, service)).toBe("Unpriced"); // The copied tariff contains no season for April.
    expect(v4RateFor(next, service)?.pin?.result.blockers[0]).toMatch(
      /season|price/i,
    );
    expect(lineAmount(next, service)).toBe(0);
    const missing = inV4({ ...p, start: "2028-08-17" }, second);
    expect(v4RateFor(missing, service)?.blocker).toBe(
      "No rate card covers 17 Aug 2028.",
    );
    expect(rateState(missing, service)).toBe("Unpriced");
    expect(supplierCostFor(missing, service)).toBe(0);
    expect(quoteFor(missing)).toMatchObject({
      complete: false,
      base: lineAmount(
        missing,
        lines(missing).find((s) => s.type === "Flight")!,
      ),
    });
  });

  it("keeps an existing manual costing until the switch back to the card", () => {
    const p = inV4(bali());
    const service = stay(p);
    const manual = applySelection(p, service, {
      ...details(p).selections[service.id],
      manual: {
        supplier: "Private manual supplier",
        supplierNet: 1000,
        taxPercent: 10,
        selling: 1200,
        reference: "override",
        validUntil: "2028-01-01",
        confirmed: true,
      },
    });
    const changed = inV4({ ...p, ...manual, start: "2027-01-19" }, second);
    expect(v4RateFor(changed, service)?.mode).toBe("manual");
    expect(lineAmount(changed, service)).toBe(1200);
    expect(supplierCostFor(changed, service)).toBe(1100);
    const switched = inV4(
      {
        ...changed,
        operations: {
          ...operations(changed),
          rateQuotes: {
            ...operations(changed).rateQuotes,
            [service.id]: { ...v4RateFor(changed, service), mode: "card" },
          },
        },
      },
      second,
    );
    expect(lineAmount(switched, service)).toBe(43008);
  });

  it("offers a newly created CRM supplier without a legacy inventory ID", () => {
    const supply = getSupplySnapshot();
    const template = getRateCard("rc-sem-resort")!;
    const supplier = {
      ...supply.suppliers.find(({ id }) => id === template.supplierId)!,
      id: "new-resort", name: "New CRM resort", inventoryItemIds: [],
    };
    const card = { ...template, id: "rc-new-resort", supplierId: supplier.id };
    const current = { ...supply, suppliers: [...supply.suppliers, supplier], rateCards: [...supply.rateCards, card] };
    const offering = supplyOfferings(current).find(({ title }) => title === supplier.name)!;
    const draft = initialOperationalProposal();
    const withStay = { ...draft, ...addInventoryLine(draft, offering, draft.days[0].id) };
    const p = activateV4Rates(reconcileV4Rates(withStay, current, first), current);
    const service = p.days[0].services[0];
    expect(v4RateFor(p, service)?.pin?.cardId).toBe(card.id);
    expect(lineAmount(p, service)).toBe(43008);
  });

  it("shows the accommodation price for the saved rooms and keeps the selected vendor when added", () => {
    const all = getSupplySnapshot();
    const card = getRateCard("rc-sem-resort")!;
    const vendorId = "ubud-nature-hospitality";
    const secondVendorCard = { ...card, id: "rc-alternative-seminyak", vendorId, markupPercent: 25 };
    const supply = { ...all, rateCards: [...all.rateCards, secondVendorCard] };
    const offering = supplyOfferings(supply).find((service) =>
      service.inventoryItemId === "sem-resort" && service.vendorId === vendorId,
    )!;
    const proposal = initialOperationalProposal();
    const dayId = proposal.days[0].id;
    const inventory = readInventory();
    const quote = quoteVendorOffering({ proposal, supply, dayId }, offering, inventory);

    expect(quote).toMatchObject({
      starRating: 4, location: "Seminyak", sellingPrice: 48000, option: "Deluxe",
      request: { kind: "stay", nights: 3, rooms: 2, party: { adults: 3, children: [{ age: 8 }] } },
    });
    const added = { ...proposal, ...addInventoryLine(proposal, offering, dayId, { inventory, preserveVendor: true }) };
    const priced = activateV4Rates(reconcileV4Rates(added, supply, first), supply);
    expect(priced.days[0].services[0].vendorId).toBe(vendorId);
    expect(lineAmount(priced, priced.days[0].services[0])).toBe(quote.sellingPrice);

    const outsideValidity = quoteVendorOffering(
      { proposal: { ...proposal, start: "2028-08-17" }, supply, dayId }, offering, inventory,
    );
    expect(outsideValidity).toMatchObject({ sellingPrice: null, reason: "No saved price for 17 Aug 2028." });
  });

  it("explains which accommodation room is over capacity and prices it after reassignment", () => {
    const proposal = initialOperationalProposal();
    const { travellers, rooms } = details(proposal);
    const crowded = {
      ...proposal,
      ...partyPatch(proposal, travellers, [{
        ...rooms[0], travellerIds: travellers.map(({ id }) => id),
      }]),
    };
    const supply = getSupplySnapshot();
    const offering = supplyOfferings(supply).find(({ inventoryItemId }) => inventoryItemId === "sem-resort")!;
    const dayId = proposal.days[0].id;
    const inventory = readInventory();
    const blocked = quoteVendorOffering({ proposal: crowded, supply, dayId }, offering, inventory);
    expect(blocked).toMatchObject({
      sellingPrice: null,
      needsRoomReview: true,
      reason: expect.stringMatching(/Room 1 has 4 guests\. .*allows up to 3 per room\./),
    });

    const child = travellers.find(({ category }) => category === "Child")!;
    const noExtraBed = {
      ...crowded,
      ...partyPatch(crowded, travellers, [{
        ...details(crowded).rooms[0],
        childBeds: { [child.id]: "Without bed" },
      }]),
    };
    expect(quoteVendorOffering({ proposal: noExtraBed, supply, dayId }, offering, inventory))
      .toMatchObject({
        request: { roomAllocations: [{ children: [{ age: 8, bed: "no-bed" }] }] },
        sellingPrice: null,
        needsRoomReview: true,
        reason: blocked.reason,
      });

    const largerRooms = {
      ...supply,
      rateCards: supply.rateCards.map((card) => card.kind === "stay" && card.id === "rc-sem-resort"
        ? { ...card, pricing: { ...card.pricing, roomTypes: card.pricing.roomTypes.map((room) => ({ ...room, maxOccupancy: 4 })) } }
        : card),
    };
    expect(quoteVendorOffering({ proposal: crowded, supply: largerRooms, dayId }, offering, inventory))
      .toMatchObject({
        sellingPrice: null,
        needsRoomReview: true,
        reason: expect.stringMatching(/Room 1 needs 2 extra beds\. .*allows up to 1\./),
      });

    const fixed = { ...crowded, ...partyPatch(crowded, travellers, rooms) };
    expect(quoteVendorOffering({ proposal: fixed, supply, dayId }, offering, inventory)).toMatchObject({
      sellingPrice: 43008,
      needsRoomReview: false,
    });
  });

  it("prices a manual meal from its saved customer and supplier amounts", () => {
    const draft = initialOperationalProposal();
    const meal = { ...stay(bali()), id: "meal", inventoryItemId: undefined, type: "Meal", title: "Family dinner" };
    const added = { ...draft, ...addInventoryLine(draft, meal, draft.days[0].id) };
    const service = added.days[0].services[0];
    const selection = details(added).selections[service.id];
    const p = inV4({ ...added, ...applySelection(added, service, {
      ...selection,
      manual: { supplierNet: 4000, selling: 5000, taxPercent: 5, reference: "Kitchen quote", validUntil: "2027-02-01", confirmed: true, supplier: "Internal kitchen" },
    }) });
    expect(lineAmount(p, service)).toBe(5000);
    expect(supplierCostFor(p, service)).toBe(4200);
    expect(JSON.stringify(customerDocument(p))).not.toMatch(/Internal kitchen|Kitchen quote/);
  });

  it("automatically prices required charges and waits for a selected on-request activity extra", () => {
    const card = getRateCard("rc-culture-uluwatu")!;
    if (card.kind !== "activity") throw new Error("Expected activity");
    card.pricing.options[0].extras = [
      { id: "entry", name: "Entry fee", amount: 100, unit: "group", required: true },
      { id: "meal", name: "Packed dinner", amount: 500, unit: "group", onRequest: true },
    ];
    saveRateCard(card);
    const p = inV4(bali());
    const service = lines(p).find(({ inventoryItemId }) => inventoryItemId === "culture-uluwatu")!;
    const before = v4RateFor(p, service)!;
    const selected = { ...before, options: { kind: "activity" as const, extras: { meal: 1 } } };
    const pending = resolveV4Rate(p, service, getSupplySnapshot(), selected);
    const confirmed = resolveV4Rate(p, service, getSupplySnapshot(), {
      ...selected, options: { ...selected.options, confirmedOptions: ["meal"] },
    });
    expect(before.pin?.result.lines.map(({ label }) => label)).toContain("Entry fee");
    expect(before.pin?.result.lines.map(({ label }) => label)).not.toContain("Packed dinner");
    expect(pending?.pin?.result.status).toBe("on-request");
    expect(confirmed?.pin?.result.total).toBe((before.pin?.result.total ?? 0) + 500);
  });

  it("prices selected rooms separately for same-night stays and accepts a room type per room", () => {
    const draft = bali();
    const hotel = stay(draft);
    const supply = getSupplySnapshot();
    const { rooms } = details(draft);
    const familyRoom = resolveV4Rate(draft, hotel, supply, {
      options: { kind: "stay", roomIds: [rooms[0].id], roomTypesById: { [rooms[0].id]: "premium" } },
    });
    const secondRoom = resolveV4Rate(draft, hotel, supply, {
      options: { kind: "stay", roomIds: [rooms[1].id] },
    });
    expect(familyRoom?.pin?.request).toMatchObject({
      rooms: 1, party: { adults: 2, children: [{ age: 8 }] },
      roomAllocations: [{ roomTypeId: "premium", children: [{ age: 8, bed: "extra-bed" }] }],
    });
    expect(secondRoom?.pin?.request).toMatchObject({ rooms: 1, party: { adults: 1, children: [] } });
    expect(familyRoom?.pin?.result.status).toBe("priced");
    expect(secondRoom?.pin?.result.status).toBe("priced");
  });

  it("does not activate V4 pins in V3 and keeps internal details out of the customer document and export markup", () => {
    const original = bali();
    saveRateCard({
      ...getRateCard("rc-sem-resort")!,
      name: "Internal Tariff Title 2026–27",
    });
    stay(original).internalNote = "Confidential procurement comment";
    stay(original).travellerFeedback = {
      score: 4.8, count: 10, source: "Guest feedback",
      reviews: [{ id: "guest-1", author: "A. K.", score: 5, comment: "A quiet room and a good breakfast." }],
    };
    original.travellerPhotos = [
      { src: "/proposal-media/stay.jpg", caption: "A guest photograph" },
      { src: "/proposal-media/coast.jpg", caption: "Demonstration photograph", sample: true },
    ];
    const p = inV4(original);
    const raw = JSON.parse(JSON.stringify(p)) as OperationalProposal;
    expect(quoteFor(raw)).toEqual(quoteFor(original));
    const document = customerDocument(p);
    expect(document.travellerPhotos).toEqual([{ src: "/proposal-media/stay.jpg", caption: "A guest photograph" }]);
    const printed = renderToStaticMarkup(
      <ReferencePresentation p={document} compact readOnly />,
    );
    const exported = renderToStaticMarkup(
      <OperationsDocument p={document} compact />,
    );
    const previews = customerPreviewLayouts.map(({ value }) => renderToStaticMarkup(
      <CustomerProposalPreview proposal={document} layout={value} complete={false} />,
    ));
    for (const contents of previews) expect(contents).toContain("Your planner is finalising the price.");
    for (const { value } of customerPreviewLayouts) {
      const priced = renderToStaticMarkup(<CustomerProposalPreview proposal={{
        ...document, customerQuote: { itinerary: 80000, tax: 2400, total: 82400 },
      }} layout={value} complete />);
      expect(priced).toContain("₹82,400");
      expect(priced).not.toContain("Your planner is finalising the price.");
    }
    for (const contents of [JSON.stringify(document), printed, exported, ...previews]) {
      expect(contents).not.toMatch(
        /rc-sem-resort|rate.?card|Internal Tariff Title|Confidential procurement comment|Bali Family Stays|Bali Private Transport|supplier cost|markup|38,400/i,
      );
    }
    expect(
      document.days[0].services.find(({ id }) => id === stay(p).id),
    ).toMatchObject({
      price: 43008,
      customerStay: { roomType: "Deluxe", rooms: 2 },
      travellerFeedback: { score: 4.8, count: 10, source: "Guest feedback" },
    });
    expect(document.quotedPrice).toBeUndefined();
    expect(document.priceBreakdown?.status).toBe("pending");
  });
});
