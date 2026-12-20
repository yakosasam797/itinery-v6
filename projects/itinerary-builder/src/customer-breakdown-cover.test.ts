import { describe, expect, it } from "vitest";
import { seedSupply } from "../site/src/supply";
import {
  buildPriceBreakdown, groupShares, splitAmount, sum, type BreakdownTraveller, type PriceBreakdown, type SellingService,
} from "../site/src/proposal/customer/price-breakdown";
import { centerFocus, coverDocument, highlightRange, resolvedCover, suggestCover } from "../site/src/proposal/customer/cover-content";
import { exampleHeritageAtlas } from "../site/src/proposal/example-heritage-atlas";
import { applyV4BaliPlan, customerDocument, freeze, initialOperationalProposal, loadOperations, operations, quoteFor } from "../site/src/proposal/l-model";
import { activateV4Rates, reconcileV4Rates } from "../site/src/proposal/v4-rate-quotes";

const asOf = "2026-11-24T00:00:00.000Z";
const supply = seedSupply();
const people: BreakdownTraveller[] = [
  { id: "r", name: "Rahul", kind: "adult" },
  { id: "p", name: "Priya", kind: "adult" },
  { id: "m", name: "Rahul's mother", kind: "adult" },
  { id: "a", name: "Aarav", kind: "child", age: 8, bed: "extra-bed" },
];
const party = people.map(({ id }) => id);
const adults = party.slice(0, 3);
const service = (serviceId: string, part: SellingService["part"], lines: [number, string[]][]): SellingService => ({
  serviceId, title: serviceId, part, when: "Day 1", detail: "",
  total: sum(lines.map(([value]) => value)),
  rows: lines.map(([value, travellerIds]) => ({ text: serviceId, value, travellerIds })),
});
const real = () => {
  const draft = applyV4BaliPlan({ ...initialOperationalProposal(), updated: asOf }, supply);
  return activateV4Rates(reconcileV4Rates(draft, supply, asOf), supply);
};

function reconciles(breakdown: PriceBreakdown) {
  expect(sum(breakdown.shares.map(({ beforeTax }) => beforeTax))).toBe(breakdown.tripBeforeTax);
  expect(sum(breakdown.shares.map(({ tax }) => tax))).toBe(breakdown.taxTotal);
  expect(sum(breakdown.shares.map(({ total }) => total))).toBe(breakdown.total);
  expect(sum(breakdown.parts.map(({ total }) => total))).toBe(breakdown.tripBeforeTax);
  for (const part of breakdown.parts) {
    expect(sum(part.items.map(({ total }) => total))).toBe(part.total);
    expect(sum(breakdown.shares.map(({ parts }) => parts[part.part] ?? 0))).toBe(part.total);
    for (const item of part.items) {
      expect(sum(item.rows.map(({ amount }) => amount))).toBe(item.total);
      expect(item.rows.every(({ amount }) => amount >= 0 && Number.isInteger(amount))).toBe(true);
    }
  }
  for (const share of breakdown.shares) {
    expect(sum(Object.values(share.parts))).toBe(share.beforeTax);
    expect([share.beforeTax, share.tax, share.total].every((amount) => amount >= 0 && Number.isInteger(amount))).toBe(true);
  }
}

