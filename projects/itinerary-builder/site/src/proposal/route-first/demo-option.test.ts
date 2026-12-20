import { afterEach, describe, expect, it, vi } from "vitest";
import { seedSupply } from "../../supply";
import { customerDocument, loadOperations, newOperationalProposal, operations, proposalWorkspaceStorageKey, readiness, shareableCommercialOptionIds } from "../l-model";
import { servicesForTier, tiersOf } from "../v4b/tiers-model";
import { addOption, renameOption } from "../v4j/options";
import { commercialSummary } from "../v4o/commercial";
import { tRajasthanId } from "../v4s/demo";
import { acrossRajasthanFamilyTripId, familyRouteFirstVersion, handoffKey, journeySample, routeFirstVersion, unifiedRouteFirstVersion, type RouteFirstIntake } from "./handoff";
import { legacyV5GFamilyTrip, v5gFamilyTripId } from "./family-trip-example";
import { roomPlanOf } from "../v4e/rooms-model";
import { acceptRouteFirstHandoff } from "./model";
import * as drafts from "./draft-storage";

const openWorkspace = (version: string) => vi.stubGlobal("location", {
  search: `?version=${version}&journeyLayout=editable-worksheet`,
});

describe("V5 G family trip example", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("opens with both priced options and keeps each child's bedding in both tiers", () => {
    openWorkspace(familyRouteFirstVersion);
    vi.stubGlobal("localStorage", { getItem: () => null });
    const { records, recovered } = loadOperations(undefined, null);
    expect(recovered).toBe(false);
    const proposal = records.find(({ id }) => id === v5gFamilyTripId)!;
    expect(proposal.title).toBe("Rajasthan Family Trip");

    const options = tiersOf(proposal);
    expect(options.map(({ name }) => name)).toEqual(["Standard", "Premium"]);
    const agarwalRoom = proposal.l!.rooms[0];
    const children = proposal.l!.travellers.filter(({ category }) => category === "Child");
    expect(children.map(({ age }) => age)).toEqual([8, 5]);
    expect(children.every(({ id }) => agarwalRoom.travellerIds.includes(id))).toBe(true);
    const roomsByOption = options.map(({ id }) => {
      const hotel = servicesForTier(proposal, id).find(({ customerStay }) => customerStay)!;
      return roomPlanOf(proposal, hotel)!;
    });
    expect(roomsByOption.map((rooms) => rooms.map(({ roomTypeName }) => roomTypeName))).toEqual([
      ["Deluxe Room", "Deluxe Room"], ["Premium Room", "Premium Room"],
    ]);
    for (const [room] of roomsByOption)
      expect(children.map(({ id }) => room.beds?.[id])).toEqual(["extra-bed", "cnb"]);
    const totals = [66000, 96000];
    for (const [index, { id }] of options.entries()) {
      const summary = commercialSummary(proposal, id);
      expect(summary).toMatchObject({ state: "priced", missing: 0, sellingTotal: totals[index] });
      expect(summary.margin).toBeGreaterThan(0);
      expect(readiness(proposal, { tierId: id })).toEqual([]);
      expect(summary.services.find(({ service }) => service.type === "Stay")?.manual?.stayCharges).toContainEqual({
        basis: "night", label: "Child extra bed", quantity: 1, rate: 300, kind: "guest-supplement",
      });
      expect(summary.services.find(({ service }) => service.type === "Extra")).toMatchObject({ required: false, supplierCost: 5400 });
    }
    expect(customerDocument(proposal).tiers?.map(({ quote }) => quote.total)).toEqual(totals);
  });

  it("publishes eight filled days, both families, and the same trip arrangements in each option", () => {
    openWorkspace(familyRouteFirstVersion);
    vi.stubGlobal("localStorage", { getItem: () => null });
    const { records } = loadOperations(undefined, null);
    const proposal = records.find(({ id }) => id === v5gFamilyTripId)!;
    const published = customerDocument(proposal, undefined, { today: "2026-08-15" });
    expect(published.families?.map(({ name }) => name)).toEqual(["Agarwal family", "Mehta family"]);
    expect(published.childAges).toEqual([8, 5]);
    expect(published.intro).toContain("Agarwal and Mehta families");
    expect(published.inclusions).toContain("one extra bed for the 8-year-old");
    expect(published.exclusions).toContain("optional Chokhi Dhani evening");
    expect(published.terms).toContain("Use the proposal reference when making a payment.");
    expect(published.customTerms?.map(({ title }) => title)).toEqual(["Important notes", "Cancellation policy"]);
    expect(published.customTerms?.every(({ content }) => content.trim().length > 0)).toBe(true);
    expect(published.cover).toContain("hawa-mahal-960.webp");

    for (const [index, tier] of published.tiers!.entries()) {
      expect(tier.days).toHaveLength(8);
      expect(tier.days?.every(({ title, description, location, services }) =>
        title && description && location === "Jaipur" && services.length > 0)).toBe(true);
      expect(tier.days?.[2].services.map(({ title }) => title)).toContain("Amber Fort");
      expect(tier.days?.[5].services).toContainEqual(expect.objectContaining({ title: "Optional Chokhi Dhani evening", optional: true }));
      expect(tier.transport.map(({ day, date, type }) => ({ day, date, type }))).toEqual([
        { day: 1, date: "2026-10-01", type: "Transfer" },
        { day: 2, date: "2026-10-02", type: "Transfer" },
        { day: 8, date: "2026-10-08", type: "Transfer" },
      ]);
      expect(tier.stays).toHaveLength(1);
      expect(tier.stays[0]).toMatchObject({
        roomType: index === 0 ? "Deluxe Room" : "Premium Room",
        rooms: 2, nights: 7, checkIn: "2026-10-01", checkOut: "2026-10-08",
        familyRooms: [
          { name: "Agarwal family", rooms: 1, extraBeds: ["a child"] },
          { name: "Mehta family", rooms: 1, extraBeds: [] },
        ],
      });
      const payments = tier.payments.payers.flatMap(({ scheduledSteps, steps }) => scheduledSteps ?? steps);
      expect(payments.map(({ amount }) => amount)).toEqual(index === 0 ? [16500, 33000, 16500] : [24000, 48000, 24000]);
      expect(payments.map(({ due }) => due)).toEqual([
        { kind: "on-acceptance" }, { kind: "before-travel", days: 30 }, { kind: "before-travel", days: 7 },
      ]);
    }
  });

  it("upgrades the original autosaved sample in place and preserves itinerary, content, or quote edits", () => {
    openWorkspace(familyRouteFirstVersion);
    const sparse = legacyV5GFamilyTrip();
    // Property order can change when a saved workspace is exported and restored.
    const reordered = Object.fromEntries(Object.entries(sparse).reverse());
    const loaded = loadOperations(undefined, JSON.stringify([reordered])).records;
    const upgraded = loaded.filter(({ id }) => id === v5gFamilyTripId);
    expect(upgraded).toHaveLength(1);
    expect(upgraded[0].days[1].title).toBe("The Pink City");
    expect(upgraded[0].l?.rooms).toEqual(sparse.l?.rooms);
    expect(loadOperations(undefined, JSON.stringify(loaded)).records.find(({ id }) => id === v5gFamilyTripId)).toEqual(
      JSON.parse(JSON.stringify(upgraded[0])),
    );

    const itinerary = legacyV5GFamilyTrip();
    itinerary.days[2].title = "Visit relatives";
    const content = { ...sparse, inclusions: "Breakfast and family dinners" };
    const quote = legacyV5GFamilyTrip();
    const packagePrice = quote.commercialOptions!.base.price!;
    if (packagePrice.mode !== "package") throw new Error("Expected a fixed package price");
    packagePrice.amount = 67000;
    for (const edited of [itinerary, content, quote]) {
      const restored = loadOperations(undefined, JSON.stringify([edited])).records.find(({ id }) => id === v5gFamilyTripId);
      expect(restored).toEqual(JSON.parse(JSON.stringify(edited)));
    }
  });

  it("adds the example to existing V5 G drafts and keeps edits to its saved copy", () => {
    openWorkspace(unifiedRouteFirstVersion);
    const { records: previous } = loadOperations(undefined, null);
    expect(previous.some(({ id }) => id === v5gFamilyTripId)).toBe(false);

    openWorkspace(familyRouteFirstVersion);
    const loaded = loadOperations(undefined, JSON.stringify(previous)).records;
    expect(loaded.filter(({ id }) => id === v5gFamilyTripId)).toHaveLength(1);
    const changed = loaded.map((row) => row.id === v5gFamilyTripId ? { ...row, title: "My family trip" } : row);
    const next = loadOperations(undefined, JSON.stringify(changed)).records;
    expect(next.filter(({ id }) => id === v5gFamilyTripId).map(({ title }) => title)).toEqual(["My family trip"]);
  });
});

