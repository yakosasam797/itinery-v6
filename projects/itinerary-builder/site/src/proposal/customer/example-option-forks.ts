import type { PlannerProposal } from "../direction-model";
import type { Service } from "../model";
import { exampleVehicles } from "./example-stay-media";

// V4 · D only: Comfort and Premium differ hotel by hotel and car by car in the four showcase examples.
// Each changed service is forked the way staff fork one (tiers-model `forkService`): the Comfort copy keeps the
// original id, the Premium copy gets its own id, and both share a `tierGroup`. Services without an entry stay
// shared by both options (the airport pickups), so the customer page can show "Same in both options".
// Photos: public/proposal-media/credits.md. Hotel names and prices are example data, not real quotes.

export const exampleTierIds = { comfort: "comfort", premium: "premium" } as const;
const media = import.meta.env.BASE_URL + "proposal-media/stays/";

type StayChange = { title: string; photo: string; roomType?: string; mealPlan?: string };
type Fork = {
  comfort?: StayChange;
  premium: StayChange | { vehicle: keyof typeof exampleVehicles };
  /** Extra selling price for Premium, on the service's own price line. */
  upgrade: number;
};

const forks: Record<string, Fork> = {
  // Rajasthan (Heritage atlas and Journey atlas · Rajasthan)
  "jaipur-stay": { upgrade: 36000,
    comfort: { title: "Samode Haveli", photo: media + "jaipur-samode-haveli.jpg" },
    premium: { title: "Rambagh Palace", photo: media + "jaipur-haveli.jpg", roomType: "Palace room", mealPlan: "Breakfast and dinner" } },
  "pushkar-stay": { upgrade: 6000,
    comfort: { title: "Clarks Safari Pushkar", photo: media + "pushkar-heritage.jpg", roomType: "Deluxe double" },
    premium: { title: "Pushkar Palace", photo: media + "pushkar-palace.jpg", roomType: "Lake-view suite" } },
  "jodhpur-stay": { upgrade: 32000,
    comfort: { title: "Singhvi’s Haveli", photo: media + "jodhpur-singhvi-haveli.jpg" },
    premium: { title: "Umaid Bhawan Palace", photo: media + "jodhpur-haveli.jpg", roomType: "Palace room" } },
  "udaipur-stay": { upgrade: 38000,
    comfort: { title: "Amet Haveli", photo: media + "udaipur-lakeside-haveli.jpg", roomType: "Lake-view double" },
    premium: { title: "Taj Lake Palace", photo: media + "udaipur-lake-hotel.jpg", roomType: "Luxury lake-view room", mealPlan: "Breakfast and dinner" } },
  "ajmer-drive": { upgrade: 0, premium: { vehicle: "suv" } },
  "jodhpur-drive": { upgrade: 0, premium: { vehicle: "suv" } },
  "aravalli-drive": { upgrade: 0, premium: { vehicle: "suv" } },
  "udaipur-drop": { upgrade: 0, premium: { vehicle: "suv" } },
  // Bali (Trip guide and Journey atlas · Bali)
  "coast-stay": { upgrade: 18000,
    premium: { title: "Seminyak Beachfront Resort", photo: media + "seminyak-beachfront.jpg", roomType: "Ocean-view suite" } },
  "ubud-stay": { upgrade: 36000,
    premium: { title: "Ubud Valley Pool Villas", photo: media + "ubud-pool-villa.jpg", roomType: "One-bedroom pool villa", mealPlan: "Breakfast and dinner" } },
  "ubud-transfer": { upgrade: 3500, premium: { vehicle: "suv" } },
  "departure-transfer": { upgrade: 2500, premium: { vehicle: "suv" } },
};

/** Rajasthan prices the car and driver as one line on the pickup: Premium's SUV road days add to that line. */
const lineUpgrades: Record<string, { upgrade: number; title: string }> = {
  "jaipur-pickup": { upgrade: 13500, title: "Private premium SUV and driver, airport transfers included" },
};

export const premiumServiceId = (id: string) => `${id}-premium`;

function change(service: Service, next: Fork["premium"] | undefined): Service {
  if (!next) return service;
  if ("vehicle" in next) return { ...service, ...exampleVehicles[next.vehicle] };
  const { title, photo, roomType, mealPlan } = next;
  return { ...service, title, photo, ...(service.customerStay && { customerStay: {
    ...service.customerStay, ...(roomType && { roomType }), ...(mealPlan && { mealPlan }) } }) };
}

/** The example proposal with forked Comfort and Premium services, as staff would leave it after forking. */
export function withExampleForks(proposal: PlannerProposal): PlannerProposal {
  return { ...proposal, days: proposal.days.map((day) => ({ ...day, services: day.services.flatMap((service) => {
    const fork = forks[service.id];
    if (!fork) return [service];
    const tierGroup = service.id;
    return [
      { ...change(service, fork.comfort), tierIds: [exampleTierIds.comfort], tierGroup },
      { ...change(service, fork.premium), id: premiumServiceId(service.id), tierIds: [exampleTierIds.premium], tierGroup },
    ];
  }) })) };
}

/** Days for one option, mirroring tiers-model `daysForTier`. */
export function exampleDaysForTier(proposal: PlannerProposal, tierId: string): PlannerProposal["days"] {
  return proposal.days.map((day) => ({ ...day,
    services: day.services.filter(({ tierIds }) => !tierIds || tierIds.includes(tierId)) }));
}

/** How a price line changes in one option: its service id, a new title for a changed hotel, and the extra price. */
export function examplePriceLine(serviceId: string, tierId: string) {
  const premium = tierId === exampleTierIds.premium;
  const fork = forks[serviceId];
  if (fork) {
    const next = premium ? fork.premium : fork.comfort;
    return { serviceId: premium ? premiumServiceId(serviceId) : serviceId,
      title: next && "title" in next ? next.title : undefined, upgrade: premium ? fork.upgrade : 0 };
  }
  const line = premium ? lineUpgrades[serviceId] : undefined;
  return { serviceId, title: line?.title, upgrade: line?.upgrade ?? 0 };
}
