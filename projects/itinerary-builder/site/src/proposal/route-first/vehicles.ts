const VEHICLES = {
  sedan: { id: "sedan", label: "Sedan", singular: "sedan", plural: "sedans", seats: 4 },
  innova: { id: "innova", label: "Innova", singular: "Innova", plural: "Innovas", seats: 6 },
  tempo12: { id: "tempo-12", label: "12-seat Tempo Traveller", singular: "12-seat Tempo Traveller", plural: "12-seat Tempo Travellers", seats: 12 },
  tempo17: { id: "tempo-17", label: "17-seat Tempo Traveller", singular: "17-seat Tempo Traveller", plural: "17-seat Tempo Travellers", seats: 17 },
  coach: { id: "coach", label: "Coach", singular: "coach", plural: "coaches", seats: 41 },
} as const;

export const VEHICLE_OPTIONS = Object.values(VEHICLES);
export type VehicleType = typeof VEHICLE_OPTIONS[number]["id"];

export interface ProposalVehicle {
  type: VehicleType;
  quantity: number;
}

export const MAX_VEHICLE_QUANTITY = 9999;

export function getSuggestedVehicle(travellers: number): ProposalVehicle | null {
  if (!Number.isSafeInteger(travellers) || travellers < 1) return null;

  const { sedan, innova, tempo17, coach } = VEHICLES;
  // Keep familiar cars as the default for groups that fit in one or two Innovas.
  const vehicle = travellers <= sedan.seats ? sedan
    : travellers <= innova.seats * 2 ? innova
    : travellers <= tempo17.seats ? tempo17
    : coach;
  return { type: vehicle.id, quantity: Math.min(MAX_VEHICLE_QUANTITY, Math.ceil(travellers / vehicle.seats)) };
}

export function loadProposalVehicles(value: unknown): ProposalVehicle[] {
  if (!Array.isArray(value)) return [];

  const vehicles = new Map<VehicleType, ProposalVehicle>();
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const { type, quantity } = entry as Partial<ProposalVehicle>;
    const option = VEHICLE_OPTIONS.find((vehicle) => vehicle.id === type);
    if (option && typeof quantity === "number" && Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_VEHICLE_QUANTITY) {
      vehicles.set(option.id, { type: option.id, quantity });
    }
  }
  return [...vehicles.values()];
}

export function vehicleOf(type: VehicleType) {
  return VEHICLE_OPTIONS.find(({ id }) => id === type)!;
}
