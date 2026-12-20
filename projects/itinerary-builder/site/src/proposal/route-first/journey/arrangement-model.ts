import { daysBetween, isCivilDate } from "../../../supply/dates";
import { dateAt, type PlannerDay } from "../../direction-model";
import { details, operations } from "../../l-model";
import type { OperationalProposal } from "../../l-types";
import type { Service, ServiceVehicle, ServiceVehicleGroup } from "../../model";
import { factsFor } from "../../operations-model";
import { stayDetails } from "../../v4-itinerary";
import { roomPlanOf } from "../../v4e/rooms-model";
import { booksHotels, endPlace, isTransport, ranges } from "../../v4j/j-model";
import { makeDifferentIn } from "../../v4j/options";
import { clearCommercialQuote, commercialServiceSignature, setCommercialManual } from "../../v4o/commercial";
import { addEntry, insertByTime } from "../../v4l/l-day-model";
import { transportQuoteDraft } from "../../v4s/transport-cost";
import { routeDayContext, stayWindow } from "../model";
import { isRouteHire } from "../transport";
import { transportDefinition, transportModeOf, type TransportMode } from "../transport-mode";

export type AccommodationWindow = NonNullable<ReturnType<typeof stayWindow>>;

export interface AccommodationRow extends AccommodationWindow {
  id: string;
  service?: Service;
  roomCategory?: string;
  mealPlan?: string;
  rooms?: number;
}

export function accommodationWorksheet(plan: OperationalProposal, view: OperationalProposal) {
  const windows = plan.days.flatMap(({ id }) => {
    const window = stayWindow(plan, id);
    return window?.dayId === id ? [window] : [];
  });
  const occupied = new Set<number>();
  const saved = view.days.flatMap((day, index) => day.services.flatMap((service): AccommodationRow[] => {
    if (service.type !== "Stay") return [];
    const { customerStay } = service;
    const datesSaved = Boolean(customerStay && isCivilDate(customerStay.checkIn) && isCivilDate(customerStay.checkOut)
      && customerStay.checkOut > customerStay.checkIn);
    const details = stayDetails(view, service);
    const checkIn = datesSaved ? customerStay!.checkIn : dateAt(view.start, index);
    const checkOut = datesSaved ? customerStay!.checkOut : dateAt(view.start, index + details.nights);
    const nights = datesSaved ? daysBetween(checkIn, checkOut) : details.nights;
    if (!service.optional) {
      const start = isCivilDate(view.start) && isCivilDate(checkIn) ? daysBetween(view.start, checkIn) : index;
      for (let night = Math.max(0, start); night < Math.min(start + nights, view.days.length - 1); night++) {
        occupied.add(night);
      }
    }
    const roomPlan = roomPlanOf(view, service);
    const roomNames = [...new Set(roomPlan?.map(({ roomTypeName }) => roomTypeName?.trim()).filter(Boolean))];
    return [{
      id: service.id,
      service,
      dayId: day.id,
      city: customerStay?.destination || stayWindow(plan, day.id)?.city || endPlace(day.location) || view.destination,
      checkIn,
      checkOut,
      nights,
      roomCategory: roomNames.length ? roomNames.join(", ") : customerStay?.roomType,
      mealPlan: customerStay?.mealPlan,
      rooms: roomPlan?.length || customerStay?.rooms || details.rooms,
    }];
  }));
  const missing = booksHotels(plan) ? windows.flatMap((window): AccommodationRow[] => {
    const first = plan.days.findIndex(({ id }) => id === window.dayId);
    const length = Math.max(0, Math.min(window.nights, plan.days.length - 1 - first));
    const gaps = ranges(Array.from({ length }, (_, offset) => first + offset).filter((night) => !occupied.has(night)));
    return gaps.map(({ from, to }) => ({
      ...window,
      id: `unfilled-${plan.days[from].id}`,
      dayId: plan.days[from].id,
      checkIn: dateAt(plan.start, from),
      checkOut: dateAt(plan.start, to + 1),
      nights: to - from + 1,
    }));
  }) : [];
  return { windows, rows: [...saved, ...missing].sort((a, b) => a.checkIn.localeCompare(b.checkIn)) };
}

