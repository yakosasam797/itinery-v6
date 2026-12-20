import type { PlannerProposal } from "./direction-model";
import { daysBetween } from "../supply/dates";
import { buildPriceBreakdown, type BreakdownPart, type SellingService } from "./customer/price-breakdown";

type ExampleLine = [amount: number, title?: string, when?: string, detail?: string];
const parts: Partial<Record<string, BreakdownPart>> = { Stay: "stays", Transfer: "transfers", Experience: "activities" };

export function withExamplePrices(proposal: PlannerProposal, lines: Record<string, ExampleLine>, international = false): PlannerProposal {
  const travellers = ["Maya", "Arjun"].map((name) => ({ id: name.toLowerCase(), name, kind: "adult" as const, roomNote: "Room 1, shared" }));
  const travellerIds = travellers.map(({ id }) => id);
  const days = proposal.days.map((day) => ({
    ...day, services: day.services.map((service) => ({ ...service, price: lines[service.id]?.[0] ?? service.price })),
  }));
  const services: SellingService[] = days.flatMap((day, index) => day.services.flatMap(({ id: serviceId, title, type, customerStay }) => {
    const line = lines[serviceId];
    if (!line) return [];
    const [total, label, when, detail] = line;
    const nights = customerStay ? daysBetween(customerStay.checkIn, customerStay.checkOut) : 0;
    return [{
      serviceId, title: label ?? title, part: parts[type] ?? "other", total,
      when: when ?? (nights ? "Days " + (index + 1) + "–" + (index + 1 + nights) : "Day " + (index + 1)),
      detail: detail ?? (customerStay ? [customerStay.roomType, customerStay.mealPlan, nights + (nights === 1 ? " night" : " nights"), "1 room"].join(" · ") : ""),
      rows: [{ text: nights ? "Room 1 · " + nights + (nights === 1 ? " night" : " nights") + ", shared by 2 adults" : "", value: total, travellerIds }],
    }];
  }));
  const quote = proposal.customerQuote!;
  const optional = days.flatMap((day) => day.services.filter(({ optional }) => optional)
    .map(({ id, title, price }) => ({ serviceId: id, title, prices: price ? [{ who: "per person", amount: price }] : null })));
  return { ...proposal, days, priceBreakdown: buildPriceBreakdown({
    travellers, services, optional, tripBeforeTax: quote.itinerary, taxTotal: quote.tax, total: quote.total, taxPercent: 5,
    tcsPercent: international ? 2 : undefined,
    includedTaxNote: international ? "Already in the prices above: any local taxes hotels and providers charge. You don’t pay them again." : undefined,
  }) };
}
