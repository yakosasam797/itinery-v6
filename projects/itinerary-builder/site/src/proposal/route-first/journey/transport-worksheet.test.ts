import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { proposalForTier, tiersOf } from "../../v4b/tiers-model";
import { commercialSummary } from "../../v4o/commercial";
import { oRajasthanProposal } from "../../v4o/demo";
import { makeWorksheetQuote, worksheetRow } from "../../v4o/worksheet-rates";
import { vendorQuoteRequestText } from "../../v4r/vendor-quote-request-model";
import { practicalItineraryVersion } from "../handoff";
import { saveTransportWorksheet, transportWorksheet, worksheetTransportCost } from "./arrangement-model";
import { editTransportCell } from "./inline-arrangement-model";

describe("V5 L transport worksheet", () => {
  beforeEach(() => {
    vi.stubGlobal("location", { search: `?version=${practicalItineraryVersion}` });
    vi.stubGlobal("localStorage", { getItem: () => null });
  });
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    ["private-transfer", "Private transfer", "Innova"], ["self-drive", "Self-drive", "Sedan"],
    ["train", "Train", "Shatabdi"], ["boat", "Boat", "Ferry service"],
  ] as const)("uses the itinerary's %s details and offers a total cost", (mode, label, vehicle) => {
    const proposal = oRajasthanProposal();
    const [standard] = tiersOf(proposal);
    const route = "Via the old city";
    const added = saveTransportWorksheet(proposal, standard.id, {
      dayId: proposal.days[0].id, endDayId: proposal.days[2].id, route, vehicle, units: 2, mode,
    })!;
    const summary = commercialSummary(added, standard.id);
    const service = summary.services.find(({ service }) => service.transportRoute === route)!;
    const row = worksheetRow(added, service, summary.optionId);
    expect(row).toMatchObject({ rate: null, rateUnit: "total", units: 2, transportPlan: { route, vehicle, units: 2 } });
    expect(row.details).toContain(label);
    const quote = makeWorksheetQuote(added, row, 600);
    expect(quote.amount).toBe(600);
    const request = vendorQuoteRequestText(added, row.service, row.dayIndex, quote.transport, row.transportPlan);
    expect(request).toContain(`Transport type · ${label}`);
    expect(request).toContain(`Route · ${route}`);
    expect(request).toContain("Travel dates · ");
    expect(request).toContain(vehicle);
  });

  it("adds priced rail travel to one tier, with a title independent of the route", () => {
    const proposal = oRajasthanProposal();
    const [standard] = tiersOf(proposal);
    proposal.tiers = [standard, { ...standard, id: "premium", name: "Premium" }];
    const draft = { dayId: proposal.days[0].id, route: "Jaipur → Delhi", vehicle: "Shatabdi", units: 2, mode: "train" as const };
    const added = saveTransportWorksheet(proposal, "premium", { ...draft, supplierAmount: 4200 })!;
    const row = transportWorksheet(proposalForTier(added, "premium"), "premium").find(({ service }) => service.transportMode === "train")!;
    expect(row).toMatchObject({ route: "Jaipur → Delhi", service: { type: "Train", title: "Train" }, vehicle: "Shatabdi", units: 2 });
    const cost = (p: typeof added, option: string) => commercialSummary(p, option).services
      .find(({ service }) => service.id === row.service.id)?.supplierCost;
    expect(cost(added, "premium")).toBe(4200);
    expect(cost(added, standard.id)).toBeUndefined();

    const renamed = saveTransportWorksheet(added, "premium", { ...draft, title: "Morning express" }, row)!;
    expect(renamed.days[0].services.find(({ id }) => id === row.service.id)?.title).toBe("Morning express");
    expect(cost(renamed, "premium")).toBe(4200);
    const renamedRow = transportWorksheet(renamed, "premium").find(({ service }) => service.id === row.service.id)!;
    const rerouted = editTransportCell(renamed, "premium", renamedRow, "route", "Jaipur → Agra")!.proposal;
    expect(rerouted.days[0].services.find(({ id }) => id === row.service.id)).toMatchObject({
      title: "Morning express", transportRoute: "Jaipur → Agra",
    });
    expect(cost(rerouted, "premium")).toBeNull();
  });

  it("distinguishes a free leg from a pending quote and keeps cost changes option-specific", () => {
    const proposal = oRajasthanProposal();
    const [std] = tiersOf(proposal);
    proposal.tiers = [std, { ...std, id: "premium", name: "Premium" }];
    const row = transportWorksheet(proposal, std.id).find(({ service }) => service.type === "Transfer")!;
    const { id } = row.service;
    const first = { ...proposal, ...worksheetTransportCost(proposal, std.id, id, 6500) };
    const second = { ...first, ...worksheetTransportCost(first, "premium", id, 0) };
    const cost = (p: typeof proposal, option: string) => commercialSummary(p, option).services
      .find(({ service }) => service.id === id)?.supplierCost;
    expect(cost(second, std.id)).toBe(6500);
    expect(cost(second, "premium")).toBe(0);
    const cleared = { ...second, ...worksheetTransportCost(second, "premium", id, null) };
    expect(cost(cleared, "premium")).toBeNull();
    expect(cost(cleared, std.id)).toBe(6500);
    expect(() => worksheetTransportCost(cleared, std.id, id, -15)).toThrow(/supplier amount/i);
  });

  it("shares flight edits and costs between the accommodation and transfer options", () => {
    const proposal = oRajasthanProposal();
    const [standard] = tiersOf(proposal);
    proposal.tiers = [standard, { ...standard, id: "premium", name: "Premium" }];
    const row = transportWorksheet(proposal, standard.id).find(({ service }) => service.type === "Flight")!;
    const { id } = row.service;
    const edited = editTransportCell(proposal, "premium", row, "route", "Mumbai → Jaipur")!;
    expect(edited.id).toBe(id);
    const priced = { ...edited.proposal, ...worksheetTransportCost(edited.proposal, "premium", id, 9600) };
    for (const option of [standard.id, "premium"]) {
      expect(transportWorksheet(proposalForTier(priced, option), option).find(({ service }) => service.id === id)?.route)
        .toBe("Mumbai → Jaipur");
      expect(commercialSummary(priced, option).services.find(({ service }) => service.id === id)?.supplierCost).toBe(9600);
    }
  });
});
