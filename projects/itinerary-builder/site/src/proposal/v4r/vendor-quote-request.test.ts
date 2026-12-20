import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { rRajasthanProposal } from "./demo";
import { vendorQuoteRequestText } from "./vendor-quote-request-model";

beforeEach(() => vi.stubGlobal("location", { search: "?version=ac" }));
afterEach(() => vi.unstubAllGlobals());

function fixture(serviceId: string) {
  const proposal = rRajasthanProposal();
  const dayIndex = proposal.days.findIndex(({ services }) => services.some(({ id }) => id === serviceId));
  const service = proposal.days[dayIndex].services.find(({ id }) => id === serviceId)!;
  return { proposal, dayIndex, service };
}

describe("vendor quote request", () => {
  it("identifies only the rooms at each property and preserves the trip's room numbering", () => {
    const first = fixture("pushkar-stay");
    const second = fixture("pushkar-split");
    const clarks = vendorQuoteRequestText(first.proposal, first.service, first.dayIndex);
    const haveli = vendorQuoteRequestText(second.proposal, second.service, second.dayIndex);

    expect(clarks).toContain("Check-in: Tue, 9 Feb 2027");
    expect(clarks).toContain("Check-out: Wed, 10 Feb 2027 (1 night)");
    expect(clarks).toContain("Rooms: 2 rooms");
    expect(clarks).toContain("Room 01");
    expect(clarks).toContain("Room 02");
    expect(clarks).toContain("child age 4 without bed");
    expect(clarks).toContain("children ages 13 and 14 with their own beds");
    expect(clarks).toContain("guardian arrangements");
    expect(clarks).toContain("Meal plan:");
    expect(clarks).not.toMatch(/Room 0[34]|Maya|Arjun/);

    expect(haveli).toContain("Room 03");
    expect(haveli).toContain("Room 04");
    expect(haveli).toContain("with extra bed");
    expect(haveli).toContain("infant");
    expect(haveli).not.toMatch(/Room 0[12]|Maya|Arjun/);
  });

  it("asks for room allocation when a property has no saved room assignment", () => {
    const { proposal, service, dayIndex } = fixture("pushkar-stay");
    proposal.operations!.rateQuotes![service.id] = { options: { kind: "stay" } };
    const text = vendorQuoteRequestText(proposal, service, dayIndex);
    expect(text).toContain("Room allocation: to be confirmed");
    expect(text).not.toMatch(/Rooms: 0 rooms|Room 01|2 adults/);
  });

  it("describes the transfer route and group capacity with luggage quantities kept separate", () => {
    const { proposal, service, dayIndex } = fixture("jaipur-pickup");
    const selection = proposal.l!.selections[service.id];
    selection.bags = 5;
    selection.handBags = 3;
    proposal.operations!.facts[service.id] = {
      quantity: 2, basis: "Per vehicle", startDay: 1, endDay: 9,
      roomType: "", mealPlan: "", pickup: "Jaipur airport", dropoff: "Udaipur airport", confirmation: "To confirm",
    };
    const text = vendorQuoteRequestText(proposal, {
      ...service,
      time: "09:30",
      vehicle: { type: "2 MPVs", seats: 12, bags: 8, ac: true },
    }, dayIndex);

    expect(text).toContain("Travel dates · Sat, 6 Feb 2027 to Sun, 14 Feb 2027");
    expect(text).toContain("Route · Jaipur airport → Udaipur airport");
    expect(text).toContain("First pickup time · 09:30");
    expect(text).toContain("Passengers · 10");
    expect(text).toContain("Vehicle · 2 MPVs, 12 seats total, 8-bag capacity, air-conditioned");
    expect(text).toContain("Luggage · 5 checked, 3 hand luggage");
    expect(text).not.toContain("12 seats each");

    selection.bags = 0;
    selection.handBags = 0;
    expect(vendorQuoteRequestText(proposal, service, dayIndex)).toContain("Luggage · To be confirmed");
  });

  it("scopes a Jaipur airport pickup to the service day even when a legacy cost covers the whole trip", () => {
    const { proposal, service, dayIndex } = fixture("jaipur-pickup");
    expect(proposal.l!.selections[service.id].endDay).toBe(9);
    const text = vendorQuoteRequestText(proposal, service, dayIndex);
    expect(text).toContain("Travel date · Sat, 6 Feb 2027");
    expect(text).toContain("Service area · Jaipur");
    expect(text).toContain("Pickup · To be confirmed");
    expect(text).not.toMatch(/Travel dates|14 Feb|Jodhpur|Udaipur/);
  });

  it("uses the activity participation count and leaves personal and commercial data out", () => {
    const { proposal, service, dayIndex } = fixture("pichola-boat");
    const [first, second] = proposal.l!.travellers;
    first.name = "Private traveller name";
    proposal.client = "Private client name";
    proposal.l!.plannerContact = { assignedTo: "Private planner name", email: "planner@example.com", phone: "+919922222222" };
    proposal.l!.customerContact = { email: "private@example.com", phone: "+919999999999" };
    proposal.l!.preferences = "Private travel preferences";
    proposal.operations!.rateQuotes = {
      ...proposal.operations!.rateQuotes,
      [service.id]: { options: { kind: "activity", participantIds: [first.id, second.id, second.id] } },
    };
    const text = vendorQuoteRequestText(proposal, {
      ...service, time: "17:30", vendorName: "Private vendor details",
      description: "Private service description", internalNote: "Private internal note", cost: 695432, price: 987654,
    }, dayIndex);

    expect(text).toContain(service.title);
    expect(text).toContain("Time · 17:30");
    expect(text).toContain("Participants · 2");
    expect(text).toMatch(/Travel date · .+ 2027/);
    expect(text).toContain("applicable taxes and fees");
    expect(text).not.toMatch(/Private|@example\.com|919999999999|919922222222|695432|987654|edge-/);
  });
});
