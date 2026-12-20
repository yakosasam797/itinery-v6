import { addDays, daysBetween, isCivilDate } from "../../supply/dates";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import type { TransportRow } from "../route-first/journey/arrangement-model";
import { transportModeLabel } from "../route-first/transport-mode";
import { roomPlanOf, type StayRoomChoice } from "../v4e/rooms-model";
import { enquiryDate, enquiryText, quoteTermsRequest } from "../v4j/enquiry";
import { stayInquiryRooms } from "../v4p/stay-rooms";
import { stayRoomLabels } from "./rooming";
import { mixedFleetCapacity, transportPriceMethods, transportPurposes, type TransportQuote } from "../v4s/transport-cost";

const line = (value?: string) => value?.trim().replace(/\s+/g, " ") || "";
const quantity = (value: number | undefined) => typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : undefined;
const count = (value: number | undefined) => value === 0 ? 0 : quantity(value);
const time = (value: string) => /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value) ? value : "";

function stayRequest(p: OperationalProposal, service: Service, dayIndex: number) {
  const stay = service.customerStay;
  const selection = p.l?.selections[service.id];
  const selectedNights = selection ? quantity(selection.endDay - selection.startDay) : undefined;
  const checkIn = stay?.checkIn && isCivilDate(stay.checkIn) ? stay.checkIn : addDays(p.start, dayIndex);
  const checkOut = stay?.checkOut && daysBetween(checkIn, stay.checkOut) > 0
    ? stay.checkOut : selectedNights ? addDays(checkIn, selectedNights) : "";
  const options = p.operations?.rateQuotes?.[service.id]?.options;
  const savedRoomIds = options?.kind === "stay" ? options.roomIds : undefined;
  const plan: StayRoomChoice[] = roomPlanOf(p, service) ?? p.l?.rooms.filter(({ id }) => savedRoomIds?.includes(id)) ?? [];
  const labels = stayRoomLabels(p, plan);
  const roomDetails = stayInquiryRooms(p, plan).map(({ occupants }, index) => ({
    ...plan[index], occupants,
  })).filter(({ occupants }) => occupants.length > 0);
  const roomTypes = roomDetails.map(({ roomTypeName }) => line(roomTypeName) || undefined);
  return enquiryText({
    hotel: line(service.title) || "hotel",
    checkIn,
    checkOut,
    nights: daysBetween(checkIn, checkOut),
    rooms: roomDetails.map(({ occupants }) => ({
      occupants: occupants.map(({ category, bed, age }) => ({ category, bed, age })),
    })),
    roomNumbers: roomDetails.map(({ id }, index) => labels.get(id) ?? `Room ${index + 1}`),
    roomTypes,
    roomType: roomDetails.length && !roomTypes.some(Boolean) ? line(stay?.roomType) || undefined : undefined,
    roomAllocationPending: roomDetails.length === 0,
    mealPlan: line(stay?.mealPlan) || undefined,
    quoteDetails: true,
  });
}

function participantCount(p: OperationalProposal, service: Service) {
  const selection = p.l?.selections[service.id];
  const options = p.operations?.rateQuotes?.[service.id]?.options;
  const ids = options?.kind === "activity" && options.participantIds?.length ? options.participantIds : selection?.participantIds;
  if (ids?.length) return quantity(p.l?.travellers.filter(({ id }) => ids.includes(id)).length ?? new Set(ids).size);
  return service.optional ? undefined : quantity(p.l?.travellers.length) ?? quantity(p.travelers);
}

function travelDates(from: string, to?: string) {
  const start = enquiryDate(from);
  return to ? ["Travel dates", `${start} to ${enquiryDate(to)}`] : ["Travel date", start];
}