describe("customer price allocation", () => {
  it("seeds the live Bali sample with 5% package GST", () => {
    const [draft] = loadOperations(supply).records;
    const proposal = activateV4Rates(reconcileV4Rates(draft, supply, asOf), supply);
    const quote = quoteFor(proposal);
    expect(draft.pricing?.taxPercent).toBe(5);
    expect(quote.complete).toBe(true);
    expect(quote).toMatchObject({ base: 292004, tax: 14600, total: 306604 });
    const breakdown = customerDocument(proposal).priceBreakdown!;
    expect(breakdown.parts.find(({ part }) => part === "visa")?.total).toBe(17485);
    expect(breakdown.shares.map(({ parts }) => parts.visa)).toEqual([4372, 4371, 4371, 4371]);
    expect(breakdown.tcs).toMatchObject({ amount: 6132, payable: 312736 });
    reconciles(breakdown);
  });

  it("reconciles the actual V4 Bali rates and publishes selling values alone", () => {
    const p = real();
    const q = quoteFor(p);
    const doc = customerDocument(p);
    const breakdown = doc.priceBreakdown!;
    expect(q.complete).toBe(true);
    expect(breakdown.status).toBe("ready");
    reconciles(breakdown);
    expect(breakdown.total).toBe(doc.quotedPrice);
    expect(breakdown.total).toBe(doc.customerQuote?.total);
    const [r, priya, mother, aarav] = breakdown.shares;
    expect(r.parts.stays).toBe(priya.parts.stays);
    expect(mother.parts.stays).toBeGreaterThan(r.parts.stays!);
    expect(aarav.parts.stays).toBe(9744);
    expect(new Set(breakdown.shares.map(({ parts }) => parts.transfers)).size).toBe(1);
    expect(JSON.stringify(doc)).not.toMatch(/\b(cost|internalNote|needs|vendorName|supplier|margin|markup|cardLabel|basis|season|CP|MAP|AP)\b|Bali Family Stays|Bali Private Transport/i);
    expect(breakdown.tcs?.amount).toBe(Math.round(q.total * .02));
    expect(breakdown.tcs?.payable).toBe(q.total + Math.round(q.total * .02));
  });

  it("matches the literal worked Bali example, including the visa tie and GST", () => {
    const services = [
      service("Seminyak", "stays", [[20832, party.slice(0, 2)], [17472, ["m"]], [4704, ["a"]]]),
      service("Ubud", "stays", [[22512, party.slice(0, 2)], [18816, ["m"]], [5040, ["a"]]]),
      ...[5040, 6720, 6160, 6160, 13440, 7280].map((total, i) => service("Van " + i, "transfers", [[total, party]])),
      ...[[5040, 1120], [3024, 672], [7392, 1568], [4032, 1008]].map(([a, c], i) => service("Visit " + i, "activities", [[a, adults], [c, ["a"]]])),
      service("Flights", "flights", [[79380, adults], [23220, ["a"]]]),
      service("Visa", "visa", [[17485, party]]),
    ];
    const result = buildPriceBreakdown({ travellers: people, services, tripBeforeTax: 278117,
      taxTotal: 13906, total: 292023, taxPercent: 5, tcsPercent: 2, optional: [
        { serviceId: "craft", title: "Family Balinese craft workshop", prices: [{ who: "per adult", amount: 2352 }, { who: "per child", amount: 1764 }] },
      ] })!;
    reconciles(result);
    expect(result.shares.map(({ total }) => total)).toEqual([73710, 73709, 89056, 55548]);
    expect(result.shares.map(({ tax }) => tax)).toEqual([3510, 3510, 4241, 2645]);
    expect(result.shares.map(({ parts }) => parts.visa)).toEqual([4372, 4371, 4371, 4371]);
    expect(result.tcs).toMatchObject({ amount: 5840, payable: 297863 });
    expect(result.roundingNote).toBe(true);
  });

  it("sets the Rajasthan example's exact trip parts and collapses identical adults", () => {
    const result = exampleHeritageAtlas.priceBreakdown!;
    reconciles(result);
    expect(result.parts.map(({ total }) => total)).toEqual([86000, 48000, 30000]);
    expect(result.shares.map(({ beforeTax, tax, total }) => [beforeTax, tax, total])).toEqual([[82000, 4100, 86100], [82000, 4100, 86100]]);
    expect(groupShares(result)[0].people).toHaveLength(2);
    expect(result.tcs).toBeUndefined();
  });

  it("awards equal remainders to the first-listed person and rejects mismatches", () => {
    const services = [service("Transfer", "transfers", [[100, adults]])];
    const totals = { services, tripBeforeTax: 100, taxTotal: 0, total: 100, taxPercent: 0 };
    const forward = buildPriceBreakdown({ ...totals, travellers: people.slice(0, 3) })!;
    const reverse = buildPriceBreakdown({ ...totals, travellers: people.slice(0, 3).reverse() })!;
    expect(forward.shares.find(({ total }) => total === 34)?.travellerId).toBe("r");
    expect(reverse.shares.find(({ total }) => total === 34)?.travellerId).toBe("m");
    expect(buildPriceBreakdown({ ...totals, travellers: people, tripBeforeTax: 101, total: 101 })).toBeUndefined();
    expect(splitAmount(300, [100.1, 100.1, 100.1])).toEqual([100, 100, 100]);
  });

  it("spreads proposal-wide adjustments and mixed per-service rates", () => {
    const withQuotes = () => {
      const p = real();
      p.days = p.days.map((day, i) => ({ ...day, services: i === 0 ? day.services.slice(0, 3) : [] }));
      p.l!.coverage.hotels = false;
      const rows = p.days[0].services.slice(0, 3);
      p.days[0].services = rows;
      for (const row of rows) {
        p.operations!.rateQuotes![row.id] = { mode: "manual" };
        p.l!.selections[row.id] = { ...p.l!.selections[row.id], manual: {
          supplierNet: 800, taxPercent: 0, selling: 1001, reference: "Confirmed", confirmed: true, validUntil: "2027-03-01",
          supplier: "Private desk", serviceType: row.type, seats: 6, bagCapacity: 10,
        } };
      }
      return { p, rows };
    };
    const { p, rows } = withQuotes();
    p.pricing = { ...p.pricing!, marginMode: "overall", marginPercent: 10 };
    const overall = customerDocument(p).priceBreakdown!;
    expect(overall.parts.flatMap(({ items }) => items.map(({ total }) => total))).toEqual([1101, 1101, 1101]);
    p.pricing = { ...p.pricing, marginMode: "service", serviceMargins: Object.fromEntries(rows.map(({ id }, i) => [id, i * 10])) };
    const mixed = customerDocument(p).priceBreakdown!;
    expect(mixed.parts.flatMap(({ items }) => items.map(({ total }) => total)).sort()).toEqual([1001, 1101, 1201]);
    reconciles(mixed);
    expect(mixed.parts.find(({ part }) => part === "transfers")?.items[0].sharedEqually).toBe(true);
  });

  it("keeps child bed rules and room shares intact when old pins lack traveller IDs", () => {
    const p = real();
    const stay = p.days.flatMap(({ services }) => services).find(({ type }) => type === "Stay")!;
    const first = p.operations!.rateQuotes![stay.id].pin!;
    const childLine = first.result.lines.find(({ category }) => category === "child")!;
    expect(childLine.travellerIds).toEqual([p.l!.travellers[3].id]);
    const modern = customerDocument(p).priceBreakdown!;
    for (const rate of Object.values(p.operations!.rateQuotes!)) {
      for (const line of rate.pin?.result.lines ?? []) {
        delete line.travellerIds;
        delete line.guestBed;
        if (line.taxScope === "guest") delete line.category;
      }
    }
    const migrated = customerDocument(p).priceBreakdown!;
    expect(migrated.shares).toEqual(modern.shares);
    expect(migrated.parts[0].items.flatMap(({ rows }) => rows).some(({ text }) => text.includes("Room 2"))).toBe(true);
  });

  it("separates a no-bed child, an extra-bed child and an infant's charges", () => {
    const testParty = [...people, { id: "c", name: "Diya", kind: "child" as const, age: 4 }, { id: "i", name: "Ira", kind: "infant" as const }];
    const result = buildPriceBreakdown({ travellers: testParty, tripBeforeTax: 310, taxTotal: 0, total: 310, taxPercent: 0, services: [
      service("Stay", "stays", [[100, ["r", "p"]], [40, ["m"]], [20, ["a"]], [0, ["c"]]]),
      service("Vehicle", "transfers", [[50, [...party, "c"]]]),
      service("Infant fare", "flights", [[40, ["i"]]]),
      service("Visa case", "visa", [[60, [...party, "c", "i"]]]),
    ] })!;
    reconciles(result);
    expect(result.shares[2].parts.stays).toBe(40);
    expect(result.shares[3].parts.stays).toBe(20);
    expect(result.shares[4].parts.stays).toBeUndefined();
    expect(result.shares[5].parts).toEqual({ flights: 40, visa: 10 });
  });

  it("gives pending quotes titles without amounts and fixed quotes tax and extras alone", () => {
    const p = real();
    const stay = p.days.flatMap(({ services }) => services).find(({ type }) => type === "Stay")!;
    p.operations!.rateQuotes![stay.id].blocker = "Confirm internally";
    const pending = customerDocument(p).priceBreakdown!;
    expect(pending).toMatchObject({ status: "pending", parts: [], shares: [], total: 0, pending: [{ serviceId: stay.id, title: stay.title }] });
    const fixed = customerDocument({ ...p, quotedPrice: 300000, pricing: undefined }).priceBreakdown!;
    expect(fixed).toMatchObject({ status: "ready", fixed: true, total: 300000, parts: [], shares: [] });
  });

  it("suppresses TCS for domestic trips and overseas flights or visas only", () => {
    const p = real();
    p.destination = "Rajasthan, India";
    p.days = p.days.map((day) => ({ ...day, location: "Jaipur" }));
    p.requirements = { ...p.requirements!, destinationType: "Domestic" };
    expect(customerDocument(p).priceBreakdown?.tcs).toBeUndefined();
    const overseas = real();
    overseas.l!.coverage.hotels = false;
    overseas.days = overseas.days.map((day) => ({ ...day, services: day.services.filter(({ type }) => type === "Flight" || type === "Visa") }));
    expect(customerDocument(overseas).priceBreakdown?.status).toBe("ready");
    expect(customerDocument(overseas).priceBreakdown?.tcs).toBeUndefined();
  });
});

