import { afterEach, describe, expect, it, vi } from "vitest";
import { readBrandKit } from "../../brand/brand-storage";
import { seedSupply } from "../../supply";
import { customerItinerary } from "../customer/customer-itinerary";
import { customerMovePhoto, customerTransportMedia } from "../customer/transport-media";
import { customerDocument, loadOperations, newOperationalProposal } from "../l-model";
import type { Service } from "../model";
import { staffPreviewDocument } from "../v4-preview-document";
import { addEntry } from "../v4l/l-day-model";
import { addOption, makeDifferentIn, removeOptionService } from "../v4j/options";
import { daysForTier, deleteTier, tiersOf } from "../v4b/tiers-model";
import { clearCommercialQuote, commercialSummary, reconcileCommercialOptions, setCommercialManual } from "../v4o/commercial";
import { acrossRajasthanFamilyTripId, practicalItineraryVersion } from "./handoff";

function openL() {
  vi.stubGlobal("location", { search: `?version=${practicalItineraryVersion}` });
  vi.stubGlobal("localStorage", { getItem: () => null });
}

describe("V5 L customer proposal", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("projects the saved content sections without inventing service claims", () => {
    openL();
    const proposal = loadOperations(undefined, null).records.find(({ id }) => id === acrossRajasthanFamilyTripId)!;
    const customTerms = [
      { id: "policy", title: "Cancellation policy", content: "Ask your planner to confirm changes." },
      { id: "bank", title: "Bank details", content: "Agency-only reference." },
    ];
    const doc = customerDocument({
      ...proposal, inclusions: "Breakfast as listed.", exclusions: "Meals outside the itinerary.",
      terms: "Inform your planner of any accessibility needs.", paymentTerms: "Quote your booking reference.",
      customTerms,
    });
    expect(doc).toMatchObject({
      itineraryPresentation: "route-first", paymentTerms: "Quote your booking reference.",
      customTerms: [customTerms[0]],
    });
    for (const { customerTerms } of doc.tiers!) expect(customerTerms).toMatchObject({
      inclusions: "Breakfast as listed.", exclusions: "Meals outside the itinerary.",
      terms: "Inform your planner of any accessibility needs.",
    });
  });

  it("keeps each saved place with its own photo caption even when a second day reuses the photo", () => {
    openL();
    const proposal = loadOperations(undefined, null).records.find(({ id }) => id === acrossRajasthanFamilyTripId)!;
    const image = "/proposal-media/amber-fort.webp";
    proposal.days = proposal.days.map((day, index) => index > 1 ? day : addEntry(day, {
      kind: "place", time: "", image,
      name: index === 0 ? "Fort courtyard" : "Fort ramparts",
      subtext: "Follow your local guide.",
    }, { costablePlace: index === 0 }).day);
    const document = customerDocument(proposal);
    const trip = customerItinerary(document, readBrandKit(), false, [], "", "rajasthan");
    expect(trip.days[0].pictures).toContainEqual(expect.objectContaining({ src: image, caption: "Fort courtyard" }));
    expect(trip.days[1].pictures).toContainEqual(expect.objectContaining({ src: image, caption: "Fort ramparts" }));
    expect(JSON.stringify(document)).not.toMatch(/"internalNote"|"cost"/);
  });

  it("previews the working proposal's saved terms before any itinerary content exists", () => {
    openL();
    const source = { ...newOperationalProposal(), title: "Weekend in Jaipur", inclusions: "A local walking tour." };
    const layout = "journey-rajasthan";
    const proposal = customerDocument(source, layout);
    const result = staffPreviewDocument({ source, proposal, layout, complete: false });
    expect(result).toMatchObject({
      example: false, complete: false,
      document: { id: source.id, title: source.title, inclusions: source.inclusions },
    });
  });

  it("keeps the public day story stable when a different accommodation and transport option is viewed", () => {
    openL();
    const proposal = loadOperations(seedSupply(), null).records.find(({ id }) => id === acrossRajasthanFamilyTripId)!;
    const document = customerDocument(proposal);
    const [standard, premium] = document.tiers!;
    const alternate = {
      ...premium,
      days: premium.days?.map((day, index) => index === 0 ? { ...day, title: "Earlier option-specific title" } : day),
    };
    const render = (tier: typeof standard) => customerItinerary(document, readBrandKit(), true, [], "", "rajasthan", undefined, {
      tier, locked: false, onTierSelect: () => {}, onFamilySelect: () => {},
    });
    const standardPreview = render(standard);
    const premiumPreview = render(alternate);
    expect(premiumPreview.days).toEqual(standardPreview.days);
    expect(premiumPreview.coverPhotos).toEqual(standardPreview.coverPhotos);
    expect(premiumPreview.logistics?.stays).toEqual(premium.stays);
    expect(premiumPreview.logistics?.transport).toEqual(premium.transport);
    expect(premiumPreview.logistics?.stays).not.toEqual(standardPreview.logistics?.stays);
    expect(premiumPreview.total).toBe(premium.quote.total);
    expect(premiumPreview.total).not.toBe(standardPreview.total);
    expect(standardPreview.logistics?.transport.find(({ type }) => type === "Transfer")?.photo).toMatch(/\/proposal-media\/transport\/mpv\.jpg$/);
    expect(JSON.stringify(document)).not.toMatch(/"internalNote"|"cost"|supplierCost/);
  });

  it("shows the Rajasthan sample supplements on their days with shared costs and optional customer prices", () => {
    openL();
    const proposal = loadOperations(seedSupply(), null).records.find(({ id }) => id === acrossRajasthanFamilyTripId)!;
    const document = customerDocument(proposal);
    const trip = customerItinerary(document, readBrandKit(), true, [], "", "rajasthan");
    const samples = [
      { day: 3, id: "rajasthan-sample-block-printing", title: "Jaipur block-printing workshop", time: "15:00", cost: 3600, amount: 500 },
      { day: 8, id: "rajasthan-sample-miniature-painting", title: "Udaipur miniature painting class", time: "14:00", cost: 4800, amount: 600 },
    ];
    expect(document.tiers?.map(({ quote }) => quote.total)).toEqual([546317, 1681307]);
    for (const { day, id, title, time, cost, amount } of samples) {
      const publicDay = trip.days[day - 1];
      const optional = { serviceId: id, title, prices: [{ who: "per person", amount }] };
      expect(publicDay.services).toContainEqual(expect.objectContaining({ id, title, time, type: "Extra", optional: true }));
      expect(publicDay.optionalPrices).toContainEqual(optional);
      for (const tier of document.tiers!) {
        expect(commercialSummary(proposal, tier.id).services.find(({ service }) => service.id === id)).toMatchObject({
          supplierCost: cost, required: false,
        });
        expect(tier.priceBreakdown.optional).toContainEqual(optional);
      }
    }
    expect(JSON.stringify(document)).not.toContain("Illustrative Rajasthan demo");
  });

  it("adds samples once to the saved Rajasthan demo while preserving staff supplements", () => {
    openL();
    vi.stubGlobal("location", { search: "?version=ak" });
    const records = loadOperations(seedSupply(), null).records;
    const original = records.find(({ id }) => id === acrossRajasthanFamilyTripId)!;
    expect(original.days.flatMap(({ services }) => services).map(({ id }) => id)).not.toContain("rajasthan-sample-block-printing");

    openL();
    const [first, ...rest] = original.days;
    const museum: Service = { id: "staff-museum", type: "Extra", title: "Museum visit", time: "16:00", description: "Staff notes for the visit.",
      price: 0, cost: 0, image: "", internalNote: "", optional: true, layout: "text" };
    const draft = { ...original, title: "Edited Rajasthan trip", days: [{ ...first, services: [...first.services, museum] }, ...rest] };
    const standard = tiersOf(draft)[0].id;
    const saved = { ...draft, ...setCommercialManual(draft, standard, museum.id, { amount: 1000, currency: "INR", supplier: "" }) };
    const snapshot = JSON.stringify([saved, ...records.filter(({ id }) => id !== saved.id)]);
    const read = (data: string) => loadOperations(seedSupply(), data).records.find(({ id }) => id === saved.id)!;
    const updated = read(snapshot);
    expect(updated.title).toBe(saved.title);
    expect(updated.days[0].services).toContainEqual(museum);
    expect(commercialSummary(updated, standard).services.find(({ service }) => service.id === museum.id)?.supplierCost).toBe(1000);
    expect(updated.days[2].services).toContainEqual(expect.objectContaining({ id: "rajasthan-sample-block-printing" }));
    expect(updated.days[7].services).toContainEqual(expect.objectContaining({ id: "rajasthan-sample-miniature-painting" }));

    const edited = removeOptionService(updated, updated.days[2].id, "rajasthan-sample-block-printing", standard);
    const reloaded = read(JSON.stringify([edited]));
    expect(reloaded.days[2].services.map(({ id }) => id)).not.toContain("rajasthan-sample-block-printing");
    expect(reloaded.days[7].services).toContainEqual(expect.objectContaining({ id: "rajasthan-sample-miniature-painting" }));
  });

  it("projects mixed vehicles safely and recovers a catalogue photo in older shared moves", () => {
    const move = customerTransportMedia({
      type: "Transfer", transportMode: "private-transfer", transportRoute: "Airport → Hotel",
      photo: "javascript:alert(1)", image: "/proposal-media/transport/coach.jpg",
      vehicle: { type: "2 × Toyota Innova Crysta + 1 × Sedan", seats: 16, bags: 4,
        fleet: [{ name: "Toyota Innova Crysta", units: 2 }, { name: "Sedan", units: 1 }] },
    });
    expect(move).toMatchObject({
      mode: "private-transfer", route: "Airport → Hotel", vehicle: { seats: 16, bags: 4 },
      photo: expect.stringMatching(/\/mpv\.jpg$/),
      fleetPhotos: [
        { name: "Toyota Innova Crysta", src: expect.stringMatching(/\/mpv\.jpg$/) },
        { name: "Sedan", src: expect.stringMatching(/\/sedan\.jpg$/) },
      ],
    });
    expect(JSON.stringify(move)).not.toContain("javascript:");
    const shared = { id: "legacy", type: "Transfer" as const, day: 1, date: "2027-02-06", title: "Airport transfer", detail: "2 × Coach, up to 70 people" };
    expect(customerMovePhoto(shared, true)).toMatch(/\/coach\.jpg$/);
    expect(customerMovePhoto({ ...shared, mode: "train" }, true)).toBeUndefined();
  });
});

