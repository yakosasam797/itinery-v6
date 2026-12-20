import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  applyBaliPlan,
  initialOperationalProposal,
} from "../site/src/proposal/l-model";
import {
  defaultTaxFor,
  duplicateForNextYear,
  getRateCard,
  getRateCardRevision,
  getSupplier,
  getVendor,
  gstProfiles,
  hotelGstRate,
  listLinks,
  listRateCards,
  listVendors,
  quoteActivity,
  quoteService,
  quoteStay,
  quoteTransport,
  quoteVisa,
  rateCardStatus,
  requestFromProposal,
  resetSupply,
  saveLink,
  saveRateCard,
  saveSupplier,
  saveVendor,
  seedSupply,
  subscribeSupply,
  supplyStorageKey,
  useSupply,
  type ActivityRequest,
  type RateCardFor,
  type StayRequest,
  type SupplyKind,
  type TransportRequest,
  type VisaRequest,
} from "../site/src/supply";

const seeded = seedSupply();
function card<K extends SupplyKind>(id: string, kind: K): RateCardFor<K> {
  const found = seeded.rateCards.find(
    (row): row is RateCardFor<K> => row.id === id && row.kind === kind,
  );
  if (!found) throw new Error("Missing fixture " + id);
  return structuredClone(found);
}

const family = { adults: 2, children: [{ age: 8 }], infants: 0 };
const couple = { ...family, children: [] };
const lakeRequest: StayRequest = {
  kind: "stay",
  date: "2026-10-12",
  currency: "INR",
  nights: 3,
  rooms: 1,
  roomTypeId: "garden-view",
  mealPlanId: "CP",
  party: family,
};
const localRequest: TransportRequest = {
  kind: "transport",
  date: "2026-10-12",
  currency: "INR",
  passengers: 2,
  bags: 2,
  vehicleId: "local-sedan",
  packageId: "full",
  km: 100,
  hours: 9,
};
const atlasRequest: VisaRequest = {
  kind: "visa",
  date: "2026-05-15",
  currency: "INR",
  party: couple,
  productId: "tourist-30",
  nationality: "Indian",
  applicationCountry: "India",
};

