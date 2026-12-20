import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { withExampleRoomsE } from "../customer/example-rooms-e";
import { customerTemplateExamples } from "../example-journey-atlas";
import { createDraftBooking, customerTierDocument, freeze, loadOperations, operations, operationsStorageKey, withVersionResponse } from "../l-model";
import { isOperationalProposal, newOperationalProposal } from "../operations-model";
import { daysForTier } from "../v4b/tiers-model";
import { roomPlanOf } from "../v4e/rooms-model";
import { commercialSummary, setCommercialManual, setCommercialPrice } from "../v4o/commercial";
import { detailedSelling, detailedSellingContext, setDetailedSelling } from "../v4p/detailed";
import { applyStayRoomPlan } from "../v4p/stay-rooms";
import { isRExample, rRajasthanProposal, updateRDemoDraft, withRDemoVersions } from "../v4r/demo";
import { priceDraftForTest } from "../v4r/quote-test-fixture";
import { isQExample, qRajasthanProposal } from "./demo";
import { qRajasthanHotels } from "./hotels";

beforeEach(() => {
  vi.stubGlobal("location", { search: "?version=ab" });
  vi.stubGlobal("localStorage", { getItem: () => null, setItem: vi.fn() });
  vi.stubGlobal("dispatchEvent", vi.fn());
});
afterEach(() => vi.unstubAllGlobals());

it("opens Rajasthan alongside saved proposals created without a query", () => {
  const existing = { ...newOperationalProposal(), title: "My saved draft" };
  expect(existing.queryId).toBeUndefined();
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify([existing]) });
  const { records } = loadOperations();

  expect(records).toContainEqual(existing);
  expect(records.filter(isQExample)).toHaveLength(1);
});

it("keeps an edited Rajasthan sample when reopening the preview", () => {
  const existing = { ...qRajasthanProposal(), title: "My edited Rajasthan trip" };
  vi.stubGlobal("localStorage", { getItem: () => JSON.stringify([existing]) });
  const { records } = loadOperations();

  expect(records.filter(isQExample)).toMatchObject([{ title: existing.title }]);
});

it("seeds R deterministically with the four-room request and no draft prices", () => {
  const q = qRajasthanProposal();
  vi.stubGlobal("location", { search: "?version=ac" });
  const r = rRajasthanProposal();
  expect(r).toEqual(rRajasthanProposal());
  expect(r).toMatchObject({ id: "v4r-rajasthan", route: q.route, tiers: q.tiers });
  expect(r.l?.rooms.map(({ travellerIds }) => travellerIds)).toEqual([
    ["edge-maya", "edge-rohan", "edge-tara"], ["edge-isha", "edge-kabir"], ["edge-arjun", "edge-neha"], ["edge-vikram", "edge-riya", "edge-ved"],
  ]);
  expect(r.l?.travellers.find(({ id }) => id === "edge-kabir")?.age).toBe(14);
  expect(commercialSummary(r, "comfort")).toMatchObject({ costed: 0, state: "not-priced", sellingTotal: null });
  expect(() => freeze(r)).toThrow(/need pricing/);
  const versions = operations(withRDemoVersions(r)).versions;
  expect(versions.map(({ number, response }) => [number, response?.status])).toEqual([
    [1, "Declined"], [2, "Changes requested"], [3, "Accepted"],
  ]);
  expect(versions.map(({ document }) => document.tiers?.map(({ id }) => id))).toEqual([
    ["comfort"], ["comfort", "premium"], ["comfort", "premium"],
  ]);
  expect(versions.map(({ document }) => document.tiers?.[0].payments.payers.length)).toEqual([1, 1, 2]);
  expect(versions[2].document.tiers?.[0].payments.payers[0].steps.at(-1)?.dueDate).toBe("2027-02-03");
  vi.stubGlobal("localStorage", { getItem: (key: string) => key === operationsStorageKey ? JSON.stringify([q]) : null });
  const { records } = loadOperations();
  expect(records.filter(isRExample)).toHaveLength(1);
  expect(operations(records.find(isRExample)!).versions).toEqual(versions);
  expect(records.some(isQExample)).toBe(false);
});

