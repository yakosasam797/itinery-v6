import { operations } from "../l-model";
import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import type { TransportQuote } from "./transport-cost";

const localHireId = "jaipur-city-hire";

const crystas = {
  model: "Toyota Innova Crysta", exactModel: true, count: 2, seatsPerVehicle: 6,
  bagsPerVehicle: 3, checkedBags: 6, handBags: 4,
};
const travellerCoach = {
  model: "Force Traveller", exactModel: true, count: 1, seatsPerVehicle: 12,
  bagsPerVehicle: 6, checkedBags: 6, handBags: 4,
};

/** One quote per actual journey or hire. The Ranakpur leg is already included in the three-day duty. */
export function demoTransportQuote(serviceId: string): TransportQuote {
  const base = serviceId.replace(/-premium$/, "");
  const premium = serviceId !== base;
  const vehicle = premium ? travellerCoach : crystas;
  switch (base) {
    case "jaipur-pickup":
      return { purpose: "airport-pickup", pickup: "Jaipur International Airport", dropoff: "Hotel in Jaipur", vehicle,
        pricing: { kind: "fixed", rate: 1_800, fees: 400 } };
    case localHireId:
      return { purpose: "local", pickup: "Hotel in Jaipur", dropoff: "Hotel in Jaipur via Amber Fort", vehicle,
        pricing: { kind: "local", rate: 3_700, includedHours: 8, includedKm: 80, hours: 9, km: 88, extraHourRate: 400, extraKmRate: 24, fees: 500 } };
    case "ajmer-drive":
      return { purpose: "intercity", pickup: "Hotel in Jaipur", dropoff: "Hotels in Pushkar via Ajmer", vehicle,
        pricing: { kind: "fixed", rate: premium ? 12_800 : 6_400, fees: 750 } };
    case "jodhpur-drive":
      return { purpose: "outstation", pickup: "Hotels in Pushkar", dropoff: "Hotel in Udaipur via Jodhpur and Ranakpur", vehicle,
        pricing: { kind: "outstation", rate: premium ? 56 : 24, days: 3, km: 565, garageKm: 35, minimumKm: 250, driverAllowance: 750, fees: 2_400 } };
    case "aravalli-drive":
      return { purpose: "intercity", pickup: "Hotel in Jodhpur", dropoff: "Hotel in Udaipur via Ranakpur", vehicle, pricing: { kind: "total" } };
    case "udaipur-drop":
      return { purpose: "airport-drop", pickup: "Hotel in Udaipur", dropoff: "Maharana Pratap Airport", vehicle,
        pricing: { kind: "fixed", rate: premium ? 4_700 : 2_100, fees: 300 } };
    default:
      throw new Error(`Add transport details for ${serviceId}.`);
  }
}

export function withDemoTransport(proposal: OperationalProposal): OperationalProposal {
  const airport = proposal.days[0].services.find(({ id }) => id === "jaipur-pickup")!;
  const local: Service = {
    ...airport, id: localHireId, title: "Private car for Jaipur sightseeing", time: "08:30",
    description: "Your drivers stay with you for the day’s visits to Amber Fort, Panna Meena ka Kund and Jal Mahal.",
  };
  const ops = operations(proposal);
  const l = proposal.l!;
  const facts = { ...ops.facts };
  const selections = { ...l.selections };
  const days = proposal.days.map((day, index) => {
    const localDay = day.id === "amber";
    const services = (localDay ? [local, ...day.services] : day.services).map((service): Service => {
      if (service.type !== "Transfer") return service;
      const { id, title } = service;
      const { vehicle, purpose, pickup, dropoff } = demoTransportQuote(id);
      const startDay = index + 1;
      const endDay = purpose === "outstation" ? startDay + 2 : startDay;
      facts[id] = {
        quantity: vehicle.count, basis: "Per vehicle", startDay, endDay,
        pickup: pickup!, dropoff: dropoff!, roomType: "", mealPlan: "", confirmation: "To confirm",
      };
      selections[id] = {
        tierId: "", startDay, endDay, participantIds: l.travellers.map((person) => person.id),
        vehicles: vehicle.count, bags: vehicle.checkedBags!, handBags: vehicle.handBags!,
      };
      const premium = id.endsWith("-premium");
      const onward = premium ? "aravalli-drive-premium" : "aravalli-drive";
      const hire = premium ? "jodhpur-drive-premium" : "jodhpur-drive";
      const sellingPackage = purpose === "outstation" ? {
        sourceTitle: title,
        display: { [premium ? "premium" : "comfort"]: {
          title: "Private car and driver · Pushkar to Udaipur", when: "Days 5–7", detail: "Includes Ranakpur and the Udaipur drive",
          coveredIds: [onward],
        } },
      } : id === onward ? { sourceTitle: title, coveredBy: hire } : undefined;
      return {
        ...service, sellingPackage,
        vehicle: {
          type: premium ? "12-seat Force Traveller" : "2 Toyota Innova Crystas",
          seats: vehicle.count * vehicle.seatsPerVehicle!, bags: vehicle.count * vehicle.bagsPerVehicle!, ac: true,
        },
        ...(purpose === "outstation" && {
          description: "Three-day private hire from Pushkar, with a driver in Jodhpur and onward travel to Udaipur via Ranakpur.",
        }),
      };
    });
    const plan = localDay ? [{
      id: `plan-${localHireId}`, title: local.title, description: local.description, time: local.time,
      image: local.image, serviceId: local.id,
    }, ...(day.plan ?? [])] : day.plan;
    return { ...day, services, plan };
  });
  return {
    ...proposal, days, l: { ...l, selections }, operations: { ...ops, facts },
    lBookings: { ...proposal.lBookings, [localHireId]: { booked: false } },
  };
}