describe("stay pricing", () => {
  it("prices the verified Garden View shoulder stay at ₹24,300", () => {
    const result = quoteStay(card("rc-acc-2627", "stay"), lakeRequest);
    expect(result).toMatchObject({
      subtotal: 24300,
      total: 24300,
      sellEstimate: 27945,
      status: "priced",
      pinned: { cardId: "rc-acc-2627", revision: 1 },
    });
    expect(
      result.lines
        .filter((row) => row.taxScope === "room")
        .map(({ date, season }) => [date, season]),
    ).toEqual([
      ["2026-10-12", "Shoulder"],
      ["2026-10-13", "Shoulder"],
      ["2026-10-14", "Shoulder"],
    ]);
    expect(
      result.lines
        .filter((row) => row.taxScope === "guest")
        .map(({ amount }) => amount),
    ).toEqual([900, 900, 900]);
  });

  it("prices New Year's Eve, its mandatory gala and Saturday uplift at ₹38,800", () => {
    const result = quoteStay(card("rc-acc-2627", "stay"), {
      ...lakeRequest,
      date: "2026-12-31",
      party: couple,
    });
    expect(result).toMatchObject({
      subtotal: 38800,
      total: 38800,
      status: "priced",
    });
    expect(
      result.lines.find((row) => row.label === "New Year gala"),
    ).toMatchObject({ date: "2026-12-31", quantity: 2, amount: 9000 });
    expect(result.lines.find((row) => row.date === "2027-01-02")).toMatchObject(
      { amount: 11000 },
    );
  });

  it("enforces the dated minimum and the Christmas closure", () => {
    const lake = card("rc-acc-2627", "stay");
    const short = quoteStay(lake, {
      ...lakeRequest,
      date: "2026-12-31",
      nights: 2,
      party: couple,
    });
    expect(short).toMatchObject({ status: "unavailable", total: null });
    expect(short.blockers.join(" ")).toContain("3-night minimum");
    const closed = quoteStay(lake, {
      ...lakeRequest,
      date: "2026-12-24",
      party: couple,
    });
    expect(closed).toMatchObject({ status: "unavailable", total: null });
    expect(closed.blockers.join(" ")).toContain(
      "Resort closed on Christmas Day",
    );
    const checkoutOnly = quoteStay(lake, {
      ...lakeRequest,
      date: "2026-12-22",
      party: couple,
    });
    expect(checkoutOnly.status).toBe("priced");
  });

  it("uses the narrowest season and preserves unknown prices for the specific room-night", () => {
    const lake = card("rc-acc-2627", "stay");
    lake.pricing.seasons.push({
      id: "override",
      name: "Override",
      ranges: [{ from: "2026-10-13", to: "2026-10-13" }],
    });
    const missing = quoteStay(lake, { ...lakeRequest, party: couple });
    expect(missing).toMatchObject({
      subtotal: 14400,
      total: null,
      status: "incomplete",
    });
    expect(missing.blockers).toContain(
      "No Override price for Garden View · CP on 13 Oct.",
    );
    lake.pricing.seasons.push({
      id: "conflict",
      name: "Conflict",
      ranges: [{ from: "2026-10-13", to: "2026-10-13" }],
    });
    expect(quoteStay(lake, lakeRequest).blockers).toContain(
      "Conflicting dates for Override and Conflict.",
    );
    lake.pricing.seasons.pop();
    lake.pricing.seasons.push({
      id: "partial",
      name: "Partial",
      ranges: [{ from: "2026-09-30", to: "2026-10-03" }],
    });
    expect(quoteStay(lake, lakeRequest).blockers).toContain(
      "Conflicting dates for Low and Partial.",
    );
  });

  it("keeps known amounts visible for a request-only stay", () => {
    const lake = card("rc-acc-2627", "stay");
    lake.pricing.availability?.push({
      id: "request",
      from: "2026-10-12",
      to: "2026-10-12",
      treatment: "on-request",
      reason: "Contact property",
    });
    expect(quoteStay(lake, lakeRequest)).toMatchObject({
      status: "on-request",
      total: null,
      subtotal: 24300,
      warnings: ["12 Oct · Contact property"],
    });
  });

  it("chooses 5% and 18% by actual room-night rather than the stay total", () => {
    const lake = card("rc-acc-2627", "stay");
    lake.tax = defaultTaxFor("stay");
    lake.pricing.prices["garden-view"].CP.shoulder = 7500;
    lake.pricing.prices["sea-view"].CP.shoulder = 7501;
    const result = quoteStay(lake, {
      ...lakeRequest,
      nights: 1,
      rooms: 2,
      party: couple,
      roomAllocations: [
        { adults: 1, children: [], infants: 0, roomTypeId: "garden-view" },
        { adults: 1, children: [], infants: 0, roomTypeId: "sea-view" },
      ],
    });
    expect(result.total).toBe(16726);
    expect(
      result.taxRows.map(({ ratePercent, amount }) => [ratePercent, amount]),
    ).toEqual([
      [5, 375],
      [18, 1350],
    ]);
    expect(hotelGstRate(1000)).toBe(5);
  });

  it("requires net evidence for an inclusive tariff between slab equivalents", () => {
    const lake = card("rc-acc-2627", "stay");
    lake.pricing.prices["garden-view"].CP.shoulder = 8000;
    const request = { ...lakeRequest, party: couple, nights: 1 };
    expect(quoteStay(lake, request).taxRows[0].ratePercent).toBeNull();
    lake.tax = {
      mode: "inclusive",
      scopes: { room: { mode: "inclusive", ratePercent: 18 } },
    };
    expect(quoteStay(lake, request).taxRows[0]).toMatchObject({
      ratePercent: 18,
      amount: 1220,
      added: 0,
    });
  });
});

