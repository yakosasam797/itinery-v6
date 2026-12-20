import { describe, expect, it } from "vitest";
import { seedSupply } from "../site/src/supply";
import { customerPreviewLayouts } from "../site/src/proposal/customer-preview-layouts";
import { applyBaliPlan, customerDocument, initialOperationalProposal } from "../site/src/proposal/l-model";
import { sharedCustomerDocument } from "../site/src/proposal/l-sharing";
import { activateV4Rates, reconcileV4Rates } from "../site/src/proposal/v4-rate-quotes";

const forbidden = /\b(?:costing|supplier|vendor|markup|margin|rate[- ]card)\b|\||Bali Family Stays|Ubud Nature Hospitality|Valley Family Hospitality|Bali Private Transport|Bali Culture Hosts|Bali Family Activities|Bali Air Quote Desk|38,400|4,608|:(?:38400|4608)[,}]|PRIVATE_OPERATION_NOTE|saved party/i;

describe("customer proposal privacy", () => {
  it.each(customerPreviewLayouts)("$label publishes only public Bali proposal data", ({ value }) => {
    const supply = seedSupply();
    const sample = applyBaliPlan(initialOperationalProposal());
    const draft = activateV4Rates(reconcileV4Rates(sample, supply, sample.updated), supply);
    const flight = draft.days.flatMap(({ services }) => services).find(({ type }) => type === "Flight")!;
    flight.internalNote = "PRIVATE_OPERATION_NOTE";
    flight.description = "Sample return flight quotation for BLR–DPS–BLR. Schedule and availability require supplier confirmation before travel.";
    const live = customerDocument(draft);
    expect(live.days.flatMap(({ services }) => services).find(({ type }) => type === "Flight")?.description)
      .toBe("BLR → DPS → BLR · Economy · Up to 1 stop · 20 kg checked baggage");
    const shared = sharedCustomerDocument({ ...live, customerLayout: value });
    expect(shared.customerLayout).toBe(value);
    expect(JSON.stringify(live)).not.toMatch(forbidden);
    expect(JSON.stringify(shared)).not.toMatch(forbidden);
  });

  it("cleans the historical Bali flight, accessibility notes and room label in saved V4 offers", () => {
    const raw = customerDocument(applyBaliPlan(initialOperationalProposal()));
    const services = raw.days.flatMap(({ services }) => services);
    services.find(({ type }) => type === "Flight")!.description =
      "Sample return flight quotation for BLR–DPS–BLR. Schedule and availability require supplier confirmation before travel. | Economy Flex | From: BLR | To: DPS";
    services.find(({ type }) => type === "Experience")!.description =
      "Temple viewpoint and seated Kecak performance. Avoid steep paths; senior participation can be changed in Costing. Easy access; ask the supplier to confirm individual mobility needs.";
    services.find(({ type }) => type === "Stay")!.customerStay!.roomType = "Confirmed supplier room";
    const shared = sharedCustomerDocument({ ...raw, customerLayout: "trip-guide" });
    expect(JSON.stringify(shared)).not.toMatch(forbidden);
    expect(shared.days[0].services.some(({ description }) => description.includes("20 kg checked baggage"))).toBe(true);
  });
});
