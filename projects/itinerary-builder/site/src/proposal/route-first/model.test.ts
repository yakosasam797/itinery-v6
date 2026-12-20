import { describe, expect, it, vi } from "vitest";
import { appendRouteDay, applyRouteFirstEdit, proposalFromRouteFirst, routeDayContext, saveRouteSetup, stayWindow } from "./model";
import { dateAt } from "../direction-model";
import type { RouteFirstHandoff } from "./handoff";
import { isOperationalProposal } from "../operations-model";
import { withoutService } from "../itinerary-timeline-model";
import { commercialRateCandidate, commercialSummary, setCommercialManual, setCommercialRate } from "../v4o/commercial";
import { oRajasthanProposal, withRajasthanRateCard } from "../v4o/demo";
import { calculateTransportCost, transportQuoteDraft } from "../v4s/transport-cost";
import { setRouteHires } from "./transport";
import { accommodationWorksheet, transportWorksheet } from "./journey/arrangement-model";
import { editAccommodationCell, editTransportCell } from "./journey/inline-arrangement-model";
import { applyDayCopy, dayCopyOverrides, suggestedDayCopy } from "./journey/day-location-copy";
import { proposalForTier, tiersOf } from "../v4b/tiers-model";

const handoff: RouteFirstHandoff = {
  id: "sample-kerala",
  queryId: "query-kerala",
  route: {
    startDate: "2026-10-01",
    pickup: "Kochi Airport",
    dropOff: "Kochi Airport",
    stops: [
      { id: "munnar-first", city: "Munnar", nights: 2 },
      { id: "munnar-second", city: "Munnar", nights: 1 },
      { id: "alappuzha", city: "Alappuzha", nights: 1 },
    ],
  },
  request: {
    leadName: "Sample Traveller", phone: "9000000000", email: "traveller@example.test",
    destination: "Kerala", startingLocation: "Mumbai", adults: "2", infants: "1", childAges: ["8", "12"], rooms: "2",
    adultExtraBeds: "1", childExtraBeds: "1", childrenWithoutBed: "1", assignee: "Ravi Verma", vehicles: "1 × Innova",
    startDate: "2026-10-01", endDate: "2026-10-05",
  },
};