describe("transport pricing", () => {
  it("prices the Kochi package and keeps toll and parking at actuals", () => {
    const local = card("rc-local-cabs", "transport");
    const result = quoteTransport(local, localRequest);
    expect(result).toMatchObject({
      subtotal: 3700,
      total: null,
      status: "incomplete",
    });
    expect(
      result.lines
        .filter((row) => row.treatment === "actual")
        .map(({ label, amount }) => [label, amount]),
    ).toEqual([
      ["Toll", null],
      ["Parking", null],
    ]);
    expect(
      result.lines
        .filter((row) => row.taxScope === "fare")
        .map(({ amount }) => amount),
    ).toEqual([3000, 400, 300]);
    const confirmed = quoteTransport(local, {
      ...localRequest,
      actualCharges: { toll: 50, parking: 100 },
    });
    expect(confirmed).toMatchObject({
      subtotal: 3850,
      total: 3850,
      status: "priced",
    });
  });

  it("uses a pooled 750 km minimum and ₹18,000 known outstation cost", () => {
    const road = card("rc-road-trips", "transport");
    const trip: TransportRequest = {
      ...localRequest,
      vehicleId: "road-van",
      billableDays: 3,
      km: 650,
      dailyUsage: [{ km: 400 }, { km: 150 }, { km: 100 }],
    };
    expect(quoteTransport(road, trip)).toMatchObject({
      subtotal: 18000,
      status: "incomplete",
    });
    if (road.pricing.method !== "outstation-km")
      throw new Error("Unexpected tariff");
    road.pricing.minimumRule = "daily";
    expect(quoteTransport(road, trip).subtotal).toBe(21300);
  });

  it("applies 5% default and the 18% alternative, with a directional midnight pickup fee", () => {
    const city = card("rc-cityride-fixed", "transport");
    city.tax = defaultTaxFor("transport");
    const pickup = {
      ...localRequest,
      vehicleId: "city-sedan",
      from: "Kochi Airport",
      to: "Kochi Hotel",
      pickupTime: "05:59",
    };
    expect(quoteTransport(city, pickup)).toMatchObject({
      subtotal: 2000,
      total: 2100,
      status: "priced",
    });
    expect(quoteTransport(city, { ...pickup, pickupTime: "06:00" }).total).toBe(
      1575,
    );
    expect(
      quoteTransport(city, { ...pickup, routeId: "route-return" }).total,
    ).toBeNull();
    city.tax = gstProfiles.motorTransportWithItc;
    expect(quoteTransport(city, pickup).total).toBe(2360);
  });

  it("prices unpooled daily usage and keeps customer-paid charges outside the supplier total", () => {
    const coast = card("rc-south-coast", "transport");
    coast.pricing.charges = [
      {
        id: "toll",
        name: "Toll",
        unit: "hire",
        treatment: "actual",
        paidBy: "customer",
        amount: null,
      },
    ];
    delete coast.pricing.requiredChargeNames;
    const result = quoteTransport(coast, {
      ...localRequest,
      vehicleId: "coast-van",
      billableDays: 2,
      km: 400,
      hours: 20,
      dailyUsage: [
        { km: 240, hours: 11 },
        { km: 160, hours: 9 },
      ],
      actualCharges: { toll: 350 },
    });
    expect(result).toMatchObject({
      total: 21700,
      subtotal: 21700,
      status: "priced",
    });
    expect(result.lines.find((row) => row.label === "Toll")).toMatchObject({
      amount: 350,
      paidBy: "customer",
    });
  });

  it("rounds outstation duty to 24-hour periods while checking every occupied date", () => {
    const road = card("rc-road-trips", "transport");
    road.pricing.billableDayMethod = "24-hour";
    const trip: TransportRequest = {
      ...localRequest,
      vehicleId: "road-van",
      km: 150,
      endDate: "2026-10-13",
      pickupTime: "21:00",
      dropTime: "14:00",
    };
    expect(quoteTransport(road, trip).subtotal).toBe(6000);
    expect(
      quoteTransport(road, {
        ...trip,
        date: "2027-03-31",
        endDate: "2027-04-01",
      }).status,
    ).toBe("unavailable");
  });
});

