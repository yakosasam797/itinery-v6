import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import { recommendedTierOf, tiersOf } from "../v4b/tiers-model";
import { insertByTime } from "../v4l/l-day-model";
import { commercialSellingSignature, setCommercialManual } from "../v4o/commercial";
import { isVariantAH, isVariantAL } from "../variant";
import { sRajasthanDraft, tRajasthanId } from "../v4s/demo";
import { acrossRajasthanFamilyTripId } from "./handoff";

const sampleSupplements = [
  {
    id: "rajasthan-sample-block-printing", dayId: "peacock", city: "Jaipur", time: "15:00",
    title: "Jaipur block-printing workshop", description: "Try hand block printing and take home a piece you printed with the group.",
    supplierCost: 3600, sellingPrice: 4500,
  },
  {
    id: "rajasthan-sample-miniature-painting", dayId: "pichola", city: "Udaipur", time: "14:00",
    title: "Udaipur miniature painting class", description: "Learn miniature painting techniques and paint a small keepsake at a local studio.",
    supplierCost: 4800, sellingPrice: 5400,
  },
];

type RajasthanDemo = OperationalProposal & { sampleSupplementsSeeded?: true };

function withSampleSupplements(record: RajasthanDemo): RajasthanDemo {
  if (!isVariantAL() || record.sampleSupplementsSeeded) return record;
  const existing = record.days.flatMap(({ services }) => services);
  const examples = sampleSupplements.filter((sample) =>
    record.days.some(({ id, location }) => id === sample.dayId && location.trim().toLowerCase() === sample.city.toLowerCase())
    && !existing.some(({ id, title }) => id === sample.id || title.trim().toLowerCase() === sample.title.toLowerCase()));
  if (!examples.length) return { ...record, sampleSupplementsSeeded: true };
  const days = record.days.map((day) => {
    const sample = examples.find(({ dayId }) => dayId === day.id);
    if (!sample) return day;
    const { id, title, description, time } = sample;
    const service: Service = { id, type: "Extra", title, description, time, price: 0, cost: 0,
      image: "", layout: "text", internalNote: "", optional: true };
    const line = { id: `plan-${id}`, serviceId: id, time, title, description };
    return { ...day, services: [...day.services, service],
      ...(day.plan?.length && { plan: insertByTime(day.plan, line, (item) => item.time) }) };
  });
  let next: RajasthanDemo = { ...record, days, sampleSupplementsSeeded: true };
  const optionId = recommendedTierOf(next).id;
  for (const { id, supplierCost } of examples) {
    next = { ...next, ...setCommercialManual(next, optionId, id, {
      amount: supplierCost, currency: "INR", supplier: "", origin: "agency-data",
      reference: "Illustrative Rajasthan demo", note: "Supplement: group × 1",
    }) };
  }
  const charges = Object.fromEntries(examples.map(({ id, title, sellingPrice }) => [id, [{ label: title, amount: sellingPrice }]]));
  const signatures = Object.fromEntries(examples.map(({ id }) => [id, commercialSellingSignature(next, id)!]));
  const commercialOptions = { ...next.commercialOptions };
  // Seed the new optional amounts alongside any selling allocations staff already saved.
  for (const { id } of tiersOf(next)) {
    const option = commercialOptions[id];
    const presentation = option?.presentation;
    if (presentation?.mode !== "detailed") continue;
    commercialOptions[id] = { ...option, presentation: {
      ...presentation, charges: { ...presentation.charges, ...charges }, signatures: { ...presentation.signatures, ...signatures },
    } };
  }
  return { ...next, commercialOptions };
}

function acrossRajasthanFamilyTrip(): OperationalProposal {
  const source = sRajasthanDraft(tRajasthanId);
  return {
    ...source,
    id: acrossRajasthanFamilyTripId,
    title: "Across Rajasthan — Family trip",
    tiers: source.tiers?.map((tier) => tier.id === "comfort" ? { ...tier, name: "Standard" } : tier),
    operations: source.operations && {
      ...source.operations,
      events: source.operations.events.map((event, index) => ({
        ...event, id: `${acrossRajasthanFamilyTripId}-event-${index + 1}`,
      })),
    },
    inclusions: [
      "Eight hotel nights with the meal plan shown for each stay.",
      "Private airport transfers, intercity drives and scheduled sightseeing transport.",
      "Guides and entry tickets for the fort, palace and temple visits listed in the itinerary.",
    ].join("\n"),
    exclusions: [
      "Flights and travel insurance. Please arrange these separately.",
      "Meals outside the itinerary and the hotel meal plans, plus gratuities.",
      "The sunset boat ride on Lake Pichola is optional and priced separately.",
    ].join("\n"),
    terms: "",
    paymentTerms: "Use the proposal reference when making a payment.",
    customTerms: [{
      id: "cancellation-policy",
      title: "Cancellation policy",
      content: "The deposit is refundable if you cancel at least 30 days before arrival. The full trip price applies if you cancel within seven days of arrival. Contact the trip planner to confirm charges for other dates.",
    }],
  };
}

export function withAcrossRajasthanFamilyTrip(records: OperationalProposal[]): OperationalProposal[] {
  if (!isVariantAH()) return records;
  const example = records.find(({ id }) => id === acrossRajasthanFamilyTripId);
  if (!example) return [withSampleSupplements(acrossRajasthanFamilyTrip()), ...records];
  const updated = withSampleSupplements(example);
  return example === updated ? records : records.map((record) => record === example ? updated : record);
}