describe("route-first proposal", () => {
  it("uses stop cities for planning while keeping the pickup and drop-off exact", () => {
    const { route: _, ...intake } = handoff;
    const pending = proposalFromRouteFirst({ ...intake, manualDays: true });
    const planned = { ...pending, ...saveRouteSetup(pending, {
      ...pending.routeSetup!, pickup: "Jaipur", dropOff: "Udaipur Airport", sameDropOff: false,
      stops: [{ id: "first", city: "Jaipur", nights: 2 }, { id: "last", city: "Udaipur", nights: 2 }],
    }, { inheritLocations: true }) };
    expect(planned.days.map(({ location }) => location)).toEqual(["Jaipur", "Jaipur", "Udaipur", "Udaipur", "Udaipur"]);
    expect(planned.route).toMatchObject({ startCity: "Jaipur", endCity: "Udaipur Airport", finalDayCity: "Udaipur" });
    expect(stayWindow(planned, planned.days[2].id)).toMatchObject({ city: "Udaipur", nights: 2 });
    const hire = planned.days[0].services.find(({ type }) => type === "Transfer")!;
    expect(planned.operations?.facts[hire.id]).toMatchObject({
      startDay: 1, endDay: 5, pickup: "Jaipur", dropoff: "Udaipur Airport via Udaipur",
    });
  });

  it("updates an inherited city on route edits and preserves a custom day location", () => {
    const { route: _, ...intake } = handoff;
    const pending = proposalFromRouteFirst({ ...intake, manualDays: true });
    const draft = {
      ...pending.routeSetup!, pickup: "Jaipur", dropOff: "Jaipur", sameDropOff: true,
      stops: [{ id: "first", city: "Jaipur", nights: 2 }, { id: "last", city: "Udaipur", nights: 2 }],
    };
    const saved = { ...pending, ...saveRouteSetup(pending, draft, { inheritLocations: true }) };
    saved.days[1] = { ...saved.days[1], location: "Amber Fort" };
    const next = saveRouteSetup(saved, { ...draft, stops: [draft.stops[0], { ...draft.stops[1], city: "Jodhpur" }] },
      { inheritLocations: true });
    expect(next.days?.map(({ location }) => location)).toEqual(["Jaipur", "Amber Fort", "Jodhpur", "Jodhpur", "Jodhpur"]);
  });

  it("fills known location copy and only replaces fields staff have left automatic", () => {
    const first = suggestedDayCopy("Jaipur");
    expect(first).toMatchObject({ title: "First light in the Pink City", image: expect.stringContaining("hawa-mahal") });
    const current = { ...first, title: "Our own title", image: "" };
    const overrides = dayCopyOverrides({ ...current, id: "day", services: [], locationCopyOverrides: ["title", "image"] });
    expect(applyDayCopy(current, "Jod", overrides)).toMatchObject({ title: "Our own title", description: "", image: "" });
    expect(applyDayCopy(current, "Jodhpur", overrides)).toMatchObject({
      title: "Our own title", description: expect.stringContaining("Mehrangarh"), image: "",
    });
  });

  it("carries family names, travellers, room ownership and bedding from intake into the proposal", () => {
    const groups = [
      { id: "rao", name: "Rao family", adults: "4", childAges: ["7"], infants: "0", rooms: "2",
        adultExtraBeds: "1", childExtraBeds: "1", childrenWithoutBed: "0" },
      { id: "shah", name: "Shah family", adults: "3", childAges: ["12"], infants: "1", rooms: "1",
        adultExtraBeds: "0", childExtraBeds: "0", childrenWithoutBed: "1" },
    ];
    const proposal = proposalFromRouteFirst({ ...handoff, request: { ...handoff.request, families: groups } });
    expect(proposal).toMatchObject({ travelers: 10, children: 2, infants: 1, rooms: 3, lRoomsPlanned: true });
    expect(proposal.l?.families).toEqual(groups.map(({ id, name }) => ({ id, name })));
    expect(proposal.l?.billing).toBe("lead");
    const travellers = proposal.l!.travellers;
    expect(travellers.filter(({ familyId }) => familyId === "rao")).toHaveLength(5);
    expect(travellers.filter(({ familyId }) => familyId === "shah")).toHaveLength(5);
    expect(travellers.filter(({ name }) => name)).toMatchObject([{ familyId: "rao", name: handoff.request.leadName }]);
    const rooms = proposal.l!.rooms;
    expect(rooms.map(({ familyId }) => familyId)).toEqual(["rao", "rao", "shah"]);
    expect(rooms.flatMap(({ travellerIds }) => travellerIds).sort()).toEqual(travellers.map(({ id }) => id).sort());
    for (const room of rooms) {
      expect(travellers.filter(({ id }) => room.travellerIds.includes(id)).every(({ familyId }) => familyId === room.familyId)).toBe(true);
    }
    const shahChild = travellers.find(({ category, familyId }) => category === "Child" && familyId === "shah")!;
    expect(rooms[2].beds?.[shahChild.id]).toBe("cnb");
    const raoBeds = rooms.slice(0, 2).flatMap(({ beds }) => Object.values(beds ?? {}));
    expect(raoBeds.filter((bed) => bed === "extra-bed")).toHaveLength(2);
  });

  it("edits a stay in one option, preserving the other option's dates and rate", () => {
    const proposal = proposalFromRouteFirst(handoff);
    const [base] = tiersOf(proposal);
    proposal.tiers = [base, { ...base, id: "premium", name: "Premium" }];
    const hotel = { id: "hill-hotel", type: "Stay", title: "Hill hotel", layout: "text" as const, optional: false,
      description: "", image: "", time: "", price: 0, cost: 0, internalNote: "",
      customerStay: { checkIn: "2026-10-01", checkOut: "2026-10-03", rooms: 2, roomType: "Deluxe", mealPlan: "Breakfast" } };
    proposal.days[0].services.push(hotel);
    const withQuote = (optionId: string) => setCommercialManual(proposal, optionId, hotel.id, { supplier: "Hotel", amount: 2500, currency: "INR" });
    Object.assign(proposal, withQuote("base"));
    Object.assign(proposal, withQuote("premium"));
    const row = accommodationWorksheet(proposal, proposalForTier(proposal, "base")).rows.find(({ id }) => id === hotel.id)!;
    expect(() => editAccommodationCell(proposal, "base", row, "check-out", "2026-10-01")).toThrow(/after check-in/);
    const edited = editAccommodationCell(proposal, "base", row, "check-in", "2026-10-02")!;
    expect(edited.id).not.toBe(hotel.id);
    const moved = accommodationWorksheet(edited.proposal, proposalForTier(edited.proposal, "base")).rows.find(({ id }) => id === edited.id)!;
    expect(moved).toMatchObject({ dayId: proposal.days[1].id, checkIn: "2026-10-02", checkOut: "2026-10-03", nights: 1 });
    expect(commercialSummary(edited.proposal, "base").services.find(({ service }) => service.id === edited.id)?.supplierCost).toBeNull();
    expect(commercialSummary(edited.proposal, "premium").services.find(({ service }) => service.id === hotel.id)?.supplierCost).toBe(2500);
    expect(proposalForTier(edited.proposal, "premium").days[0].services).toContainEqual(expect.objectContaining({ id: hotel.id, customerStay: hotel.customerStay }));
  });

  it("saves the vehicle and units together with the selected option's capacity", () => {
    const proposal = proposalFromRouteFirst(handoff);
    const [base] = tiersOf(proposal);
    proposal.tiers = [base, { ...base, id: "premium", name: "Premium" }];
    const [row] = transportWorksheet(proposalForTier(proposal, "base"), "base");
    const edited = editTransportCell(proposal, "base", row, "vehicle", "Sedan", [{ name: "Sedan", units: 2, seatsPerVehicle: 4 }])!;
    const [own] = transportWorksheet(proposalForTier(edited.proposal, "base"), "base");
    const [other] = transportWorksheet(proposalForTier(edited.proposal, "premium"), "premium");
    expect(edited.id).toBe(own.service.id);
    expect(own).toMatchObject({ vehicle: "Sedan", units: 2, service: { vehicle: { seats: 8 } } });
    expect(other).toMatchObject({ vehicle: "Innova", units: 1, service: { id: row.service.id, vehicle: { seats: 6 } } });
  });

  it("keeps the saved vehicle and its inventory link when the picker only changes units", () => {
    const proposal = proposalFromRouteFirst(handoff);
    const [original] = transportWorksheet(proposal, "base");
    Object.assign(original.service, {
      vehicle: { ...original.service.vehicle, type: "innova" },
      inventoryItemId: "saved-innova",
      photo: "/vehicles/innova.jpg",
    });
    const [row] = transportWorksheet(proposal, "base");
    expect(row.vehicle).toBe("innova");
    const changed = editTransportCell(proposal, "base", row, "vehicle", row.vehicle, [{ name: row.vehicle, units: 2, seatsPerVehicle: 6 }])!;
    expect(transportWorksheet(changed.proposal, "base")[0]).toMatchObject({
      vehicle: "innova", units: 2,
      service: { inventoryItemId: "saved-innova", photo: "/vehicles/innova.jpg", vehicle: { seats: 12 } },
    });
  });

  it("keeps mixed quantities on one leg through route, date and tier edits", () => {
    const proposal = proposalFromRouteFirst(handoff);
    const [base] = tiersOf(proposal);
    proposal.tiers = [base, { ...base, id: "premium", name: "Premium" }];
    const rows = (p: typeof proposal, optionId = "base") => transportWorksheet(proposalForTier(p, optionId), optionId);
    const [row] = rows(proposal);
    const fleet = [{ name: "Sedan", units: 1, seatsPerVehicle: 4 }, { name: "Innova", units: 2, seatsPerVehicle: 6 }];
    const saved = editTransportCell(proposal, "base", row, "vehicle", row.vehicle, fleet)!;
    const [mixed] = rows(saved.proposal);
    expect(rows(saved.proposal)).toHaveLength(rows(proposal).length);
    expect(mixed).toMatchObject({ vehicle: "1 × Sedan + 2 × Innova", units: 3, service: { vehicle: { seats: 16, fleet } } });
    expect(saved.proposal.l?.selections[saved.id].vehicles).toBe(3);
    expect(saved.proposal.operations?.facts[saved.id].quantity).toBe(3);
    expect(rows(saved.proposal, "premium")[0].service.vehicle?.fleet).toBeUndefined();
    expect(editTransportCell(saved.proposal, "base", mixed, "vehicle", mixed.vehicle, [...fleet].reverse())).toBeUndefined();
    const { proposal: renamed } = editTransportCell(saved.proposal, "base", mixed, "route", "Airport → City hotel")!;
    const updated = rows(renamed).find(({ service }) => service.id === saved.id)!;
    const { proposal: moved, id } = editTransportCell(renamed, "base", updated, "date", "2026-10-02")!;
    expect(rows(moved).find(({ service }) => service.id === id)).toMatchObject({ route: "Airport → City hotel", checkIn: "2026-10-02",
      service: { vehicle: { seats: 16, fleet } } });
    const { proposal: single } = editTransportCell(saved.proposal, "base", mixed, "units", "3", [fleet[1]])!;
    const [innova] = rows(single);
    expect(innova).toMatchObject({ vehicle: "Innova", units: 2, service: { vehicle: { seats: 12 } } });
    expect(innova.service.vehicle?.fleet).toBeUndefined();
  });

  it("opens the working draft before there is a route and fills that draft when planning is complete", () => {
    const { route, ...intake } = handoff;
    const draft = proposalFromRouteFirst(intake);
    expect(isOperationalProposal(draft)).toBe(true);
    expect(draft.routeSetup).toMatchObject({ startDate: intake.request.startDate, endDate: intake.request.endDate });
    expect(stayWindow(draft, draft.days[0].id)).toBeUndefined();
    const planned = { ...draft, ...saveRouteSetup(draft, { ...draft.routeSetup!, ...route, sameDropOff: true }) };
    expect(planned.id).toBe(draft.id);
    expect(planned.routeSetup).toBeUndefined();
    expect(planned.days).toHaveLength(5);
    expect(isOperationalProposal(planned)).toBe(true);
  });

  it("carries the intake into the V4 data model and keeps adjoining stops separate", () => {
    const proposal = proposalFromRouteFirst(handoff);
    expect(isOperationalProposal(proposal)).toBe(true);
    expect(proposal.days.map(({ location }) => location)).toEqual(["Munnar", "Munnar", "Munnar", "Alappuzha", "Kochi Airport"]);
    expect(proposal.days[0]).toMatchObject({ title: "Arrive in Munnar", image: expect.stringMatching(/munnar/) });
    expect(proposal.l?.travellers.map(({ category }) => category)).toEqual(["Adult", "Adult", "Child", "Child", "Infant"]);
    expect(proposal.l?.rooms.flatMap(({ beds }) => Object.values(beds ?? {})).sort())
      .toEqual(["cnb", "extra-bed", "extra-bed", "own", "shares"]);
    expect(stayWindow(proposal, proposal.days[1].id)).toMatchObject({
      dayId: proposal.days[0].id, nights: 2, checkIn: "2026-10-01", checkOut: "2026-10-03",
    });
    expect(stayWindow(proposal, proposal.days[2].id)).toMatchObject({
      dayId: proposal.days[2].id, nights: 1, checkIn: "2026-10-03", checkOut: "2026-10-04",
    });
    expect(stayWindow(proposal, proposal.days[4].id)).toBeUndefined();
  });

  it("opens dated but blank B days while the route supplies hotel and transport context", () => {
    const { route, ...intake } = handoff;
    const draft = proposalFromRouteFirst({ ...intake, manualDays: true });
    const setup = { ...draft.routeSetup!, ...route, sameDropOff: true };
    const proposal = { ...draft, ...saveRouteSetup(draft, setup) };
    expect(proposal.routeDayAuthoring).toBe("manual");
    expect(proposal.days).toHaveLength(5);
    proposal.days.forEach((day) => expect(day).toMatchObject({ location: "", title: "", description: "", image: "" }));
    expect(proposal.days.map((_, index) => dateAt(proposal.start, index))).toEqual([
      "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04", "2026-10-05",
    ]);
    expect(proposal.days.map(({ id }) => routeDayContext(proposal, id))).toEqual([
      "Munnar", "Munnar", "Munnar", "Alappuzha", "Kochi Airport",
    ]);
    expect(stayWindow(proposal, proposal.days[0].id)).toMatchObject({ city: "Munnar", checkIn: "2026-10-01", checkOut: "2026-10-03" });
    const [hire] = proposal.days[0].services;
    expect(proposal.operations?.facts[hire.id]).toMatchObject({ pickup: "Kochi Airport", startDay: 1, endDay: 5 });
    expect(isOperationalProposal(proposal)).toBe(true);
    expect(proposalFromRouteFirst({ ...handoff, manualDays: true }).days[0]).toMatchObject({ location: "", title: "", description: "", image: "" });
  });

  it("keeps authored B days when resaving or extending the route and protects removed day edits", () => {
    const proposal = proposalFromRouteFirst({ ...handoff, manualDays: true });
    const original = { ...proposal.days[0], title: "Tea estate walk", description: "Meet the guide at 8.", location: "Mattupetty", image: "/mattupetty.jpg",
      plan: [{ id: "tea-estate", title: "Tea estate", description: "", time: "08:00" }] };
    proposal.days[0] = original;
    const draft = { ...handoff.route, endDate: handoff.request.endDate, sameDropOff: true };
    expect(saveRouteSetup(proposal, draft).days?.[0]).toEqual(original);
    const longer = saveRouteSetup(proposal, { ...draft, endDate: "2026-10-06", stops: draft.stops.map((stop) =>
      stop.id === "alappuzha" ? { ...stop, nights: 2 } : stop) });
    expect(longer.days?.[0]).toEqual(original);
    expect(longer.days?.[4]).toMatchObject({ location: "", title: "", description: "", image: "" });
    expect(longer.days?.[5].id).toBe(proposal.days[4].id);
    const extendedStay = saveRouteSetup(proposal, { ...draft, endDate: "2026-10-06", stops: draft.stops.map((stop) =>
      stop.id === "munnar-first" ? { ...stop, nights: 3 } : stop) });
    expect(extendedStay.days?.[0]).toEqual(original);
    expect(extendedStay.days?.[2]).toMatchObject({ location: "", title: "", description: "", image: "" });
    expect(() => saveRouteSetup(proposal, { ...draft, endDate: "2026-10-03", stops: draft.stops.slice(1) })).toThrow(/Review the services on Day 1/);
    proposal.days[0] = { ...original, plan: undefined };
    expect(() => saveRouteSetup(proposal, { ...draft, endDate: "2026-10-03", stops: draft.stops.slice(1) })).toThrow(/Review the edits on Day 1/);
  });

  it("keeps B hotel and transport supplier quotes when staff enter an itinerary location", () => {
    const proposal = proposalFromRouteFirst({ ...handoff, manualDays: true });
    const hire = proposal.days[0].services[0];
    proposal.days[0].services.push({ id: "hill-hotel", type: "Stay", title: "Hill hotel", layout: "text", optional: false,
      description: "", image: "", time: "", price: 0, cost: 0, internalNote: "",
      customerStay: { checkIn: "2026-10-01", checkOut: "2026-10-03", rooms: 2, roomType: "Deluxe", mealPlan: "Breakfast" } });
    const withHire = { ...proposal, ...setCommercialManual(proposal, "base", hire.id, { supplier: "Driver", amount: 8000, currency: "INR" }) };
    const priced = { ...withHire, ...setCommercialManual(withHire, "base", "hill-hotel", { supplier: "Hotel supplier", amount: 2500, currency: "INR" }) };
    const edited = { ...priced, days: priced.days.map((day, index) => index === 0 ? { ...day, location: "Mattupetty" } : day) };
    expect(commercialSummary(edited).supplierTotal).toBe(10_500);
    expect(routeDayContext(edited, edited.days[0].id)).toBe("Munnar");
    expect(() => saveRouteSetup(edited, { ...handoff.route, endDate: handoff.request.endDate, sameDropOff: true, stops: handoff.route.stops.map((stop, index) =>
      index === 0 ? { ...stop, city: "Thekkady" } : stop) })).toThrow(/Review the services on Day 1/);
  });

  it("opens a same-day trip without an overnight stay", () => {
    const proposal = proposalFromRouteFirst({ ...handoff, route: { ...handoff.route, stops: [] } });
    expect(isOperationalProposal(proposal)).toBe(true);
    expect(proposal.days).toHaveLength(1);
    expect(stayWindow(proposal, proposal.days[0].id)).toBeUndefined();
  });

  it("appends a blank dated day while keeping the existing departure, services and prices in place", () => {
    const draft = proposalFromRouteFirst({ ...handoff, manualDays: true });
    const [hire] = draft.days[0].services;
    const originalEnd = draft.days.at(-1)!;
    const departure = { ...hire, id: "airport-transfer", title: "Airport departure" };
    originalEnd.title = "Leave for Kochi Airport";
    originalEnd.services.push(departure);
    const pricedHire = { ...draft, ...setCommercialManual(draft, "base", hire.id, { supplier: "Driver", amount: 8000, currency: "INR" }) };
    const proposal = { ...pricedHire, ...setCommercialManual(pricedHire, "base", departure.id, { supplier: "Transfer supplier", amount: 1500, currency: "INR" }) };

    const extended = { ...proposal, ...appendRouteDay(proposal) };
    const appended = extended.days.at(-1)!;
    expect(isOperationalProposal(extended)).toBe(true);
    expect(extended.days.slice(0, -1)).toEqual(proposal.days);
    expect(extended.days[4].services).toEqual([departure]);
    expect(appended).toMatchObject({ title: "", location: "", description: "", image: "", services: [] });
    expect(dateAt(extended.start, extended.days.length - 1)).toBe("2026-10-06");
    expect(extended.requestedDays).toBe(6);
    expect(extended.route).toEqual(extended.requestedRoute);
    expect(extended.route?.stops.at(-1)).toMatchObject({ city: "Kochi Airport", nights: 1 });
    expect(routeDayContext(extended, appended.id)).toBe("Kochi Airport");
    expect(stayWindow(extended, originalEnd.id)).toMatchObject({ checkIn: "2026-10-05", checkOut: "2026-10-06" });
    expect(extended.operations?.facts[hire.id].endDay).toBe(5);
    expect(commercialSummary(extended).supplierTotal).toBe(9500);
  });

  it("adds the first overnight of a saved same-day trip to the existing stop", () => {
    const proposal = proposalFromRouteFirst({ ...handoff, route: { ...handoff.route, stops: [] } });
    const extended = { ...proposal, ...appendRouteDay(proposal) };
    expect(extended.route?.stops).toEqual([{ ...proposal.route!.stops[0], nights: 1 }]);
    expect(stayWindow(extended, proposal.days[0].id)).toMatchObject({ city: handoff.route.dropOff, nights: 1 });
    expect(stayWindow(extended, extended.days[1].id)).toBeUndefined();
  });

  it("requires a saved route and respects the 60-day limit", () => {
    const { route, ...intake } = handoff;
    expect(() => appendRouteDay(proposalFromRouteFirst(intake))).toThrow("Save the route");

    const proposal = proposalFromRouteFirst({ ...handoff, manualDays: true,
      route: { ...route, stops: [{ id: "munnar", city: "Munnar", nights: 59 }] },
    });
    expect(() => appendRouteDay(proposal)).toThrow("60 days");
  });

  it("keeps untouched days and blocks moving priced or booked service dates", () => {
    const proposal = proposalFromRouteFirst(handoff);
    const route = proposal.route!;
    const shortened = { ...route, stops: route.stops.slice(0, 2) };
    expect(applyRouteFirstEdit(proposal, shortened, proposal.start).days?.[1].id).toBe(proposal.days[1].id);
    proposal.days[0].services.push({
      id: "stay", title: "Sample hotel", type: "Stay", description: "", image: "", time: "", price: 0, cost: 1200,
      layout: "text", internalNote: "", optional: false,
    });
    expect(() => applyRouteFirstEdit(proposal, route, "2026-10-02")).toThrow(/Review the services on Day 1/);
  });

  it("preserves day stops and authored day locations when saving a completed route", () => {
    const setup = { ...handoff.route, endDate: handoff.request.endDate, sameDropOff: true,
      stops: [{ id: "day-stop", city: "Kochi", nights: 0 }, ...handoff.route.stops] };
    const proposal = proposalFromRouteFirst({ ...handoff, route: setup });
    proposal.days[1] = { ...proposal.days[1], location: "Mattupetty", description: "Walk around the lake." };
    const patch = saveRouteSetup(proposal, setup);
    expect(patch.requestedRoute?.stops).toEqual(setup.stops);
    expect(patch.days?.[1]).toEqual(proposal.days[1]);
  });

  it("adds each requested vehicle class once with the planned dates and keeps billing in Costing", () => {
    const { route, ...intake } = handoff;
    const draft = proposalFromRouteFirst({ ...intake, request: { ...intake.request,
      transport: [{ type: "innova", quantity: 2 }, { type: "sedan", quantity: 1 }] } });
    expect(draft.days.flatMap(({ services }) => services)).toHaveLength(0);
    const setup = { ...draft.routeSetup!, ...route, sameDropOff: true };
    const planned = { ...draft, ...saveRouteSetup(draft, setup) };
    const services = planned.days.flatMap(({ services }) => services);
    expect(services.map(({ type, vehicle }) => [type, vehicle?.type])).toEqual([
      ["Transfer", "2 × Innova"], ["Transfer", "1 × Sedan"],
    ]);
    const first = services[0];
    expect(planned.operations?.facts[first.id]).toMatchObject({
      startDay: 1, endDay: 5, pickup: "Kochi Airport", dropoff: "Kochi Airport via Munnar, Alappuzha", quantity: 2,
    });
    const transport = { ...transportQuoteDraft(planned, first), pricing: { kind: "fixed" as const, rate: 4750, fees: 500 } };
    expect(transport.vehicle).toMatchObject({ model: "Innova", count: 2, seatsPerVehicle: 6 });
    const amount = calculateTransportCost(transport)!;
    const priced = { ...planned, ...setCommercialManual(planned, "base", first.id, { supplier: "Driver", amount, transport, currency: "INR" }) };
    expect(commercialSummary(priced).supplierTotal).toBe(10_000);
    const unchanged = { ...priced, ...saveRouteSetup(priced, setup) };
    expect(commercialSummary(unchanged).services).toHaveLength(2);
    expect(commercialSummary(unchanged).supplierTotal).toBe(10_000);
    const changed = { ...priced, ...saveRouteSetup(priced, { ...setup, pickup: "Ernakulam Station" }) };
    expect(changed.operations?.facts[first.id]?.pickup).toBe("Ernakulam Station");
    expect(commercialSummary(changed).services.map(({ service }) => service.id)).toEqual(services.map(({ id }) => id));
    expect(commercialSummary(changed).missing).toBe(2);
  });

  it("keeps removed hires out of route edits and starts a fresh quote if a vehicle is re-added", () => {
    const proposal = proposalFromRouteFirst(handoff);
    const hire = proposal.days[0].services[0];
    const priced = { ...proposal, ...setCommercialManual(proposal, "base", hire.id, { supplier: "Driver", amount: 8000, currency: "INR" }) };
    const removed = { ...priced, ...withoutService(priced, priced.days[0].id, hire.id) };
    const routeEdited = { ...removed, ...saveRouteSetup(removed, {
      ...handoff.route, endDate: handoff.request.endDate, sameDropOff: true,
    }) };
    expect(commercialSummary(routeEdited).services).toHaveLength(0);
    const readded = { ...routeEdited, ...setRouteHires(routeEdited, [{ type: "innova", quantity: 1 }]) };
    const [row] = commercialSummary(readded).services;
    expect(row.service.id).not.toBe(hire.id);
    expect(row.supplierCost).toBeNull();
  });

  it("leaves an optional empty transport choice open for a staff recommendation", () => {
    const proposal = proposalFromRouteFirst({ ...handoff, request: { ...handoff.request, transport: [] } });
    expect(proposal.routeVehicles).toEqual([]);
    expect(commercialSummary(proposal).services).toHaveLength(0);
  });

  it("uses an applicable rate card in V8 and preserves the historical V4 T source rule", () => {
    const proposal = oRajasthanProposal();
    const service = proposal.days.flatMap(({ services }) => services).find(({ type, title }) => type === "Stay" && title === "Pink Courtyard Haveli")!;
    const supply = withRajasthanRateCard({ vendors: [], suppliers: [], links: [], rateCards: [] });
    const quote = commercialRateCandidate(proposal, service.id, supply).quote!;
    try {
      vi.stubGlobal("location", { search: "?version=af" });
      const priced = { ...proposal, ...setCommercialRate(proposal, "base", service.id, quote) };
      expect(commercialSummary(priced, "base").services.find(({ service: item }) => item.id === service.id))
        .toMatchObject({ source: "rate-card", supplierCost: quote.amount });
      vi.stubGlobal("location", { search: "?version=ae" });
      expect(() => setCommercialRate(proposal, "base", service.id, quote)).toThrow(/Enter a supplier quote/);
    } finally { vi.unstubAllGlobals(); }
  });
});