describe("activity and visa pricing", () => {
  it("prices age categories, private group bands and per-session units", () => {
    const base: ActivityRequest = {
      kind: "activity",
      currency: "INR",
      date: "2026-10-12",
      optionId: "trek-shared",
      party: family,
    };
    const trek = card("rc-act-trek-trail", "activity");
    expect(quoteActivity(trek, base)).toMatchObject({
      subtotal: 4700,
      total: 5546,
      status: "priced",
    });
    expect(
      quoteActivity(trek, { ...base, optionId: "trek-private" }).subtotal,
    ).toBe(9800);
    const kayak = card("rc-act-kayak-trail", "activity");
    expect(
      quoteActivity(kayak, {
        ...base,
        optionId: "kayak-rental",
        rateId: "kayak-tandem",
        units: 2,
      }).subtotal,
    ).toBe(7200);
    expect(
      quoteActivity(kayak, {
        ...base,
        optionId: "kayak-rental",
        rateId: "kayak-tandem",
      }).status,
    ).toBe("incomplete");
  });

  it("applies a minimum and adds the selected activity extras", () => {
    const trek = card("rc-act-trek-trail", "activity");
    trek.pricing.options[0].minParticipants = 4;
    trek.pricing.options[0].minCharge = 5200;
    trek.pricing.options[0].extras = [
      { id: "kit", name: "Kit", amount: 100, unit: "person" },
    ];
    const result = quoteActivity(trek, {
      kind: "activity",
      currency: "INR",
      date: "2026-10-12",
      optionId: "trek-shared",
      party: family,
      extras: { kit: 1 },
    });
    expect(result.subtotal).toBe(5500);
    expect(result.lines).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          label: "Minimum charge adjustment",
          amount: 500,
        }),
        expect.objectContaining({ label: "Kit", amount: 300 }),
      ]),
    );
  });

  it("prices two Atlas tourist-30 applicants at ₹16,800 plus GST on service fees", () => {
    const result = quoteVisa(card("rc-visa-uae", "visa"), atlasRequest);
    expect(result).toMatchObject({
      subtotal: 16800,
      total: 17700,
      status: "priced",
    });
    expect(result.taxRows.filter((row) => row.amount)).toEqual([
      expect.objectContaining({
        label: "Vendor service fee",
        amount: 900,
        ratePercent: 18,
      }),
    ]);
  });

  it("adds ₹9,000 for express with supplier confirmation and blocks missing biometrics", () => {
    const atlas = card("rc-visa-uae", "visa");
    const express = { ...atlasRequest, processing: "express" as const };
    expect(quoteVisa(atlas, express)).toMatchObject({
      subtotal: 25800,
      total: null,
      status: "on-request",
    });
    expect(
      quoteVisa(atlas, { ...express, expressConfirmed: true }),
    ).toMatchObject({ subtotal: 25800, total: 28320 });
    const missing = quoteVisa(atlas, {
      ...atlasRequest,
      date: "2026-08-01",
      productId: "tourist-90",
      party: { ...couple, adults: 1 },
    });
    expect(missing).toMatchObject({
      subtotal: 13300,
      total: null,
      status: "incomplete",
    });
    expect(missing.blockers.join(" ")).toContain("biometrics");
  });

  it("checks fee periods, eligibility and card validity independently", () => {
    const atlas = card("rc-visa-uae", "visa");
    expect(
      quoteVisa(atlas, { ...atlasRequest, date: "2026-09-30" }).subtotal,
    ).toBe(17600);
    expect(
      quoteVisa(atlas, { ...atlasRequest, date: "2026-10-01" }).status,
    ).toBe("unavailable");
    expect(
      quoteVisa(atlas, { ...atlasRequest, nationality: "British" }).status,
    ).toBe("incomplete");
    atlas.pricing.products[0].periods[0].fees[0].amount = {
      adult: 3200,
      child: 2200,
      all: 1000,
    };
    const split = quoteVisa(atlas, {
      ...atlasRequest,
      party: { adults: 1, children: [{ age: 7 }], infants: 1 },
    });
    expect(
      split.lines
        .filter((line) => line.role === "government")
        .map((line) => line.amount),
    ).toEqual([3200, 2200, 1000]);
  });
});

