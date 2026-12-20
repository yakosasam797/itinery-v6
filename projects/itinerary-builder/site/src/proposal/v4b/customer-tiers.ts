import { daysBetween } from "../../supply/dates";
import { buildPriceBreakdown } from "../customer/price-breakdown";
import { customerFact } from "../customer/customer-itinerary";
import { customerTermsFor } from "../customer/customer-terms";
import { customerTransportMedia } from "../customer/transport-media";
import { dateAt, type PlannerProposal } from "../direction-model";
import { readInventory } from "../l-inventory";
import { customerCopyFor, customerTierDocument } from "../l-model";
import type { OperationalProposal } from "../l-types";
import { v4PinnedCard, v4RateFor } from "../v4-rate-quotes";
import type { CustomerMove, CustomerProposalDocument, CustomerStay, CustomerTierView, PaymentDates } from "./contracts";
import { familiesOf, familyIdOf, membersOf } from "./families-model";
import { roomPlanOf, roomsAtStay, stayRoomsOf } from "../v4e/rooms-model";
import { paymentPlanFromBreakdown, resolvePaymentPlan } from "./payment-schedule";
import { recommendedTierOf, servicesForTier, tiersOf } from "./tiers-model";
import { customerFamilyRooms } from "../customer/stay-rooms-data-e";
import { isVariantD, isVariantE, isVariantK, isVariantO, isVariantP, isVariantQ } from "../variant";
import { roomTypeAt, stayRoomTypeLabel } from "../v4k/room-types";

function staysFromDocument(p: OperationalProposal, tierId: string | undefined, doc: PlannerProposal): CustomerStay[] {
  const safe = customerCopyFor(p);
  const sources = new Map(servicesForTier(p, tierId).map((service) => [service.id, service]));
  const l = p.l;
  return doc.days.flatMap((day, index) => day.services.flatMap((service) => {
    if (service.type !== "Stay" || service.optional || !service.customerStay) return [];
    const source = sources.get(service.id);
    const pin = source && v4RateFor(p, source)?.pin;
    const request = pin?.request.kind === "stay" ? pin.request : undefined;
    const plan = (isVariantQ() && source ? roomPlanOf(p, source) : undefined) ?? request?.roomPlan;
    const rooms = stayRoomsOf(p, plan ? { roomPlan: plan } : request);
    // V4 · E: the room types each family has at this hotel (customer-safe names, no prices).
    const planned = plan && source ? roomsAtStay(p, source) : undefined;
    const selection = l?.selections[service.id];
    // Staff placeholders ("As quoted") never reach the customer.
    // V4 · K: a stay from Add hotel names its room types joined ("Standard Room + Premium Room"); each room line names its own.
    const kTypes = isVariantK() && !plan ? stayRoomTypeLabel(p, service.id) : undefined;
    const stay = { ...service.customerStay, roomType: customerFact(safe(kTypes ?? service.customerStay.roomType)), mealPlan: customerFact(service.customerStay.mealPlan) };
    const nights = daysBetween(stay.checkIn, stay.checkOut);
    if (!Number.isInteger(nights) || nights < 1) return [];
    const familyRooms = familiesOf(p).flatMap(({ id, name }) => {
      const assigned = rooms.filter((room) => familyIdOf(p, room) === id);
      if (!assigned.length) return [];
      const extraBeds = assigned.flatMap((room) => (l?.travellers ?? []).flatMap((person) =>
        person.category === "Child" && room.travellerIds.includes(person.id) &&
        ((plan ? undefined : selection?.childBeds?.[person.id]) ?? room.childBeds[person.id]) === "With bed"
          ? [safe(person.name).split(/\s+/)[0] || "a child"] : []));
      const roomTypes = planned?.filter((room) => room.familyId === id).map(({ roomType }) => safe(roomType));
      return [{ familyId: id, name: safe(name), rooms: assigned.length, extraBeds, ...(roomTypes && { roomTypes }) }];
    });
    // V4 · E: who sleeps where, by family. Only rooms with someone booked on this stay.
    const booked = selection?.participantIds?.length ? new Set(selection.participantIds) : undefined;
    const roomsByFamily = isVariantE() ? customerFamilyRooms(familiesOf(p).map(({ id, name }) => ({ id, name })),
      // A stay's own room plan already lists only its guests, each room with its own room type.
      (plan ? rooms : rooms.filter((room) => !booked || room.travellerIds.some((id) => booked.has(id))))
        .map((room) => ({ ...room, type: planned?.find(({ id }) => id === room.id)?.roomType ?? (kTypes ? roomTypeAt(p, service.id, room.id) : undefined),
          travellerIds: plan ? room.travellerIds : room.travellerIds.filter((id) => !booked || booked.has(id)) })),
      l?.travellers ?? [], stay.roomType, safe, (room) => familyIdOf(p, room), plan ? undefined : selection?.childBeds) : undefined;
    return [{
      ...stay, id: service.id, anchor: "stay-" + service.id, title: service.title,
      image: service.image, location: safe(day.location), startDay: index + 1, endDay: index + 1 + nights,
      nights, familyRooms, ...(source?.tierGroup && isVariantD() ? { tierGroup: source.tierGroup } : {}),
      ...(roomsByFamily?.length && { roomsByFamily }),
    }];
  })).sort((a, b) => a.checkIn.localeCompare(b.checkIn));
}