describe("V5 G Across Rajasthan copy", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("keeps both original records and copies Maya's route and priced services into a new, shareable trip", () => {
    openWorkspace(familyRouteFirstVersion);
    vi.stubGlobal("localStorage", { getItem: () => null });
    const { records, recovered } = loadOperations(seedSupply(), null);
    expect(recovered).toBe(false);
    const source = records.find(({ id }) => id === tRajasthanId)!;
    const copy = records.find(({ id }) => id === acrossRajasthanFamilyTripId)!;
    expect(records.some(({ id }) => id === v5gFamilyTripId)).toBe(true);
    expect(source.title).toBe("Across Rajasthan, from forts to lakes");
    expect(copy.client).toBe("Maya Mehta");
    expect(copy.route).toEqual(source.route);
    expect(copy.route?.stops.map(({ city }) => city)).toEqual(["Jaipur", "Ajmer", "Pushkar", "Jodhpur", "Ranakpur", "Udaipur"]);
    expect(copy.days).toHaveLength(9);
    expect(copy.l?.families?.map(({ name }) => name)).toEqual(["Maya's family", "Arjun's family"]);
    expect(operations(copy).versions).toHaveLength(0);
    expect(copy.terms).toBe("");
    expect(copy.exclusions.split("\n")).toHaveLength(3);

    const options = tiersOf(copy);
    expect(options.map(({ name }) => name)).toEqual(["Standard", "Premium"]);
    expect(shareableCommercialOptionIds(copy)).toEqual(options.map(({ id }) => id));
    const expectedPrices = [546_317, 1_681_307];
    expect(expectedPrices[0]).toBe(commercialSummary(source, tiersOf(source)[0].id).sellingTotal);
    const document = customerDocument(copy, undefined, { today: "2026-12-05" });
    for (const [index, option] of options.entries()) {
      const summary = commercialSummary(copy, option.id);
      expect(summary).toMatchObject({
        state: "priced", missing: 0, sellingTotal: expectedPrices[index],
      });
      expect(summary.services.find(({ service }) => service.id.startsWith("aravalli-drive"))).toMatchObject({
        supplierCost: 0, manual: { coveredByServiceId: expect.stringMatching(/^jodhpur-drive/) },
      });
      expect(readiness(copy, { tierId: option.id })).toEqual([]);
      const customerOption = document.tiers?.find(({ id }) => id === option.id);
      expect(customerOption).toMatchObject({ quote: { total: expectedPrices[index] } });
      expect(customerOption?.stays).toHaveLength(5);
      expect(customerOption?.transport).toHaveLength(6);
    }
    expect(document.title).toBe(copy.title);
    expect(document.exclusions).toBe(copy.exclusions);
  });

  it("preserves edits to the copy and offers it only in V5 G", () => {
    openWorkspace(unifiedRouteFirstVersion);
    vi.stubGlobal("localStorage", { getItem: () => null });
    const f = loadOperations(seedSupply(), null).records;
    expect(f.some(({ id }) => id === acrossRajasthanFamilyTripId)).toBe(false);

    openWorkspace(familyRouteFirstVersion);
    const added = loadOperations(seedSupply(), JSON.stringify(f)).records;
    const edited = added.map((record) => record.id === acrossRajasthanFamilyTripId ? { ...record, exclusions: "Flights only." } : record);
    const loaded = loadOperations(seedSupply(), JSON.stringify(edited)).records.filter(({ id }) => id === acrossRajasthanFamilyTripId);
    expect(loaded).toHaveLength(1);
    expect(loaded[0].exclusions).toBe("Flights only.");
  });
});

