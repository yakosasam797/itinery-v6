import type { OperationalProposal } from "../l-types";
import type { Service, ServiceVehicle } from "../model";

export const transportPurposes = [
  { value: "airport-pickup", label: "Airport pickup" },
  { value: "airport-drop", label: "Airport drop-off" },
  { value: "station-pickup", label: "Station pickup" },
  { value: "station-drop", label: "Station drop-off" },
  { value: "intercity", label: "One-way intercity transfer" },
  { value: "local", label: "Local sightseeing or hourly hire" },
  { value: "outstation", label: "Round trip or multi-day outstation" },
] as const;

export const transportPriceMethods = [
  { value: "total", label: "All-in total" },
  { value: "fixed", label: "Fixed fare per vehicle" },
  { value: "local", label: "Hours and kilometres package" },
  { value: "outstation", label: "Per kilometre" },
  { value: "daily", label: "Daily hire per vehicle" },
] as const;

export type TransportPurpose = (typeof transportPurposes)[number]["value"];
export type TransportPricing = { kind: "total" }
  | { kind: "fixed"; rate: number; fees?: number }
  | { kind: "local"; rate: number; includedHours: number; includedKm: number; hours: number; km: number; extraHourRate?: number; extraKmRate?: number; fees?: number }
  | { kind: "outstation"; rate: number; days: number; km: number; garageKm?: number; minimumKm?: number; driverAllowance?: number; fees?: number }
  | { kind: "daily"; rate: number; days: number; km: number; includedKm: number; extraKmRate?: number; driverAllowance?: number; fees?: number };

export interface TransportVehicle {
  model?: string;
  /** The model field describes a mix of vehicle types with different counts. */
  mixed?: true;
  exactModel: boolean;
  count: number;
  /** Seats available to travellers in each vehicle. The driver is excluded. */
  seatsPerVehicle?: number;
  bagsPerVehicle?: number;
  checkedBags?: number;
  handBags?: number;
}

export interface TransportQuote {
  purpose?: TransportPurpose;
  pickup?: string;
  dropoff?: string;
  vehicle: TransportVehicle;
  pricing: TransportPricing;
}

const positiveInteger = (value: number) => Number.isSafeInteger(value) && value > 0;
const nonnegativeInteger = (value: number) => Number.isSafeInteger(value) && value >= 0;
const hundredths = (value: number) => Math.round(value * 100);
const validNumber = (value: number) => value >= 0 && Number.isSafeInteger(hundredths(value)) && hundredths(value) / 100 === value;
const difference = (a: number, b: number) => Math.max(0, hundredths(a) - hundredths(b)) / 100;

export function transportVehicleError({ exactModel, model, count, seatsPerVehicle, bagsPerVehicle, checkedBags, handBags }: TransportVehicle) {
  if (!positiveInteger(count)) return "Enter a whole vehicle count of one or more.";
  if (exactModel && !model?.trim()) return "Enter the required vehicle model.";
  if (seatsPerVehicle !== undefined && (!positiveInteger(seatsPerVehicle) || !Number.isSafeInteger(seatsPerVehicle * count)))
    return "Enter a whole number of passenger seats per vehicle.";
  if ([bagsPerVehicle, checkedBags, handBags].some((value) => value !== undefined && !nonnegativeInteger(value)))
    return "Enter a whole number of bags.";
  return null;
}

interface Charge {
  label: string;
  quantity: number;
  rate: number;
}

function chargesFor(pricing: Exclude<TransportPricing, { kind: "total" }>): Charge[] | null {
  const { kind, rate, fees = 0 } = pricing;
  const charges: Charge[] = [];
  if (!validNumber(rate) || !validNumber(fees)) return null;
  if (kind === "fixed") charges.push({ label: "Fixed fare", quantity: 1, rate });
  if (kind === "local") {
    const { hours, km, includedHours, includedKm, extraHourRate, extraKmRate } = pricing;
    if (![hours, km, includedHours, includedKm].every(validNumber)) return null;
    const extraHours = difference(hours, includedHours);
    const extraKm = difference(km, includedKm);
    if ((extraHours > 0 && extraHourRate === undefined) || (extraKm > 0 && extraKmRate === undefined)) return null;
    charges.push(
      { label: "Base package", quantity: 1, rate },
      { label: "Extra hours", quantity: extraHours, rate: extraHourRate ?? 0 },
      { label: "Extra kilometres", quantity: extraKm, rate: extraKmRate ?? 0 },
    );
  }
  if (kind === "outstation" || kind === "daily") {
    const { days, km, driverAllowance = 0 } = pricing;
    if (!positiveInteger(days) || !validNumber(km) || !validNumber(driverAllowance)) return null;
    if (kind === "outstation") {
      const { garageKm = 0, minimumKm = 0 } = pricing;
      if (![garageKm, minimumKm].every(validNumber)) return null;
      charges.push({
        label: "Billable kilometres",
        quantity: Math.max(hundredths(km) + hundredths(garageKm), hundredths(minimumKm) * days) / 100, rate,
      });
    } else {
      if (!validNumber(pricing.includedKm)) return null;
      const extraKm = difference(km, pricing.includedKm * days);
      if (extraKm > 0 && pricing.extraKmRate === undefined) return null;
      charges.push({ label: "Daily hire", quantity: days, rate },
        { label: "Extra kilometres", quantity: extraKm, rate: pricing.extraKmRate ?? 0 });
    }
    charges.push({ label: "Driver allowance", quantity: days, rate: driverAllowance });
  }
  return charges;
}