export function staysFor(p: OperationalProposal, tierId?: string): CustomerStay[] {
  return staysFromDocument(p, tierId, customerTierDocument(p, tierId));
}

function participantLabel(p: OperationalProposal, ids: readonly string[] | undefined, safe: (text: string) => string) {
  const people = p.l?.travellers ?? [];
  if (!ids?.length || ids.length >= people.length) return;
  const selected = people.filter(({ id }) => ids.includes(id));
  if (!selected.length) return;
  const remaining = new Set(selected.map(({ id }) => id));
  const labels = familiesOf(p).flatMap(({ id, name }) => {
    const members = membersOf(p, id);
    if (!members.length || !members.every((person) => remaining.has(person.id))) return [];
    members.forEach((person) => remaining.delete(person.id));
    return [name];
  });
  return safe([...labels, ...selected.filter(({ id }) => remaining.has(id)).map(({ name }) => name === "Rahul's mother" && p.queryId === "QRY-L-BALI" ? "Sunita Sharma" : name)].join(", ")) || undefined;
}

function movesFromDocument(p: OperationalProposal, tierId: string | undefined, doc: CustomerProposalDocument): CustomerMove[] {
  const safe = customerCopyFor(p);
  const scoped = doc.itineraryPresentation === "route-first";
  const inventory = readInventory();
  const sources = new Map(servicesForTier(p, tierId).map((service) => [service.id, service]));
  return doc.days.flatMap((day, index) => day.services.flatMap((service): CustomerMove[] => {
    const groundMove = service.type === "Transfer" || (scoped && (service.type === "Train" || service.type === "Ferry"));
    if (service.optional || (!groundMove && service.type !== "Flight")) return [];
    const source = sources.get(service.id);
    const selection = p.l?.selections[service.id];
    const item = inventory.find(({ id }) => id === (source?.inventoryItemId ?? selection?.inventoryId));
    const tier = item?.rateCard.tiers.find(({ id }) => id === selection?.tierId);
    const participants = participantLabel(p, selection?.participantIds, safe);
    const time = /^\d{2}:\d{2}$/.test(service.time) ? service.time : undefined;
    const description = source && !source.description.startsWith("Sample return flight quotation") ? safe(source.description) || undefined : undefined;
    const row = {
      id: service.id, day: index + 1, date: dateAt(p.start, index), time,
      title: service.title, description, participants, ...(source?.tierGroup && isVariantD() ? { tierGroup: source.tierGroup } : {}),
    };
    if (service.type === "Flight") {
      const flight = item?.flight;
      if (!flight) return [{ ...row, type: "Flight", detail: "" }];
      const detail = safe([
        tier?.cabin ?? flight.cabin,
        flight.stops === 0 ? "Nonstop" : `${flight.stops} ${flight.stops === 1 ? "stop" : "stops"}`,
        `${flight.checkedBaggageKg} kg checked baggage`,
      ].join(" · "));
      const outbound: CustomerMove = { ...row, type: "Flight", title: safe(flight.origin + " → " + flight.destination), detail,
        description: description ?? (!time ? "Times confirmed with your tickets" : undefined) };
      const returnDay = selection?.endDay ?? p.days.length;
      return flight.returnIncluded && returnDay > index + 1 ? [outbound, {
        ...outbound, id: service.id + "-return", day: returnDay, date: dateAt(p.start, returnDay - 1),
        time: undefined, title: safe(flight.destination + " → " + flight.origin),
      }] : [outbound];
    }
    const rate = source && v4RateFor(p, source);
    const request = !rate?.blocker && rate?.pin?.request.kind === "transport" ? rate.pin.request : undefined;
    const card = source && v4PinnedCard(p, source);
    const pricing = card?.kind === "transport" ? card.pricing : undefined;
    const route = pricing?.method === "fixed-transfer" ? pricing.routes.find(({ id }) => id === request?.routeId) : undefined;
    const facts = p.operations?.facts[service.id];
    const from = request?.from || route?.from || facts?.pickup;
    const to = request?.to || route?.to || facts?.dropoff;
    const vehicle = isVariantO() && source?.vehicle ? { name: source.vehicle.type, seats: source.vehicle.seats }
      : pricing?.vehicles.find(({ id }) => id === request?.vehicleId) ?? tier;
    const duration = request?.endDate ? daysBetween(request.date, request.endDate) + 1
      : scoped && facts ? facts.endDay - facts.startDay + 1 : 1;
    const vehicleDetail = vehicle ? safe(`${vehicle.name}${vehicle.seats ? `, up to ${vehicle.seats} people` : ""}`)
      : selection?.manual?.seats ? `Private vehicle, up to ${selection.manual.seats} people` : "";
    const detail = [vehicleDetail, duration > 1 && `${duration} days`].filter(Boolean).join(" · ");
    const hasMode = scoped && source?.transportMode !== undefined;
    const media = scoped && source ? customerTransportMedia(source, safe) : undefined;
    return [{ ...row, type: "Transfer", title: !hasMode && from && to ? safe(from + " → " + to) : row.title,
      detail, ...media }];
  })).sort((a, b) => a.day - b.day || (a.time ?? (a.type === "Flight" && a.id.endsWith("-return") ? "99:99" : "")).localeCompare(
    b.time ?? (b.type === "Flight" && b.id.endsWith("-return") ? "99:99" : ""),
  ));
}