it("fills empty R demo history without changing the stored draft or existing versions", () => {
  vi.stubGlobal("location", { search: "?version=ac" });
  const draft = { ...rRajasthanProposal(), title: "My edited Rajasthan trip" };
  const saved = freeze(priceDraftForTest(draft));
  const existing = { ...draft, operations: { ...operations(draft), versions: [saved] } };
  const anotherDraft = newOperationalProposal();
  let stored = [draft, anotherDraft];
  vi.stubGlobal("localStorage", { getItem: (key: string) => key === operationsStorageKey ? JSON.stringify(stored) : null });
  const records = loadOperations().records;
  const migrated = records.find(isRExample)!;
  expect(migrated).toEqual({ ...draft, operations: { ...operations(draft), versions: operations(migrated).versions } });
  expect(operations(migrated).versions).toHaveLength(3);
  expect(records).toContainEqual(anotherDraft);
  stored = [migrated, anotherDraft];
  expect(loadOperations().records.find(isRExample)).toEqual(migrated);
  stored = [existing, anotherDraft];
  expect(loadOperations().records.find(isRExample)).toEqual(existing);
});

it("updates an older R demo while preserving edited requirements and saved history", () => {
  vi.stubGlobal("location", { search: "?version=ac" });
  const old = qRajasthanProposal();
  const previouslyOpened = { ...old, id: "v4r-rajasthan", title: "Our Rajasthan draft" };
  const version = operations(withRDemoVersions(previouslyOpened)).versions[0];
  const stored = { ...previouslyOpened, operations: { ...operations(previouslyOpened), versions: [version] } };
  const updated = updateRDemoDraft(stored);
  expect(updated.title).toBe(stored.title);
  expect(operations(updated).versions).toEqual([version]);
  expect(updated.l?.rooms).toEqual(rRajasthanProposal().l?.rooms);
  expect(commercialSummary(updated, "comfort")).toMatchObject({ costed: 0, sellingTotal: null });

  const edited = { ...stored, l: { ...stored.l!, rooms: stored.l!.rooms.slice().reverse() } };
  expect(updateRDemoDraft(edited).l?.rooms).toEqual(edited.l.rooms);
});

it("records real supplier quote details, treats expiry as unpriced, and leaves booking state separate", () => {
  vi.stubGlobal("location", { search: "?version=ac" });
  const draft = rRajasthanProposal();
  const option = "comfort";
  const id = "jaipur-stay";
  const quote = { supplier: "Samode Haveli reservations", amount: 90_000, currency: "INR", reference: "JP-42" };
  expect(() => setCommercialManual(draft, option, id, { ...quote, validUntil: "2099-02-29" })).toThrow(/valid quote expiry/);
  const expired = { ...draft, ...setCommercialManual(draft, option, id, { ...quote, validUntil: "2000-12-01" }) };
  expect(commercialSummary(expired, option).services.find(({ service }) => service.id === id)).toMatchObject({
    supplierCost: null, quoteExpired: true, manual: { reference: "JP-42", amount: 90_000, validUntil: "2000-12-01" },
  });
  const quoted = { ...expired, ...setCommercialManual(expired, option, id, { ...quote, validUntil: "2099-12-01" }) };
  expect(commercialSummary(quoted, option).services.find(({ service }) => service.id === id)?.supplierCost).toBe(90_000);
  expect(quoted.lBookings).toEqual(draft.lBookings);
});