describe("V5 L arrangement options", () => {
  afterEach(() => vi.unstubAllGlobals());

  function arrangements() {
    openL();
    const make = (id: string, type: Service["type"]): Service => ({
      id, type, title: id, description: "", time: "", price: 0, cost: 0, image: "", layout: "text", internalNote: "", optional: false,
    });
    const services = [make("Hotel", "Stay"), make("Driver", "Transfer"), make("Train", "Train"), make("Boat", "Ferry"),
      make("Workshop", "Experience"), make("Flight", "Flight"), make("Permit", "Extra")];
    return { ...newOperationalProposal(), days: [{ id: "day-1", title: "Jaipur", location: "Jaipur", description: "", services }] };
  }

  it("keeps shared days and supplier rates when starting an option with empty stays and transfers", () => {
    const proposal = arrangements();
    const standard = tiersOf(proposal)[0].id;
    const priced = { ...proposal, ...setCommercialManual(proposal, standard, "Workshop", { supplier: "", currency: "INR", amount: 1200 }) };
    const blank = addOption(priced, { from: "blank", name: "Premium" });
    const premium = tiersOf(blank)[1].id;
    expect(daysForTier(blank, premium)[0].services.map(({ id }) => id)).toEqual(["Workshop", "Flight", "Permit"]);
    expect(daysForTier(blank, standard)[0].services).toHaveLength(7);
    expect(commercialSummary(blank, premium).services.find(({ service }) => service.id === "Workshop")?.supplierCost).toBe(1200);

    const zero = { ...blank, ...setCommercialManual(blank, premium, "Workshop", { supplier: "", currency: "INR", amount: 0 }) };
    expect(commercialSummary(zero, standard).services.find(({ service }) => service.id === "Workshop")?.supplierCost).toBe(0);
    const pending = { ...zero, ...clearCommercialQuote(zero, standard, "Workshop") };
    expect(commercialSummary(pending, premium).services.find(({ service }) => service.id === "Workshop")?.supplierCost).toBeNull();
  });

  it("isolates copied accommodation and transport while editing or removing a shared flight in every tier", () => {
    const proposal = arrangements();
    const standard = tiersOf(proposal)[0].id;
    const copy = addOption(proposal, { from: standard, name: "Premium" });
    const premium = tiersOf(copy)[1].id;
    const stay = makeDifferentIn(copy, "Hotel", premium);
    const transfer = makeDifferentIn(stay.proposal, "Driver", premium);
    expect(daysForTier(transfer.proposal, premium)[0].services.map(({ id }) => id)).toContain(stay.service.id);
    expect(daysForTier(transfer.proposal, standard)[0].services.map(({ id }) => id)).toContain("Driver");
    expect(daysForTier(transfer.proposal, standard)[0].services.map(({ id }) => id)).not.toContain(transfer.service.id);
    expect(makeDifferentIn(transfer.proposal, "Flight", premium).service.id).toBe("Flight");
    const removed = removeOptionService(transfer.proposal, "day-1", "Flight", premium);
    expect(daysForTier(removed, standard)[0].services.map(({ id }) => id)).not.toContain("Flight");
  });

  it("preserves the recorded shared rate from an older option on deletion", () => {
    const proposal = arrangements();
    const standard = tiersOf(proposal)[0].id;
    const copied = addOption(proposal, { from: standard, name: "Premium" });
    const premium = tiersOf(copied)[1].id;
    vi.stubGlobal("location", { search: "?version=ak" });
    const legacy = { ...copied, days: copied.days.map((day) => ({ ...day, services: day.services.map((service) =>
      service.id === "Permit" ? { ...service, tierIds: [premium] } : service) })) };
    const priced = { ...legacy, ...setCommercialManual(legacy, premium, "Permit", { supplier: "", currency: "INR", amount: 500 }) };
    openL();
    const reduced = reconcileCommercialOptions(deleteTier(priced, premium));
    expect(daysForTier(reduced, standard)[0].services.map(({ id }) => id)).toContain("Permit");
    expect(commercialSummary(reduced, standard).services.find(({ service }) => service.id === "Permit")?.supplierCost).toBe(500);
  });
});