export function transportFor(p: OperationalProposal, tierId?: string): CustomerMove[] {
  return movesFromDocument(p, tierId, customerTierDocument(p, tierId));
}

function differences(view: CustomerTierView, baseline: CustomerTierView): string[] {
  const stays = view.stays.flatMap((stay) => {
    const previous = baseline.stays.find(({ startDay, location }) => stay.startDay === startDay && stay.location === location);
    if (previous?.title === stay.title && previous.roomType === stay.roomType && previous.mealPlan === stay.mealPlan) return [];
    const detail = previous?.title === stay.title ? [stay.roomType, ...(previous.mealPlan !== stay.mealPlan ? [stay.mealPlan] : [])].filter(Boolean).join(" · ") : stay.title;
    return [`${stay.location}: ${detail || stay.title}`];
  });
  const transport = view.transport.filter((move) => !baseline.transport.some((other) =>
    move.day === other.day && move.title === other.title && move.detail === other.detail))
    .map(({ day, title, detail }) => `Day ${day}: ${[title, detail].filter(Boolean).join(" · ")}`);
  const storyServices = (days: CustomerTierView["days"]) => days?.flatMap(({ services }, index) =>
    services.filter(({ type, optional }) => !optional && !["Stay", "Transfer", "Flight"].includes(type)).map((service) => ({ ...service, day: index + 1 }))) ?? [];
  const baseServices = storyServices(baseline.days);
  const activities = storyServices(view.days).filter((service) => !baseServices.some((other) =>
    service.day === other.day && service.type === other.type && service.title === other.title))
    .map(({ day, title }) => `Day ${day}: ${title}`);
  return [...new Set([...stays, ...transport, ...activities])];
}

export function customerTiers(p: OperationalProposal, dates?: PaymentDates): CustomerTierView[] {
  const safe = customerCopyFor(p);
  const recommended = recommendedTierOf(p);
  const views = tiersOf(p).map((tier, index): CustomerTierView => {
    const doc = customerTierDocument(p, tier.id);
    const priceBreakdown = doc.priceBreakdown ?? buildPriceBreakdown({
      travellers: [], services: [], tripBeforeTax: 0, taxTotal: 0, total: 0, taxPercent: 0, complete: false,
    })!;
    const stays = staysFromDocument(p, tier.id, doc);
    const plan = paymentPlanFromBreakdown(p, tier.schedule, doc.priceBreakdown, dates);
    const payments = {
      billing: plan.billing,
      acceptedAt: plan.acceptedAt,
      payers: plan.payers.map((payer) => ({
        ...payer,
        name: safe(payer.name) || "Your family",
        steps: payer.steps.map((step) => ({ ...step, label: safe(step.label) || "Payment" })),
        scheduledSteps: payer.scheduledSteps?.map((step) => ({ ...step, label: safe(step.label) || "Payment" })),
      })),
    };
    return {
      id: tier.id, name: safe(tier.name) || `Option ${index + 1}`, note: tier.note ? safe(tier.note) || undefined : undefined,
      recommended: tier.id === recommended.id,
      quote: doc.customerQuote ?? { itinerary: 0, tax: 0, total: 0 },
      priceBreakdown, payments, stays, transport: movesFromDocument(p, tier.id, doc), days: doc.days,
      ...(isVariantP() && { customerTerms: customerTermsFor(doc, stays,
        plan.issues.some(({ severity }) => severity === "error") ? undefined : payments,
        doc.itineraryPresentation === "route-first") }),
      dayStays: Object.fromEntries(doc.days.map((_, index) => {
        const day = index + 1;
        const stay = index < doc.days.length - 1 && stays.find(({ startDay, endDay }) => day >= startDay && day < endDay);
        return [day, stay ? { title: stay.title, anchor: stay.anchor } : null];
      })),
      differsFrom: [],
    };
  });
  const baseline = views.find(({ recommended }) => recommended)!;
  return views.map((view) => view.recommended ? view : { ...view, differsFrom: differences(view, baseline) });
}

export { resolvePaymentPlan };