it("uses agency costs and vendor quotes in the same option without creating a booking", () => {
  vi.stubGlobal("location", { search: "?version=ac" });
  const draft = rRajasthanProposal();
  const option = "comfort";
  const agency = { ...draft, ...setCommercialManual(draft, option, "jaipur-stay", {
    origin: "agency-data", supplier: "", amount: 60_000, currency: "INR", reference: "Agency contract 34",
  }) };
  const transfer = { origin: "vendor-quote" as const, supplier: "", amount: 15_000, currency: "INR" };
  expect(() => setCommercialManual(agency, option, "jaipur-pickup", transfer)).toThrow(/supplier.s name/i);
  const costed = { ...agency, ...setCommercialManual(agency, option, "jaipur-pickup", { ...transfer, supplier: "Jaipur operator" }) };
  const summary = commercialSummary(costed, option);
  expect(summary).toMatchObject({ supplierTotal: 75_000, costed: 2, sellingTotal: null });
  expect(summary.services.find(({ service }) => service.id === "jaipur-stay")?.manual).toMatchObject({
    origin: "agency-data", supplier: "Agency data", reference: "Agency contract 34",
  });
  expect(summary.services.find(({ service }) => service.id === "jaipur-pickup")?.manual?.origin).toBe("vendor-quote");
  expect(costed.lBookings).toEqual(draft.lBookings);
});

it("reloads a planned room with two teenagers and no adults", () => {
  const draft = newOperationalProposal();
  const teenagers = { id: "room-02", adults: 0, childAges: [13, 14], infants: 0, childBeds: "With bed" as const };
  const planned = { ...draft, operations: { ...operations(draft), rooms: [teenagers] } };
  expect(isOperationalProposal(JSON.parse(JSON.stringify(planned)))).toBe(true);
  expect(isOperationalProposal({ ...planned, operations: { ...planned.operations, rooms: [{ ...teenagers, childAges: [] }] } })).toBe(false);
});

it("still requires staff fields on the editable record", () => {
  const draft = qRajasthanProposal();
  const first = draft.days[0].services[0];
  const withoutPrivateFields = { ...first, cost: undefined, internalNote: undefined };
  draft.days[0].services[0] = withoutPrivateFields as unknown as typeof first;
  expect(isOperationalProposal(draft)).toBe(false);
});

it("loads an editable route, two families and option-specific split stays", () => {
  const proposal = qRajasthanProposal();
  expect(isOperationalProposal(proposal)).toBe(true);
  expect(proposal.days).toHaveLength(9);
  expect(proposal.route?.stops.map(({ city, nights }) => [city, nights])).toEqual([
    ["Jaipur", 3], ["Ajmer", 0], ["Pushkar", 1], ["Jodhpur", 2], ["Ranakpur", 0], ["Udaipur", 2],
  ]);
  expect(proposal.l?.travellers.filter(({ category }) => category === "Child").map(({ age }) => age)).toEqual([13, 9, 4, 7]);
  expect(proposal.l?.rooms.map(({ familyId }) => familyId)).toEqual(["maya", "maya", "arjun", "arjun"]);
  for (const option of ["comfort", "premium"]) {
    const stays = daysForTier(proposal, option).flatMap(({ services }) => services.filter(({ type }) => type === "Stay"));
    expect(stays).toHaveLength(5);
    expect(stays.every(({ title }) => qRajasthanHotels.some(({ name }) => name === title))).toBe(true);
    const split = stays.filter(({ customerStay }) => customerStay?.checkIn === "2027-02-09");
    expect(new Set(split.flatMap((stay) => roomPlanOf(proposal, stay)?.flatMap(({ travellerIds }) => travellerIds) ?? [])).size).toBe(10);
    expect(roomPlanOf(proposal, stays[0])?.find(({ travellerIds }) => travellerIds.includes("edge-ved"))?.beds)
      .toMatchObject({ "edge-vikram": "extra-bed", "edge-ved": "shares" });
  }
});

it("requires a fresh hotel quote after its room requirements change in one option", () => {
  const proposal = qRajasthanProposal();
  const stay = daysForTier(proposal, "comfort")[0].services.find(({ type }) => type === "Stay")!;
  const roomPlan = roomPlanOf(proposal, stay)!;
  const updated = applyStayRoomPlan(proposal, stay.id, [
    { ...roomPlan[0], roomTypeName: "Deluxe" },
    ...roomPlan.slice(1),
  ]);
  const originalComfort = commercialSummary(proposal, "comfort");
  const nextComfort = commercialSummary(updated, "comfort");
  expect(originalComfort.services.find(({ service }) => service.id === stay.id)?.supplierCost).toBe(92232);
  expect(nextComfort.services.find(({ service }) => service.id === stay.id)?.supplierCost).toBeNull();
  expect(nextComfort.missing).toBe(originalComfort.missing + 1);
  expect(commercialSummary(updated, "premium")).toEqual(commercialSummary(proposal, "premium"));
});