describe("customer cover", () => {
  it("prefills and resets from the itinerary with customer-safe focal metadata", () => {
    const p = { ...initialOperationalProposal(), intro: "First sentence. " + "x".repeat(220) };
    const photo = { src: "/photo.jpg", caption: "Juvenile rice terraces" };
    const suggested = suggestCover(p, [photo]);
    expect(suggested).toMatchObject({ title: "Bali Family Holiday", intro: "First sentence.", place: "Bali, Indonesia", edited: [],
      photos: [{ src: photo.src, alt: photo.caption, focus: centerFocus }] });
    expect(highlightRange("A Grand BALI trip", "bali")).toEqual({ start: 8, end: 12 });
    expect(highlightRange("Balinese temples", "Bali")).toBeUndefined();
    const edited = resolvedCover(suggested, { ...suggested, title: "A morning in Bali", highlight: "temples", edited: ["title", "highlight"] });
    expect(coverDocument(p, edited).coverHighlight).toBe("");
    expect(resolvedCover(suggested, suggested)).toEqual(suggested);
  });

  it("round-trips staff edits and freezes a customer cover independently", () => {
    const p = real();
    p.terms = "Deposit and cancellation terms.";
    p.operations = { ...operations(p), ratesReviewed: true };
    const draft = { title: "Our Bali holiday", highlight: "Bali", place: "Indonesia", intro: "Slow mornings.",
      photos: [{ src: "/my-cover.jpg", alt: "Rice fields at sunrise", focus: { x: .2, y: .8 } }],
      edited: ["title", "highlight", "place", "intro", "photos"] as const };
    p.coverEditor = { ...draft, edited: [...draft.edited] };
    const stored = JSON.parse(JSON.stringify(p));
    const restored = activateV4Rates(stored, supply);
    const version = freeze(restored, "journey-bali");
    restored.coverEditor!.title = "Updated title";
    restored.coverEditor!.photos[0].focus.x = .7;
    expect(customerDocument(restored).title).toBe("Updated title");
    expect(version.document).toMatchObject({ title: "Our Bali holiday", coverHighlight: "Bali", destinationLine: "Indonesia",
      intro: "Slow mornings.", coverPhotos: draft.photos });
    expect(version.document.coverPhotos?.[0].focus.x).toBe(.2);
    expect(JSON.stringify(version.document)).not.toContain('"edited"');
  });
});