function transferDetails(p: OperationalProposal, service: Service, dayIndex: number, request?: TransportQuote, plan?: TransportRow) {
  const choice = p.l?.selections[service.id];
  const facts = p.operations?.facts[service.id];
  const options = p.operations?.rateQuotes?.[service.id]?.options;
  const transport = options?.kind === "transport" ? options : undefined;
  const from = plan?.checkIn ?? addDays(p.start, dayIndex);
  const pickup = line(request?.pickup) || line(transport?.from) || line(facts?.pickup);
  const dropoff = line(request?.dropoff) || line(transport?.to) || line(facts?.dropoff);
  // Legacy selections can describe an entire costed package, even for a single transfer.
  const duration = facts?.startDay === dayIndex + 1 && pickup && dropoff ? quantity(facts.endDay - facts.startDay) : undefined;
  const hireDays = request?.pricing.kind === "outstation" || request?.pricing.kind === "daily" ? request.pricing.days : undefined;
  const nights = quantity(hireDays) ? hireDays! - 1 : quantity(daysBetween(from, transport?.endDate ?? "")) ?? duration;
  const to = plan ? plan.checkOut : nights ? addDays(from, nights) : undefined;
  const route = plan ? line(plan.route) : pickup && dropoff ? `${pickup} → ${dropoff}` : "";
  const vehicles = quantity(transport?.vehicles) ?? quantity(choice?.vehicles)
    ?? (facts?.basis === "Per vehicle" ? quantity(facts.quantity) : undefined);
  const mixed = mixedFleetCapacity(service.vehicle);
  const seats = quantity(mixed ? mixed.seats : service.vehicle?.seats);
  const boot = mixed ? count(mixed.bags) : quantity(service.vehicle?.bags);
  const manualSeats = mixed ? undefined : quantity(choice?.manual?.seats);
  const manualBoot = mixed ? undefined : quantity(choice?.manual?.bagCapacity);
  const vehicleType = line(service.vehicle?.type);
  const vehicle = [
    vehicles && !/^\d+\s/.test(vehicleType) ? `${vehicles} ${vehicles === 1 ? "vehicle" : "vehicles"}` : "",
    vehicleType,
    seats ? `${seats} seats total` : manualSeats ? `${manualSeats} seats per vehicle` : "",
    boot !== undefined ? `${boot}-bag capacity` : manualBoot !== undefined ? `${manualBoot} bags per vehicle` : "",
    service.vehicle?.ac ? "air-conditioned" : "",
  ].filter(Boolean).join(", ");
  const bags = count(transport?.bags) ?? count(choice?.bags);
  const handBags = count(choice?.handBags);
  const selected = request?.vehicle;
  const requestedVehicle = selected && [
    quantity(selected.count) ? `${selected.count} ${selected.count === 1 ? "vehicle" : "vehicles"}` : "",
    line(selected.model) ? `${line(selected.model)}${selected.exactModel ? " (exact model required)" : " or equivalent"}` : "",
    quantity(selected.seatsPerVehicle) ? `${selected.seatsPerVehicle} passenger seats per vehicle, excluding driver` : "",
    count(selected.bagsPerVehicle) !== undefined ? `${selected.bagsPerVehicle}-bag capacity per vehicle` : "",
  ].filter(Boolean).join(", ");
  const specifiedLuggage = selected && [count(selected.checkedBags) !== undefined ? `${selected.checkedBags} checked` : "",
    count(selected.handBags) !== undefined ? `${selected.handBags} hand luggage` : ""].filter(Boolean).join(", ");
  const luggage = selected ? specifiedLuggage : bags || handBags
    ? [bags !== undefined ? `${bags} checked` : "", handBags !== undefined ? `${handBags} hand luggage` : ""].filter(Boolean).join(", ")
    : "";
  const purpose = transportPurposes.find(({ value }) => value === request?.purpose)?.label;
  const method = request?.pricing.kind !== "total" ? transportPriceMethods.find(({ value }) => value === request?.pricing.kind)?.label : undefined;
  const requestedHours = request?.pricing.kind === "local" && Number.isFinite(request.pricing.hours) && request.pricing.hours > 0
    ? request.pricing.hours : undefined;
  const requestedKm = request?.pricing && "km" in request.pricing && Number.isFinite(request.pricing.km) && request.pricing.km > 0
    ? request.pricing.km : undefined;

  return [
    ...(plan ? [["Transport type", transportModeLabel(service)]] : purpose ? [["Service type", purpose]] : []),
    travelDates(from, to),
    ...(route ? [["Route", route]] : [
      ["Service area", line(p.days[dayIndex]?.location)], ["Pickup", pickup || "To be confirmed"], ["Drop-off", dropoff || "To be confirmed"],
    ]),
    [to ? "First pickup time" : "Pickup time", time(transport?.pickupTime ?? "") || time(service.time) || "To be confirmed"],
    ["Passengers", participantCount(p, service)?.toString() || "To be confirmed"],
    ["Vehicle", (mixed || !selected ? vehicle : selected.mixed ? line(selected.model) : requestedVehicle) || "Please suggest a suitable vehicle"],
    ["Luggage", luggage || "To be confirmed"],
    ...(method ? [["Quote basis", method]] : []),
    ...(requestedHours ? [["Expected duration", `${requestedHours} hours`]] : []),
    ...(requestedKm ? [["Estimated distance", `${requestedKm} km per vehicle`]] : []),
  ];
}

/** Build the vendor-facing message from service requirements and anonymous counts only. */
export function vendorQuoteRequestText(p: OperationalProposal, service: Service, dayIndex: number, transport?: TransportQuote, plan?: TransportRow): string {
  if (service.type === "Stay") return stayRequest(p, service, dayIndex);
  const details = service.type === "Transfer" ? transferDetails(p, service, dayIndex, transport, plan) : plan ? [
    ["Transport type", transportModeLabel(service)],
    travelDates(plan.checkIn, plan.checkOut),
    ["Route", line(plan.route)],
    ["Service", line(plan.vehicle)],
    ["Time", time(service.time) || "To be confirmed"],
    ["Travellers", (service.type === "Flight" ? participantCount(p, service) : quantity(plan.units))?.toString() || "To be confirmed"],
  ] : [
    ["Travel date", enquiryDate(addDays(p.start, dayIndex))],
    ["Location", line(p.days[dayIndex]?.location)],
    ["Time", time(service.time) || "To be confirmed"],
    ["Participants", participantCount(p, service)?.toString() || "To be confirmed"],
  ];
  return [
    "Hello,",
    "",
    `Please share availability and a quote for ${line(service.title) || line(service.type) || "this service"}.`,
    ...details.flatMap(([label, value]) => value ? [`${label} · ${value}`] : []),
    "",
    quoteTermsRequest,
    "",
    "Thank you,",
    "Reservations team",
  ].join("\n");
}
