import type { IconName } from "../icons";
import { SERVICE_TYPES } from "./serviceTypes";

/** What a sales query (lead) is asking for. Service-specific types reuse the service-type glyphs. */
export type QueryType = "trip" | "flight" | "accommodation" | "visa" | "cruise" | "transport";

export interface QueryTypeMeta {
  label: string;
  icon: IconName;
}

export const QUERY_TYPES: Record<QueryType, QueryTypeMeta> = {
  trip: { label: "Trip", icon: "luggage" },
  flight: { label: "Flight", icon: SERVICE_TYPES.flight.icon },
  accommodation: { label: "Accommodation", icon: SERVICE_TYPES.accommodation.icon },
  visa: { label: "Visa", icon: SERVICE_TYPES.visa.icon },
  cruise: { label: "Cruise", icon: SERVICE_TYPES.cruise.icon },
  transport: { label: "Transport", icon: SERVICE_TYPES.transport.icon },
};

export const QUERY_TYPE_IDS = Object.keys(QUERY_TYPES) as QueryType[];
