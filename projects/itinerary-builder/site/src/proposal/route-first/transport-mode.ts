import type { Service } from "../model";

export const transportModes = [
  { value: "private-transfer", label: "Private transfer", serviceType: "Transfer" },
  { value: "self-drive", label: "Self-drive", serviceType: "Transfer" },
  { value: "train", label: "Train", serviceType: "Train" },
  { value: "boat", label: "Boat", serviceType: "Ferry" },
] as const;

export type TransportMode = (typeof transportModes)[number]["value"];

export function transportModeOf(service?: Pick<Service, "type" | "transportMode">) {
  if (service?.transportMode) return service.transportMode;
  if (service?.type === "Train") return "train";
  if (service?.type === "Ferry") return "boat";
  return "private-transfer";
}

export function transportDefinition(mode: TransportMode) {
  return transportModes.find(({ value }) => value === mode) ?? transportModes[0];
}

export function transportModeLabel(service: Pick<Service, "type" | "transportMode">) {
  return service.type === "Flight" ? "Flight" : transportDefinition(transportModeOf(service)).label;
}
