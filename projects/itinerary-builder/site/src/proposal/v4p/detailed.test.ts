import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { customerDocument, freeze, operations, readiness } from "../l-model";
import { addOption, makeDifferentIn } from "../v4j/options";
import { nRajasthanProposal } from "../v4n/n-demo";
import { commercialSummary, reconcileCommercialOptions, setCommercialManual, setCommercialPrice } from "../v4o/commercial";
import { pRajasthanProposal } from "./demo";
import { detailedSelling, detailedSellingContext, setDetailedSelling, type DetailedSellingDraft } from "./detailed";

const standard = "base";

function fixture() {
  const base = nRajasthanProposal();
  const option = addOption(base, { name: "Premium", from: standard });
  let p = { ...option, terms: "Please confirm the room plan before travel." };
  const hotel = p.days.flatMap(({ services }) => services).find(({ type }) => type === "Stay")!;
  const guest = p.l!.travellers.find(({ category }) => category === "Adult")!;
  p = { ...p, operations: { ...operations(p), rateQuotes: { [hotel.id]: {
    options: { kind: "stay", roomPlan: [{ id: "proposal-room-1", roomTypeName: "Deluxe Room", travellerIds: [guest.id] }] },
  } } } };
  const extra = { ...hotel, id: "optional-boat-ride", type: "Experience", title: "Sunset boat ride", optional: true, customerStay: undefined };
  const days = [...p.days];
  days[0] = { ...days[0], services: [...days[0].services, extra] };
  p = { ...p, days };
  const { services } = commercialSummary(p, standard);
  const charges: DetailedSellingDraft["charges"] = {};
  for (const { service } of services) {
    if (service.optional) continue;
    p = { ...p, ...setCommercialManual(p, standard, service.id, { supplier: "Confidential DMC", amount: 600, currency: "INR", note: "private quote reference" }) };
    charges[service.id] = [{ label: service.id === hotel.id ? "Deluxe Room" : "Included in your trip", amount: 1000 }];
  }
  charges[extra.id] = [{ label: "Sunset boat ride", amount: 3600, travellerIds: [guest.id] }];
  const target = services.filter(({ required }) => required).length * 1000;
  p = { ...p, ...setCommercialPrice(p, standard, { mode: "package", amount: target * 1.05, taxPercent: 5 }) };
  return { p, hotel, guest, extra, charges, target };
}

beforeEach(() => {
  const storage = new Map<string, string>();
  vi.stubGlobal("location", { search: "?version=aa" });
  vi.stubGlobal("localStorage", { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value) });
});
afterEach(() => vi.unstubAllGlobals());

describe("V4 P customer selling", () => {
  it("reconciles the worked example’s split stay, two family shares and package alternative", () => {
    const p = pRajasthanProposal();
    const version = freeze(p);
    const [detailed, packageOnly] = version.document.tiers!;
    const breakdown = detailed.priceBreakdown;
    expect(breakdown.familyShares).toHaveLength(2);
    expect(breakdown.familyShares?.reduce((sum, { total }) => sum + total, 0)).toBe(detailed.quote.total);
    const split = detailed.stays.filter(({ startDay, title }) =>
      startDay === 3 && ["Ghatside Haveli", "Pichola Terrace Hotel"].includes(title));
    expect(split).toHaveLength(2);
    expect(split.map(({ rooms }) => rooms)).toEqual([1, 1]);
    expect(packageOnly.priceBreakdown).toMatchObject({ status: "ready", fixed: true, parts: [], shares: [] });
  });

  it("reviews the package subtotal and allocates selling amounts only to eligible travellers", () => {
    const { p, hotel, guest, extra, charges, target } = fixture();
    const wrong = p.l!.travellers.find(({ id }) => id !== guest.id)!.id;
    expect(() => setDetailedSelling(p, standard, { mode: "detailed", charges: {
      ...charges, [hotel.id]: [{ label: "Deluxe Room", amount: 1000, travellerIds: [wrong] }],
    } })).toThrow("Choose eligible travellers");
    const saved = { ...p, ...setDetailedSelling(p, standard, { mode: "detailed", charges }) };
    expect(detailedSellingContext(saved, standard)).toMatchObject({ target, allocated: target, issues: [] });
    expect(customerDocument(saved).priceBreakdown).toMatchObject({ status: "ready", tripBeforeTax: target });
    expect(customerDocument(saved).priceBreakdown?.fixed).not.toBe(true);
    const version = freeze(saved);
    expect(version.commercial).toMatchObject({ customerPricingVersion: "aa" });
    const breakdown = version.document.priceBreakdown!;
    expect(breakdown.parts.flatMap(({ items }) => items)).toContainEqual(expect.objectContaining({
      serviceId: hotel.id, total: 1000, rows: [expect.objectContaining({ text: "Deluxe Room", travellerIds: [guest.id] })],
    }));
    expect(breakdown.optional).toContainEqual({ serviceId: extra.id, title: extra.title, prices: [expect.objectContaining({ amount: 3600 })] });
    expect(JSON.stringify(version.document)).not.toMatch(/Confidential DMC|private quote reference|supplierTotal|commercialOptions/);
  });

  it("blocks sharing if included allocations do not match and keeps optional selling in package mode", () => {
    const { p, hotel, extra, charges } = fixture();
    const revised = { ...charges, [hotel.id]: [{ label: "Deluxe Room", amount: 1200 }] };
    const draft = { ...p, ...setDetailedSelling(p, standard, { mode: "detailed", charges: revised }) };
    expect(readiness(draft, { tierId: standard })).toContain("Match the included selling amounts to the package subtotal before customer tax.");
    expect(customerDocument(draft).priceBreakdown?.status).toBe("pending");
    const packaged = { ...draft, ...setDetailedSelling(draft, standard, { mode: "package", charges }) };
    expect(freeze(packaged).document.priceBreakdown).toMatchObject({ status: "ready", fixed: true, parts: [], shares: [] });
    expect(freeze(packaged).document.priceBreakdown?.optional).toContainEqual(expect.objectContaining({
      serviceId: extra.id, prices: [expect.objectContaining({ amount: 3600 })],
    }));
  });

  it("retains reviewed rows after saving the selling price and invalidates a changed option service", () => {
    const { p, hotel, charges, target } = fixture();
    const reviewed = { ...p, ...setDetailedSelling(p, standard, { mode: "detailed", charges }) };
    const repriced = { ...reviewed, ...setCommercialPrice(reviewed, standard, { mode: "package", amount: target * 1.05, taxPercent: 5 }) };
    expect(detailedSelling(repriced, standard)).toMatchObject({ mode: "detailed", charges });
    const { service: fork, proposal: split } = makeDifferentIn(repriced, hotel.id, standard);
    expect(detailedSelling(split, standard).charges[fork.id]).toMatchObject(charges[hotel.id]);
    const replaced = reconcileCommercialOptions({
      ...split,
      days: split.days.map((day) => ({ ...day, services: day.services.map((service) =>
        service.id === fork.id ? { ...service, title: "New property" } : service) })),
    });
    expect(detailedSelling(replaced, standard).charges).not.toHaveProperty(fork.id);
    expect(replaced.commercialOptions?.[standard].presentation?.signatures).not.toHaveProperty(fork.id);
  });
});
