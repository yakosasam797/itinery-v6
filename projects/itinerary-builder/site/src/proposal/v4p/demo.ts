import type { OperationalProposal } from "../l-types";
import { addTier } from "../v4b/tiers-model";
import { defaultRoomPlan } from "../v4e/rooms-model";
import { commercialSummary, setCommercialManual, setCommercialPrice } from "../v4o/commercial";
import { oRajasthanProposal, withRajasthanRateCard } from "../v4o/demo";
import { detailedSellingContext, setDetailedSelling, type SellingCharge } from "./detailed";
import { applyStayRoomPlan } from "./stay-rooms";

export const pRajasthanId = "v4p-rajasthan";
export const isPExample = (proposal: Pick<OperationalProposal, "id">) => proposal.id === pRajasthanId;

export function pRajasthanProposal(): OperationalProposal {
  let p: OperationalProposal = { ...oRajasthanProposal(), id: pRajasthanId, queryId: "QRY-V4P-RAJ" };
  const party = p.l!;
  const rooms = defaultRoomPlan(p);
  const families = rooms.map(({ id, travellerIds }, index) => ({
    id, name: index === 0 ? "Nikhil’s family" : "Arun’s family", payerTravellerId: travellerIds[0],
  }));
  p = {
    ...p,
    l: {
      ...party, families, billing: "lead",
      rooms: party.rooms.map((room) => ({ ...room, familyId: room.id })),
      travellers: party.travellers.map((guest) => ({
        ...guest, familyId: rooms.find(({ travellerIds }) => travellerIds.includes(guest.id))?.id,
      })),
    },
    terms: "Cancellation terms: Confirm the cancellation conditions for the selected stays before paying a deposit.",
  };
  const udaipur = p.days.flatMap(({ services }) => services).find(({ title }) => title === "Ghatside Haveli");
  if (udaipur?.customerStay && rooms.length === 2) {
    const secondId = "p-rajasthan-pichola-terrace";
    const second = { ...udaipur, id: secondId, title: "Pichola Terrace Hotel", photo: undefined, image: "" };
    const selection = p.l!.selections[udaipur.id];
    p = {
      ...p,
      days: p.days.map((day) => day.services.some(({ id }) => id === udaipur.id)
        ? { ...day, services: [...day.services, second] } : day),
      l: { ...p.l!, selections: { ...p.l!.selections, [secondId]: { ...selection } } },
    };
    p = applyStayRoomPlan(p, udaipur.id, [{ ...rooms[0], roomTypeName: "Lake View Room" }]);
    p = applyStayRoomPlan(p, secondId, [{ ...rooms[1], roomTypeName: "Terrace Room" }]);
  }
  const jaipur = p.days.flatMap(({ services }) => services).find(({ title }) => title === "Pink Courtyard Haveli");
  if (jaipur && rooms.length) p = applyStayRoomPlan(p, jaipur.id, rooms.map((room) => ({ ...room, roomTypeName: "Deluxe Room" })),
    withRajasthanRateCard({ vendors: [], suppliers: [], links: [], rateCards: [] }));
  p = {
    ...p,
    days: p.days.map((day) => ({ ...day, services: day.services.map((service) =>
      /boat ride on lake pichola/i.test(service.title) ? { ...service, optional: true } : service) })),
  };
  p = addTier(p, { id: "premium-demo", name: "Premium", note: "Flexible package quote" });

  const sell: Record<string, SellingCharge[]> = {};
  for (const service of detailedSellingContext(p, "base").services) {
    if (service.optional) {
      sell[service.id] = [{ label: "Boat ride ticket", amount: 3600 * service.defaultTravellerIds.length }];
      continue;
    }
    const amount = service.type === "Stay" ? 18000 : service.type === "Flight" ? 8000 : 4500;
    sell[service.id] = service.rooms.length ? service.rooms.map((room) => ({
      label: room.label, travellerIds: room.travellerIds, amount: amount / service.rooms.length,
    })) : [{ label: service.type === "Transfer" ? "Private transfer" : service.title, amount }];
    for (const optionId of ["base", "premium-demo"]) {
      p = { ...p, ...setCommercialManual(p, optionId, service.id, {
        supplier: service.type === "Stay" ? service.title : "Illustrative supplier",
        currency: "INR", amount: Math.round(amount * .72), note: "Sample rate for the walkthrough",
      }) };
    }
  }
  const subtotal = commercialSummary(p, "base").services.filter(({ required }) => required)
    .reduce((total, { service }) => total + (sell[service.id] ?? []).reduce((sum, { amount }) => sum + amount, 0), 0);
  p = { ...p, ...setCommercialPrice(p, "base", { mode: "package", amount: subtotal + Math.round(subtotal * .05), taxPercent: 5 }) };
  p = { ...p, ...setDetailedSelling(p, "base", { mode: "detailed", charges: sell }) };
  return { ...p, ...setCommercialPrice(p, "premium-demo", { mode: "package", amount: Math.round(subtotal * 1.15), taxPercent: 5 }) };
}
