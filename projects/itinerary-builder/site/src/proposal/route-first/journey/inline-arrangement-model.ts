import { createFormatters } from "@paryatech/format";
import { addDays, daysBetween, isCivilDate } from "../../../supply/dates";
import { dateAt } from "../../direction-model";
import { details, operations } from "../../l-model";
import type { OperationalProposal } from "../../l-types";
import { uid, type Service, type ServiceVehicleGroup } from "../../model";
import { factsFor } from "../../operations-model";
import { familiesOf } from "../../v4b/families-model";
import { defaultRoomPlan, roomFamilyId, roomPlanOf, type StayRoomChoice } from "../../v4e/rooms-model";
import { mealPlans } from "../../v4g-ui/requirement";
import { makeDifferentIn } from "../../v4j/options";
import { flightService } from "../../v4l/l-flight-panel";
import { flightChoiceOf, replaceFlight } from "../../v4m/m-edit-model";
import { describeStayMealPlan } from "../../v4o/commercial";
import { isVariantAH, isVariantAL } from "../../variant";
import { MAX_VEHICLE_QUANTITY, VEHICLE_OPTIONS } from "../vehicles";
import { transportModeOf } from "../transport-mode";
import { saveTransportWorksheet, transportVehicleDraft, type AccommodationRow, type TransportRow } from "./arrangement-model";

export type StayColumn = "destination" | "check-in" | "check-out" | "category" | "meal-plan" | "nights" | "rooms";
export type TransportColumn = "route" | "vehicle" | "date" | "end-date" | "units";
export const worksheetMealOptions = mealPlans.map(({ value, description }) => ({
  value, label: value === "MAPAI" ? "Half board" : description, description,
}));
export const MAX_WORKSHEET_ROOMS = 9999;
const format = createFormatters();

function quantity(value: string | number, max: number) {
  const number = Number(value);
  if (!Number.isInteger(number) || number < 1 || number > max) throw new Error(`Use 1–${format.number(max)}.`);
  return number;
}

function tripDate(proposal: OperationalProposal, value: string) {
  const last = dateAt(proposal.start, proposal.days.length - 1);
  if (!isCivilDate(value) || !isCivilDate(last) || value < proposal.start || value > last) {
    throw new Error("Choose a date within the trip.");
  }
  return daysBetween(proposal.start, value);
}

function resizeRooms(plan: StayRoomChoice[], count: number, roomType: string, grouped?: OperationalProposal) {
  const firstByFamily = new Map<string, StayRoomChoice>();
  if (grouped) {
    if (count > plan.length) throw new Error("Use the hotel's room editor to add rooms and assign travellers.");
    for (const room of plan) {
      if (!room.travellerIds.length) continue;
      const familyId = roomFamilyId(grouped, room);
      if (!firstByFamily.has(familyId)) firstByFamily.set(familyId, room);
    }
    if (count < firstByFamily.size) throw new Error("Keep at least one room for each family staying here.");
  }
  const familyRooms = new Set(firstByFamily.values());
  const keep = new Set([...familyRooms, ...plan.filter((room) => !familyRooms.has(room))].slice(0, count));
  const resized = plan.filter((room) => keep.has(room));
  for (const room of plan.filter((room) => !keep.has(room))) {
    if (grouped && !room.travellerIds.length) continue;
    const target = grouped && firstByFamily.get(roomFamilyId(grouped, room));
    const index = target ? resized.findIndex(({ id }) => id === target.id) : 0;
    // Keep every guest and their bedding preference when combining rooms.
    const first = resized[index];
    resized[index] = {
      ...first,
      travellerIds: [...new Set([...first.travellerIds, ...room.travellerIds])],
      childBeds: { ...first.childBeds, ...room.childBeds },
      ...(room.beds && { beds: { ...first.beds, ...room.beds } }),
    };
  }
  while (resized.length < count) resized.push({ id: uid(), travellerIds: [], roomTypeName: roomType });
  return resized;
}