describe("proposal adapter", () => {
  it("prices the Bali Seminyak stay in Deluxe CP at ₹38,400", () => {
    const proposal = applyBaliPlan(initialOperationalProposal());
    const stay = proposal.days[0].services.find(
      (row) => row.inventoryItemId === "sem-resort",
    )!;
    const seminyak = card("rc-sem-resort", "stay");
    const request = requestFromProposal(proposal, stay, seminyak, {
      roomTypeId: "deluxe",
      mealPlanId: "CP",
    });
    expect(request).toMatchObject({
      date: "2027-01-17",
      nights: 3,
      rooms: 2,
      party: { adults: 3, children: [{ age: 8 }], infants: 0 },
    });
    expect(request.roomAllocations?.[0].children).toEqual([
      { age: 8, bed: "extra-bed" },
    ]);
    expect(quoteService(seminyak, request)).toMatchObject({
      subtotal: 38400,
      total: 38400,
      sellEstimate: 43008,
      status: "priced",
    });
  });

  it("prices the Bali sample except the seeded missing adult rate", () => {
    const proposal = applyBaliPlan(initialOperationalProposal());
    const supported = proposal.days
      .flatMap((day) => day.services)
      .filter((row) => row.type !== "Flight");
    expect(supported).toHaveLength(13);
    for (const service of supported) {
      const supplier = seeded.suppliers.find((row) =>
        row.inventoryItemIds.includes(service.inventoryItemId!),
      );
      const rate = seeded.rateCards.find(
        (row) => row.supplierId === supplier?.id,
      );
      expect(rate?.id, service.title).toBeDefined();
      const result = quoteService(
        rate!,
        requestFromProposal(proposal, service, rate!),
      );
      if (service.inventoryItemId === "family-butterfly") {
        expect(result.blockers).toEqual(["Missing or invalid price for Family entry · adult."]);
        expect(result.sellEstimate).toBeNull();
      } else {
        expect(result.blockers, service.title).toEqual([]);
        expect(result.status, service.title).toBe("priced");
      }
    }
  });

  it("blocks cross-currency pricing and a mismatched pricing family", () => {
    const lake = card("rc-acc-2627", "stay");
    expect(
      quoteService(lake, { ...lakeRequest, currency: "USD" }),
    ).toMatchObject({
      status: "incomplete",
      subtotal: 0,
      total: null,
      blockers: ["Rate card currency INR differs from proposal currency USD."],
    });
    expect(quoteService(lake, localRequest).status).toBe("incomplete");
  });
});