describe("V5 F initial proposal options", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

  it("starts Rajasthan with one priced Standard option and saves staff-created options independently of V5 E", () => {
    const stored = new Map<string, string>();
    vi.stubGlobal("localStorage", { getItem: (key: string) => stored.get(key) ?? null });

    openWorkspace(routeFirstVersion);
    const previousKey = proposalWorkspaceStorageKey();
    const previous = loadOperations().records.find(({ id }) => id === tRajasthanId)!;
    expect(tiersOf(previous).map(({ name }) => name)).toEqual(["Comfort", "Premium"]);
    stored.set(previousKey, JSON.stringify([previous]));

    openWorkspace(unifiedRouteFirstVersion);
    const key = proposalWorkspaceStorageKey();
    const { records, recovered } = loadOperations(seedSupply());
    expect(recovered).toBe(false);
    expect(key).not.toBe(previousKey);
    expect(records.every((record) => tiersOf(record).map(({ name }) => name).join() === "Standard")).toBe(true);
    const draft = records.find(({ id }) => id === journeySample)!;
    const standard = tiersOf(draft)[0];
    expect(operations(draft).versions).toHaveLength(0);
    expect(shareableCommercialOptionIds(draft)).toEqual([standard.id]);
    expect(commercialSummary(draft, standard.id)).toMatchObject({ state: "priced", missing: 0 });
    expect(customerDocument(draft).tiers?.map(({ name }) => name)).toEqual(["Standard"]);
    expect(servicesForTier(draft).map(({ id }) => id)).toEqual(servicesForTier(previous, "comfort").map(({ id }) => id));

    const renamed = renameOption(draft, standard.id, "Comfort");
    const changed = addOption(renamed, { name: "Premium", from: standard.id });
    const premium = tiersOf(changed)[1];
    expect(servicesForTier(changed, premium.id)).toEqual(servicesForTier(changed, standard.id));
    expect(commercialSummary(changed, premium.id).supplierTotal).toBe(commercialSummary(draft, standard.id).supplierTotal);
    expect(shareableCommercialOptionIds(changed)).toEqual([standard.id]);
    stored.set(key, JSON.stringify([changed]));

    expect(loadOperations().records.find(({ id }) => id === journeySample)).toEqual(changed);
    expect(stored.get(previousKey)).toBe(JSON.stringify([previous]));
  });

  it("uses the same isolated records with or without the worksheet query and starts new drafts with Standard", async () => {
    const local = new Map<string, string>();
    const session = new Map<string, string>();
    const asStorage = (data: Map<string, string>) => ({
      getItem: (key: string) => data.get(key) ?? null,
      setItem: (key: string, value: string) => { data.set(key, value); },
      removeItem: (key: string) => { data.delete(key); },
    });
    vi.stubGlobal("localStorage", asStorage(local));
    vi.stubGlobal("sessionStorage", asStorage(session));
    openWorkspace(routeFirstVersion);
    const previousKey = proposalWorkspaceStorageKey();
    openWorkspace(unifiedRouteFirstVersion);
    const key = proposalWorkspaceStorageKey();
    vi.stubGlobal("location", { search: `?version=${unifiedRouteFirstVersion}` });
    expect(proposalWorkspaceStorageKey()).toBe(key);
    expect(key).not.toBe(previousKey);
    expect(tiersOf(newOperationalProposal()).map(({ name }) => name)).toEqual(["Standard"]);

    const intake: RouteFirstIntake = {
      id: "f-handoff", queryId: "f-query", manualDays: true,
      request: {
        leadName: "Test Traveller", phone: "", email: "", destination: "Kerala", startingLocation: "Kochi",
        adults: "2", infants: "0", childAges: [], rooms: "1", adultExtraBeds: "0", childExtraBeds: "0",
        childrenWithoutBed: "0", vehicles: "", assignee: "Anjali Nair", startDate: "2027-02-06", endDate: "2027-02-10",
      },
    };
    session.set(handoffKey(intake.id), JSON.stringify(intake));
    const write = vi.spyOn(drafts, "writeRouteFirstDraft").mockResolvedValue(true);
    const snapshot = await acceptRouteFirstHandoff(intake.id, null);
    expect(write).toHaveBeenCalledWith(key, null, snapshot);
    const draft = loadOperations(undefined, snapshot).records.find(({ id }) => id === intake.id)!;
    expect(tiersOf(draft).map(({ name }) => name)).toEqual(["Standard"]);
    expect(local.has(previousKey)).toBe(false);
    expect(session.has(handoffKey(intake.id))).toBe(false);
  });
});
