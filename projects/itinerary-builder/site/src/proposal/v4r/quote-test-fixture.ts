import type { OperationalProposal } from "../l-types";
import { commercialSummary, setCommercialManual, setCommercialPrice } from "../v4o/commercial";
import { setDetailedSelling } from "../v4p/detailed";

/** Unit and browser fixture for exercising priced-only actions from an empty draft. */
export function priceDraftForTest(proposal: OperationalProposal): OperationalProposal {
  let priced = proposal;
  for (const option of proposal.tiers ?? []) {
    for (const { service, required } of commercialSummary(priced, option.id).services) {
      if (!required) continue;
      priced = { ...priced, ...setCommercialManual(priced, option.id, service.id, {
        supplier: `Private supplier for ${service.id}`, currency: "INR", amount: 2_000, origin: "agency-data",
      }) };
    }
    priced = { ...priced, ...setCommercialPrice(priced, option.id, {
      mode: "package", amount: option.id === "comfort" ? 568_260 : 1_479_450, taxPercent: 5,
    }) };
    const summary = commercialSummary(priced, option.id);
    const included = summary.services.filter(({ required }) => required);
    const chargeable = included.filter(({ service }) => !service.sellingPackage?.coveredBy);
    const base = Math.floor(summary.preTaxTotal! / chargeable.length);
    const remainder = summary.preTaxTotal! - base * chargeable.length;
    const charges = Object.fromEntries(included.map(({ service }) => {
      const adjustment = service.id === chargeable[0].service.id ? remainder : 0;
      return [service.id, [{ label: "Included service", amount: service.sellingPackage?.coveredBy ? 0 : base + adjustment }]];
    }));
    priced = { ...priced, ...setDetailedSelling(priced, option.id, { mode: "detailed", charges }) };
  }
  return priced;
}