describe("supply storage and revisions", () => {
  beforeEach(() => {
    localStorage.clear();
    resetSupply();
  });

  it("duplicates with dates shifted, source lineage and unchanged amounts", () => {
    const original = getRateCard("rc-acc-2627")!;
    const copy = duplicateForNextYear(original.id, {
      who: "Yakshit",
      when: "2026-11-23T12:00:00Z",
    });
    expect(copy).toMatchObject({
      kind: "stay",
      validFrom: "2027-04-01",
      validTo: "2028-03-31",
      yearLabel: "2027–28",
      revision: 1,
      draft: true,
      source: { confirmed: false },
      clonedFrom: { cardId: original.id, revision: 1 },
    });
    if (copy.kind !== "stay" || original.kind !== "stay")
      throw new Error("Expected stay fixture");
    expect(copy.pricing.seasons[2].ranges).toEqual([
      { from: "2027-04-01", to: "2027-04-14" },
      { from: "2027-12-20", to: "2028-03-31" },
    ]);
    expect(copy.pricing.supplements[1].ranges).toEqual([
      { from: "2027-12-31", to: "2027-12-31" },
    ]);
    expect(copy.pricing.minimumNights[0]).toMatchObject({
      from: "2027-12-20",
      to: "2028-01-02",
    });
    expect(copy.pricing.availability?.[0]).toMatchObject({
      from: "2027-12-25",
      to: "2027-12-25",
    });
    expect(copy.pricing.prices).toEqual(original.pricing.prices);
    expect(duplicateForNextYear(original.id).id).toBe(copy.id);
    const visa = duplicateForNextYear("rc-visa-uae");
    expect(
      visa.kind === "visa" &&
        visa.pricing.products[0].periods[0].ranges[0].from,
    ).toBe("2027-04-01");
    expect(quoteStay(copy, { ...lakeRequest, date: "2027-10-12" }).status).toBe(
      "on-request",
    );
  });

  it("appends every save, preserves snapshots and rejects stale edits", () => {
    const original = getRateCard("rc-acc-2627")!;
    const updated = saveRateCard(
      { ...original, notes: "Updated conditions" },
      { who: "Yakshit", when: "2026-11-23T12:00:00Z" },
    );
    const previous = getRateCardRevision(original.id, original.revision)!;
    expect(updated.revision).toBe(2);
    expect(updated.history[1]).toMatchObject({
      who: "Yakshit",
      changedFields: ["notes"],
      previousSnapshot: { notes: original.notes },
    });
    expect(previous).toEqual(original);
    previous.notes = "Changed outside the store";
    expect(getRateCardRevision(original.id, 1)?.notes).toBe(original.notes);
    expect(() => saveRateCard(original)).toThrow(/changed/);
    expect(saveRateCard(updated).history[2]).toMatchObject({
      revision: 3,
      changedFields: [],
    });
    expect(
      JSON.parse(localStorage.getItem(supplyStorageKey)!).rateCards.find(
        (row: { id: string }) => row.id === original.id,
      ).revision,
    ).toBe(3);
  });

  it("validates storage, relations and monetary data before accepting saves", () => {
    expect(listVendors()).toHaveLength(15);
    expect(listRateCards()).toHaveLength(25);
    const card = getRateCard("rc-acc-2627")!;
    expect(() => saveRateCard({ ...card, markupPercent: -1 })).toThrow(
      /fields/,
    );
    expect(() => saveRateCard({ ...card, validFrom: "2027-02-30" })).toThrow(
      /dates/,
    );
    expect(() =>
      saveLink({
        id: "bad-link",
        vendorId: "absent",
        supplierId: "sem-resort",
      }),
    ).toThrow(/matching/);
    saveVendor({ ...getVendor("exhosp")!, name: "Revised vendor" });
    saveSupplier({
      ...getSupplier("example-hill")!,
      description: "Updated hill retreat",
    });
    saveLink({
      id: "exhosp:sem-resort",
      vendorId: "exhosp",
      supplierId: "sem-resort",
    });
    expect(listLinks({ vendorId: "exhosp" })).toHaveLength(3);
    expect(getSupplier("example-hill")?.description).toBe(
      "Updated hill retreat",
    );
    expect(getVendor("exhosp")?.name).toBe("Revised vendor");
    localStorage.setItem(supplyStorageKey, '{"vendors":[{}]}');
    expect(getVendor("exhosp")?.name).toBe("Example Hospitality");
  });

  it("preserves changes in memory if localStorage is blocked", () => {
    const get = vi
      .spyOn(Storage.prototype, "getItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    const set = vi
      .spyOn(Storage.prototype, "setItem")
      .mockImplementation(() => {
        throw new Error("blocked");
      });
    try {
      resetSupply();
      const original = getRateCard("rc-acc-2627")!;
      const updated = saveRateCard({ ...original, notes: "In memory" });
      expect(getRateCard(original.id)).toEqual(updated);
    } finally {
      get.mockRestore();
      set.mockRestore();
    }
  });

  it("notifies the store and React consumers on saves and storage events", () => {
    const notified = vi.fn();
    const unsubscribe = subscribeSupply(notified);
    const { result, unmount } = renderHook(useSupply);
    try {
      const example = getVendor("exhosp")!;
      act(() => {
        saveVendor({ ...example, name: "Local update" });
      });
      expect(notified).toHaveBeenCalledTimes(1);
      expect(
        result.current.vendors.find((row) => row.id === example.id)?.name,
      ).toBe("Local update");
      const external = seedSupply();
      external.vendors.find((row) => row.id === example.id)!.name =
        "External update";
      act(() => {
        const newValue = JSON.stringify(external);
        localStorage.setItem(supplyStorageKey, newValue);
        window.dispatchEvent(
          new StorageEvent("storage", { key: supplyStorageKey, newValue }),
        );
      });
      expect(notified).toHaveBeenCalledTimes(2);
      expect(
        result.current.vendors.find((row) => row.id === example.id)?.name,
      ).toBe("External update");
    } finally {
      unsubscribe();
      unmount();
    }
  });

  it("derives date status separately from missing required prices", () => {
    const atlas = card("rc-visa-uae", "visa");
    expect(rateCardStatus(atlas, "2026-03-31")).toEqual({
      status: "Upcoming",
      incomplete: true,
    });
    expect(rateCardStatus(atlas, "2026-04-01")).toEqual({
      status: "Active",
      incomplete: true,
    });
    expect(rateCardStatus(atlas, "2026-10-01")).toEqual({
      status: "Expired",
      incomplete: true,
    });
    expect(rateCardStatus(card("rc-acc-2627", "stay"), "2026-10-01")).toEqual({
      status: "Active",
      incomplete: false,
    });
  });
});