export function editAccommodationCell(
  proposal: OperationalProposal, optionId: string, row: AccommodationRow, field: StayColumn, value: string,
) {
  if (!row.service) return;
  const previous = row.service.customerStay;
  const category = field === "category" ? value.trim() : previous?.roomType ?? row.roomCategory ?? "";
  const mealPlan = field === "meal-plan" ? worksheetMealOptions.find(({ value: code }) => code === value)?.description ?? "" : row.mealPlan ?? "";
  const city = field === "destination" ? value.trim() : row.city;
  if (!city) throw new Error("Enter a destination.");

  const checkIn = field === "check-in" ? value : row.checkIn;
  const checkOut = field === "nights" ? addDays(checkIn, quantity(value, proposal.days.length - 1))
    : field === "check-out" ? value : row.checkOut;
  const startIndex = tripDate(proposal, checkIn);
  const endIndex = tripDate(proposal, checkOut);
  if (startIndex >= endIndex) throw new Error("Check-out must be after check-in.");
  const rooms = field === "rooms" ? quantity(value, MAX_WORKSHEET_ROOMS) : row.rooms ?? 1;
  if (city === row.city && checkIn === row.checkIn && checkOut === row.checkOut && rooms === row.rooms
    && (field !== "category" || category === row.roomCategory)
    && (field !== "meal-plan" || mealPlan === (describeStayMealPlan(row.mealPlan)?.label ?? row.mealPlan ?? ""))) return;

  const { proposal: current, service } = makeDifferentIn(proposal, row.service.id, optionId);
  const id = service.id;
  const source = current.days.find((day) => day.services.some((line) => line.id === id));
  const linkedLines = source?.plan?.filter((line) => line.serviceId === id) ?? [];
  const stay: Service = {
    ...service,
    ...(field === "destination" || field === "category" ? { description: category ? `${category} in ${city}.` : `Stay in ${city}.` } : {}),
    customerStay: { destination: previous?.destination || field === "destination" ? city : undefined, checkIn, checkOut, rooms, roomType: category, mealPlan },
  };
  const grouped = isVariantAH() && familiesOf(current).length > 1 && field === "rooms";
  const plan = roomPlanOf(current, service) ?? (grouped ? defaultRoomPlan(current) : undefined);
  let nextPlan = plan?.length && field === "rooms" ? resizeRooms(plan, rooms, category, grouped ? current : undefined) : plan;
  if (field === "category") nextPlan = nextPlan?.map((room) => ({ ...room, roomTypeName: category, roomTypeId: undefined }));
  const ops = operations(current);
  const oldOptions = ops.rateQuotes?.[id]?.options;
  const { [id]: _stale, ...rateQuotes } = ops.rateQuotes ?? {};
  if (oldOptions?.kind === "stay" || grouped && nextPlan)
    rateQuotes[id] = { options: { ...oldOptions, kind: "stay", roomPlan: nextPlan } };
  const l = details(current);
  const prior = l.selections[id] ?? { tierId: "", participantIds: [], vehicles: 1, bags: 0, handBags: 0 };
  const dates = { startDay: startIndex + 1, endDay: endIndex + 1 };
  const next: OperationalProposal = {
    ...current,
    days: current.days.map((day, index) => {
      if (day.id === source?.id && index === startIndex) {
        return { ...day, services: day.services.map((line) => line.id === id ? stay : line) };
      }
      if (index === startIndex) return {
        ...day, services: [...day.services, stay],
        ...(linkedLines.length > 0 && { plan: [...(day.plan ?? []), ...linkedLines] }),
      };
      return day.id === source?.id
        ? { ...day, services: day.services.filter((line) => line.id !== id), plan: day.plan?.filter((line) => line.serviceId !== id) }
        : day;
    }),
    l: { ...l, selections: { ...l.selections, [id]: { ...prior, ...dates } } },
    operations: {
      ...ops, rateQuotes, ratesReviewed: false,
      facts: { ...ops.facts, [id]: { ...factsFor(current, service, dates.startDay), ...dates, roomType: category, mealPlan, quantity: rooms, basis: "Per room" } },
    },
  };
  return { proposal: next, id };
}