export interface TransportRow {
  service: Service;
  dayId: string;
  route: string;
  vehicle: string;
  units: number;
  checkIn: string;
  checkOut?: string;
}

export type TransportDraft = {
  dayId: string;
  route: string;
  vehicle: string;
  units: number;
  endDayId?: string;
  fleet?: ServiceVehicleGroup[];
  mode?: TransportMode;
  title?: string;
  supplierAmount?: number | null;
};

export function worksheetTransportCost(proposal: OperationalProposal, optionId: string, serviceId: string, amount: number | null) {
  if (amount === null) return clearCommercialQuote(proposal, optionId, serviceId);
  const previous = proposal.commercialOptions?.[optionId]?.lines[serviceId]?.manual;
  const supplier = previous?.supplier === "Agency data" ? "" : previous?.supplier ?? "";
  return setCommercialManual(proposal, optionId, serviceId, {
    supplier, currency: "INR", amount,
    origin: previous?.origin ?? (supplier ? "vendor-quote" : "agency-data"),
    reference: previous?.reference, note: previous?.note,
  });
}

export function worksheetVehicleGroups({ service, vehicle, units }: TransportRow): ServiceVehicleGroup[] {
  if (service.vehicle?.fleet?.length) return service.vehicle.fleet;
  if (!vehicle) return [];
  const { seats = 0, bags = 0, ac } = service.vehicle ?? {};
  return [{ name: vehicle, units, seatsPerVehicle: seats > 0 && seats % units === 0 ? seats / units : undefined,
    bagsPerVehicle: bags > 0 && bags % units === 0 ? bags / units : undefined, ac }];
}

export function transportVehicleDraft(fleet: ServiceVehicleGroup[]) {
  return {
    fleet,
    vehicle: fleet.length === 1 ? fleet[0].name : fleet.map(({ name, units }) => `${units} × ${name}`).join(" + "),
    units: fleet.reduce((total, { units }) => total + units, 0),
  };
}

function transportFields(proposal: OperationalProposal, day: PlannerDay, index: number, service: Service, optionId: string) {
  const selection = proposal.l?.selections[service.id];
  const facts = factsFor(proposal, service, index + 1);
  const line = proposal.commercialOptions?.[optionId]?.lines[service.id];
  const manual = line?.manual?.transport && line.signature === commercialServiceSignature(proposal, service.id)
    ? line.manual.transport : undefined;
  const quote = service.type === "Transfer" ? transportQuoteDraft(proposal, service, manual) : undefined;
  const fleet = service.vehicle?.fleet;
  const mixed = fleet?.length ? transportVehicleDraft(fleet) : undefined;
  const name = mixed?.vehicle ?? quote?.vehicle.model ?? service.vehicle?.type;
  const fallback = service.type === "Flight" ? service.description.split(" · ")[0] : "";
  return {
    pickup: quote?.pickup || facts.pickup,
    dropoff: quote?.dropoff || facts.dropoff,
    vehicle: name || fallback || (service.type === "Transfer" || service.transportMode ? "" : service.type),
    units: mixed?.units ?? (manual?.vehicle.count || selection?.vehicles || facts.quantity || quote?.vehicle.count || 1),
    from: facts.startDay || index + 1,
    to: facts.endDay || facts.startDay || index + 1,
    defaultRoute: routeDayContext(proposal, day.id) || day.location,
  };
}

export function transportWorksheetRow(proposal: OperationalProposal, index: number, service: Service, optionId: string): TransportRow {
  const day = proposal.days[index];
  const fields = transportFields(proposal, day, index, service, optionId);
  const route = isRouteHire(service) && fields.pickup && fields.dropoff ? `${fields.pickup} → ${fields.dropoff}`
    : service.transportRoute ?? (fields.pickup && fields.dropoff ? `${fields.pickup} → ${fields.dropoff}`
      : (isRouteHire(service) && service.description) || service.title || fields.defaultRoute);
  const dateIndex = (day: number) => Math.max(0, Math.min(proposal.days.length - 1, day - 1));
  return {
    service, dayId: day.id, route, vehicle: fields.vehicle, units: fields.units,
    checkIn: dateAt(proposal.start, dateIndex(fields.from)),
    checkOut: fields.to > fields.from ? dateAt(proposal.start, dateIndex(fields.to)) : undefined,
  };
}