it.each([["comfort", 541200, 568260], ["premium", 1409000, 1479450]] as const)(
  "reconciles %s from its editable supplier and detailed selling lines",
  (option, beforeTax, total) => {
    const proposal = qRajasthanProposal();
    expect(commercialSummary(proposal, option)).toMatchObject({ missing: 0, preTaxTotal: beforeTax, sellingTotal: total });
    expect(detailedSellingContext(proposal, option)).toMatchObject({ allocated: beforeTax, issues: [] });
    const customer = customerTierDocument(proposal, option, "journey-rajasthan");
    const original = withExampleRoomsE(customerTemplateExamples["journey-rajasthan"]).tiers?.find(({ id }) => id === option);
    expect(customer.priceBreakdown).toMatchObject({ total, tripBeforeTax: beforeTax,
      optional: [{ serviceId: "pichola-boat", prices: [{ who: "per person", amount: 3600 }] }],
    });
    expect(customer.priceBreakdown?.familyShares).toEqual(original?.priceBreakdown.familyShares);
    expect(customer.priceBreakdown?.travellers.every(({ roomNote }) => !roomNote)).toBe(true);
    expect(customer.priceBreakdown?.parts.find(({ part }) => part === "transfers")?.items).toHaveLength(1);
    expect(customer.priceBreakdown?.parts.find(({ part }) => part === "activities")?.items).toHaveLength(6);
    expect(JSON.stringify(customer)).not.toContain("Illustrative supplier cost");
    expect(JSON.stringify(customer)).not.toContain("sellingPackage");
  },
);

it("freezes the full priced proposal and books only the option the customer accepts", () => {
  const proposal = qRajasthanProposal();
  const sent = freeze(proposal, "journey-rajasthan");
  expect(sent.commercial?.customerPricingVersion).toBe("ab");
  expect(sent.document.tiers?.map(({ id, quote }) => [id, quote.total])).toEqual([
    ["comfort", 568260], ["premium", 1479450],
  ]);
  const accepted = withVersionResponse(sent, {
    status: "Accepted", name: "Maya", note: "", at: sent.created, tierId: "premium",
  });
  const booking = createDraftBooking(proposal, accepted);
  expect(booking.snapshot.sellingTotal).toBe(1479450);
  expect(booking.snapshot.proposal.tiers?.map(({ id }) => id)).toEqual(["premium"]);
  const stays = booking.snapshot.proposal.days.flatMap(({ services }) => services.filter(({ type }) => type === "Stay"));
  expect(stays.map(({ title }) => title)).toContain("Rambagh Palace");
  expect(stays.map(({ title }) => title)).not.toContain("Samode Haveli");
});

it("shows a previously bundled visit when staff price it separately in one option", () => {
  const proposal = qRajasthanProposal();
  const option = "comfort";
  const revised = { ...proposal, ...setCommercialPrice(proposal, option, { mode: "package", amount: 573510, taxPercent: 5 }) };
  const { charges } = detailedSelling(revised, option);
  const updated = { ...revised, ...setDetailedSelling(revised, option, { mode: "detailed", charges: {
    ...charges, "jantar-mantar": [{ label: "Observatory admission", amount: 5000 }],
  } }) };
  const activities = (tier: string) => customerTierDocument(updated, tier).priceBreakdown?.parts
    .find(({ part }) => part === "activities")?.items;
  expect(activities(option)?.find(({ serviceId }) => serviceId === "city-palace")?.title).toBe("City Palace and Peacock Gate");
  expect(activities(option)?.find(({ serviceId }) => serviceId === "jantar-mantar")).toMatchObject({ total: 5000 });
  expect(activities("premium")?.some(({ serviceId }) => serviceId === "jantar-mantar")).toBe(false);
});