export function transportCostLines({ vehicle, pricing }: TransportQuote) {
  if (pricing.kind === "total" || vehicle.mixed || transportVehicleError(vehicle)) return null;
  const charges = chargesFor(pricing);
  if (!charges || !charges.every(({ quantity, rate }) => validNumber(quantity) && validNumber(rate))) return null;
  const lines = charges.filter(({ quantity }) => quantity > 0).map(({ label, quantity, rate }) => {
    const perVehicle = (BigInt(hundredths(quantity)) * BigInt(hundredths(rate)) + 50n) / 100n;
    return { label, quantity, amountInCents: Number(perVehicle * BigInt(vehicle.count)) };
  });
  if (pricing.fees) lines.push({ label: "Trip fees", quantity: 1, amountInCents: hundredths(pricing.fees) });
  if (!lines.every(({ amountInCents }) => Number.isSafeInteger(amountInCents))) return null;
  return lines;
}

export function calculateTransportCost(quote: TransportQuote): number | null {
  const lines = transportCostLines(quote);
  const total = lines?.reduce((sum, { amountInCents }) => sum + amountInCents, 0);
  return total !== undefined && Number.isSafeInteger(total) ? total / 100 : null;
}

export function emptyTransportPricing(kind: TransportPricing["kind"]): TransportPricing {
  switch (kind) {
    case "total": return { kind };
    case "fixed": return { kind, rate: NaN };
    case "local": return { kind, rate: NaN, includedHours: NaN, includedKm: NaN, hours: NaN, km: NaN };
    case "outstation": return { kind, rate: NaN, days: 1, km: NaN };
    case "daily": return { kind, rate: NaN, days: 1, km: NaN, includedKm: NaN };
  }
}

export function transportQuoteDraft(proposal: OperationalProposal, service: Service, saved?: TransportQuote): TransportQuote {
  const fleet = service.vehicle?.fleet;
  if (saved && !fleet?.length) return saved;
  const facts = proposal.operations?.facts[service.id];
  const choice = proposal.l?.selections[service.id];
  const rate = proposal.operations?.rateQuotes?.[service.id]?.options;
  const transfer = rate?.kind === "transport" ? rate : undefined;
  const count = transfer?.vehicles || choice?.vehicles || 1;
  const seats = service.vehicle?.seats;
  const bags = service.vehicle?.bags;
  const luggage = {
    checkedBags: saved?.vehicle.checkedBags ?? (transfer?.bags || choice?.bags || undefined),
    handBags: saved?.vehicle.handBags ?? (choice?.handBags || undefined),
  };
  if (fleet?.length) return {
    purpose: saved?.purpose,
    pickup: saved ? saved.pickup : transfer?.from || facts?.pickup,
    dropoff: saved ? saved.dropoff : transfer?.to || facts?.dropoff,
    vehicle: {
      model: service.vehicle?.type,
      mixed: true,
      exactModel: false,
      count: fleet.reduce((total, { units }) => total + units, 0),
      ...luggage,
    },
    pricing: { kind: "total" },
  };
  return {
    pickup: transfer?.from || facts?.pickup,
    dropoff: transfer?.to || facts?.dropoff,
    vehicle: {
      model: service.vehicle?.type.replace(/^\d+\s+(?:×\s+)?/, "") || undefined,
      exactModel: false,
      count,
      seatsPerVehicle: seats && seats % count === 0 ? seats / count : choice?.manual?.seats,
      bagsPerVehicle: bags !== undefined && bags % count === 0 ? bags / count : choice?.manual?.bagCapacity,
      ...luggage,
    },
    pricing: { kind: "total" },
  };
}

export function transportDescription(quote: TransportQuote) {
  const { purpose, vehicle: { model, count, mixed } } = quote;
  return [
    transportPurposes.find(({ value }) => value === purpose)?.label,
    model?.trim() && (mixed ? model.trim() : `${count} × ${model.trim()}`),
  ].filter(Boolean).join(" · ");
}

export function mixedFleetCapacity(vehicle?: ServiceVehicle) {
  if (!vehicle?.fleet?.length) return;
  return {
    seats: vehicle.fleet.every(({ seatsPerVehicle }) => positiveInteger(seatsPerVehicle ?? 0)) ? vehicle.seats : undefined,
    bags: vehicle.fleet.every(({ bagsPerVehicle }) => nonnegativeInteger(bagsPerVehicle ?? -1)) ? vehicle.bags : undefined,
  };
}

export function transportCapacityWarnings(proposal: OperationalProposal, service: Service, { vehicle }: TransportQuote) {
  const { count, seatsPerVehicle, bagsPerVehicle, checkedBags } = vehicle;
  if (transportVehicleError(vehicle)) return [];
  const people = proposal.l?.selections[service.id]?.participantIds;
  const passengers = people?.length ? new Set(people).size : service.optional ? 0 : proposal.travelers;
  const fleet = mixedFleetCapacity(service.vehicle);
  const seats = fleet ? fleet.seats : seatsPerVehicle !== undefined ? count * seatsPerVehicle : undefined;
  const capacity = fleet ? fleet.bags : bagsPerVehicle !== undefined ? count * bagsPerVehicle : undefined;
  return [
    seats !== undefined && passengers > seats ? `The fleet has ${seats} passenger seats for ${passengers} travellers. Confirm a split arrangement or change the vehicle plan.` : "",
    capacity !== undefined && checkedBags !== undefined && checkedBags > capacity
      ? `The fleet has space for ${capacity} checked bags. The group has ${checkedBags}. Confirm a separate luggage arrangement or change the vehicle plan.` : "",
  ].filter(Boolean);
}