export function transportWorksheet(proposal: OperationalProposal, optionId: string): TransportRow[] {
  return proposal.days.flatMap((day, index) => day.services.filter(isTransport)
    .map((service) => transportWorksheetRow(proposal, index, service, optionId)));
}

export function saveTransportWorksheet(
  proposal: OperationalProposal, optionId: string, draft: TransportDraft, existing?: TransportRow,
  catalogVehicle?: { seats: number },
) {
  const { dayId, route, units, endDayId, fleet, mode, supplierAmount } = draft;
  const definition = mode && transportDefinition(mode);
  const title = definition ? draft.title?.trim() || definition.label : route;
  const road = !definition || definition.serviceType === "Transfer";
  const targetIndex = proposal.days.findIndex(({ id }) => id === dayId);
  if (targetIndex < 0) throw new Error("Choose a day for this transport.");
  const endIndex = endDayId === undefined ? undefined : proposal.days.findIndex(({ id }) => id === endDayId);
  if (endIndex !== undefined && endIndex < targetIndex) throw new Error("End date must be on or after the start date.");
  const previousFleet = existing ? worksheetVehicleGroups(existing) : [];
  const sameFleet = !fleet || fleet.length === previousFleet.length
    && fleet.every(({ name, units }) => previousFleet.some((group) => group.name === name && group.units === units));
  const vehicle = fleet && sameFleet && existing ? existing.vehicle : draft.vehicle;
  const samePlan = existing && sameFleet && dayId === existing.dayId && route === existing.route && vehicle === existing.vehicle && units === existing.units
    && (!mode || mode === transportModeOf(existing.service))
    && (endIndex === undefined || dateAt(proposal.start, endIndex) === (existing.checkOut ?? existing.checkIn));
  if (samePlan && (!definition || title === existing.service.title)) {
    return supplierAmount === undefined ? null
      : { ...proposal, ...worksheetTransportCost(proposal, optionId, existing.service.id, supplierAmount) };
  }
  const fork = existing && (proposal.tiers?.length ?? 0) > 1 ? makeDifferentIn(proposal, existing.service.id, optionId) : undefined;
  const current = fork?.proposal ?? proposal;
  const old = fork?.service ?? existing?.service;
  const id = old?.id;
  const sourceDay = current.days.find(({ id: sourceId }) => sourceId === existing?.dayId);
  const linkedLine = sourceDay?.plan?.find(({ serviceId }) => serviceId === id);
  const startDay = targetIndex + 1;
  const priorFacts = old ? factsFor(current, old, startDay) : undefined;
  const endDay = endIndex !== undefined ? endIndex + 1
    : Math.min(current.days.length, startDay + (priorFacts ? Math.max(0, priorFacts.endDay - priorFacts.startDay) : 0));
  const [pickup, ...rest] = route.split("→").map((part) => part.trim());
  const dropoff = rest.join(" → ");
  const previous = old?.vehicle;
  const oldUnits = existing?.units ?? 1;
  const known = vehicle === existing?.vehicle;
  const capacity = (total: number | undefined) => known && total && total % oldUnits === 0 ? total / oldUnits * units : 0;
  const nextVehicle: ServiceVehicle | undefined = !road && !vehicle ? undefined : fleet?.length && (!known || !sameFleet || units !== oldUnits) ? {
    type: fleet.length === 1 && units > 1 ? `${units} × ${vehicle}` : vehicle,
    seats: fleet.every(({ seatsPerVehicle }) => seatsPerVehicle !== undefined)
      ? fleet.reduce((total, group) => total + group.seatsPerVehicle! * group.units, 0) : 0,
    bags: fleet.every(({ bagsPerVehicle }) => bagsPerVehicle !== undefined)
      ? fleet.reduce((total, group) => total + group.bagsPerVehicle! * group.units, 0) : 0,
    ...(fleet.every(({ ac }) => ac !== undefined) && { ac: fleet.every(({ ac }) => ac) }),
    ...(fleet.length > 1 && { fleet }),
  } : {
    type: road && units > 1 ? `${units} × ${vehicle}` : vehicle,
    seats: known ? capacity(previous?.seats) : (catalogVehicle?.seats ?? 0) * units,
    bags: capacity(previous?.bags),
    ...(known && previous?.ac !== undefined && { ac: previous.ac }),
  };
  const typedService = definition ? { type: definition.serviceType, transportMode: mode, transportRoute: route } : {};
  let serviceId = id;
  const days = current.days.map((day, index) => {
    if (!old) {
      if (index !== targetIndex) return day;
      const added = addEntry(day, { kind: "transport", name: title, subtext: "", time: "", vehicleType: vehicle });
      serviceId = added.serviceId;
      return { ...added.day, services: added.day.services.map((service) => service.id === serviceId
        ? { ...service, ...typedService, vehicle: nextVehicle, ...((proposal.tiers?.length ?? 0) > 1 && { tierIds: [optionId] }) } : service) };
    }
    const isSource = day.id === sourceDay?.id;
    if (!isSource && index !== targetIndex) return day;
    const next = {
      ...old,
      ...typedService,
      title: definition ? title : route === existing?.route || isRouteHire(old) || old.transportMode ? old.title : route,
      description: isRouteHire(old) && route !== existing?.route ? route : old.description,
      vehicle: known && sameFleet && units === oldUnits && previous && (road || vehicle) ? previous : nextVehicle,
      ...((endDayId !== undefined && !known || definition && mode !== transportModeOf(old)) && { image: "", photo: undefined, inventoryItemId: undefined }),
    };
    if (isSource && index === targetIndex) {
      return { ...day, services: day.services.map((service) => service.id === id ? next : service) };
    }
    if (isSource) return { ...day, services: day.services.filter((service) => service.id !== id), plan: day.plan?.filter((line) => line.serviceId !== id) };
    const services = [...day.services, next];
    if (!linkedLine) return { ...day, services };
    const timeOf = (line: typeof linkedLine) => line.serviceId
      ? services.find(({ id }) => id === line.serviceId)?.time ?? "" : line.time;
    const plan = insertByTime(day.plan ?? [], { ...linkedLine, time: next.time }, timeOf)
      .map((line) => line.id === linkedLine.id ? linkedLine : line);
    return { ...day, services, plan };
  });
  if (!serviceId) throw new Error("This transport could not be saved.");
  const l = details(current);
  const ops = operations(current);
  const selection = l.selections[serviceId] ?? { tierId: "", participantIds: [], bags: 0, handBags: 0 };
  // An inline edit replaces the old quoted itinerary inputs. The commercial ledger retains its history.
  const rateQuotes = !samePlan && endDayId !== undefined && ops.rateQuotes?.[serviceId]?.options?.kind === "transport"
    ? Object.fromEntries(Object.entries(ops.rateQuotes).filter(([id]) => id !== serviceId)) : ops.rateQuotes;
  const next: OperationalProposal = {
    ...current,
    days,
    l: { ...l, selections: { ...l.selections, [serviceId]: {
      ...selection, startDay, endDay, vehicles: units,
    } } },
    operations: { ...ops, rateQuotes, facts: { ...ops.facts, [serviceId]: {
      roomType: "", mealPlan: "", confirmation: "To confirm" as const, ...priorFacts,
      startDay, endDay, quantity: units, basis: road ? "Per vehicle" : "Per person", pickup: dropoff ? pickup : "", dropoff,
    } }, ratesReviewed: false },
  };
  if (supplierAmount !== undefined) return { ...next, ...worksheetTransportCost(next, optionId, serviceId, supplierAmount) };
  // A title edit can migrate a legacy service to the typed form without changing the quoted journey.
  const cost = current.commercialOptions?.[optionId];
  const line = cost?.lines[serviceId];
  if (samePlan && cost && line && line.signature === commercialServiceSignature(current, serviceId)) {
    const signature = commercialServiceSignature(next, serviceId);
    if (signature && signature !== line.signature)
      return { ...next, commercialOptions: { ...next.commercialOptions, [optionId]: {
        ...cost, lines: { ...cost.lines, [serviceId]: { ...line, signature } },
      } } };
  }
  return next;
}