export function catalogVehicle(name: string) {
  return VEHICLE_OPTIONS.find(({ label }) => label.toLowerCase() === name.trim().toLowerCase());
}

export function editTransportCell(
  proposal: OperationalProposal, optionId: string, row: TransportRow, field: TransportColumn, value: string, fleet?: ServiceVehicleGroup[],
) {
  if (fleet && !fleet.length) throw new Error("Set units for at least one vehicle.");
  const route = field === "route" ? value.trim() : row.route;
  const picked = fleet && transportVehicleDraft(fleet.map((group) => ({ ...group, units: quantity(group.units, MAX_VEHICLE_QUANTITY) })));
  const vehicle = picked?.vehicle ?? (field === "vehicle" && value !== row.vehicle ? catalogVehicle(value)?.label ?? value.trim() : row.vehicle);
  const typed = isVariantAL() && row.service.type !== "Flight";
  if (!route && !typed) throw new Error("Enter a route or leg.");
  if (field === "vehicle" && !vehicle && row.service.type !== "Flight"
    && (!typed || row.service.type === "Transfer")) throw new Error("Enter the vehicle name.");
  const units = picked?.units ?? (field === "units" ? quantity(value, MAX_VEHICLE_QUANTITY) : row.units);
  const checkIn = field === "date" ? value : row.checkIn;
  const checkOut = field === "end-date" ? value || checkIn : row.checkOut ?? checkIn;
  const first = tripDate(proposal, checkIn);
  const last = tripDate(proposal, checkOut);
  if (last < first) throw new Error("End date must be on or after the start date.");
  const dayId = proposal.days[first].id;
  if (row.service.type === "Flight") {
    if (route === row.route && vehicle === row.vehicle && units === row.units && checkIn === row.checkIn) return;
    const [from, to] = route.split("→").map((part) => part.trim());
    if (field === "route" && (!from || !to || route.split("→").length !== 2)) {
      throw new Error("Enter the departure and arrival separated by →.");
    }
    const { proposal: current, service } = isVariantAL() ? { proposal, service: row.service } : makeDifferentIn(proposal, row.service.id, optionId);
    const id = service.id;
    const choice = flightChoiceOf(service, dayId);
    if (field === "route") Object.assign(choice, { from, to });
    if (field === "vehicle") choice.flight = vehicle;
    const moved = replaceFlight(current, id, choice, (draft, serviceId) => {
      const flight = flightService(draft, serviceId);
      return {
        ...service,
        ...(field === "route" && { title: flight.title }),
        ...(field === "vehicle" && { description: flight.description }),
      };
    }, false);
    const ops = operations(moved);
    const l = details(moved);
    const selection = l.selections[id];
    const facts = factsFor(current, service, first + 1);
    const leg = field === "route" ? { pickup: from, dropoff: to } : {};
    const dates = { startDay: first + 1, endDay: first + 1 };
    const next: OperationalProposal = {
      ...moved,
      ...(selection && { l: { ...l, selections: { ...l.selections, [id]: { ...selection, ...dates, vehicles: units } } } }),
      operations: { ...ops, ratesReviewed: false,
        facts: { ...ops.facts, [id]: { ...facts, ...leg, ...dates, quantity: units } },
      },
    };
    return { proposal: next, id };
  }
  const next = saveTransportWorksheet(proposal, optionId,
    { dayId, route, vehicle, units, fleet: picked?.fleet, endDayId: proposal.days[last].id,
      ...(typed && { mode: transportModeOf(row.service), title: row.service.title }) }, row, catalogVehicle(vehicle));
  const id = next?.days[first].services.find((service) =>
    (!service.tierIds || service.tierIds.includes(optionId))
    && (service.id === row.service.id || service.tierGroup === (row.service.tierGroup ?? row.service.id)))?.id;
  return next && id ? { proposal: next, id } : undefined;
}
