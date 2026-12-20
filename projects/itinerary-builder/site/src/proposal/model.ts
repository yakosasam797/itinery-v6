import type { IconName } from "../../../src/index";
import type { TravellerFeedback } from "./traveller-feedback";
import type { TransportMode } from "./route-first/transport-mode";
export const serviceTypes: { name: string; icon: IconName; hint: string }[] = [
  { name: "Stay", icon: "bed", hint: "Hotels, resorts & villas" },
  { name: "Transfer", icon: "car", hint: "Airport & private transfers" },
  { name: "Experience", icon: "compass", hint: "Activities, tours & guides" },
  { name: "Flight", icon: "plane", hint: "Domestic & international" },
  { name: "Meal", icon: "utensils", hint: "Dining & meal plans" },
  { name: "Train", icon: "train", hint: "Rail journeys" },
  { name: "Ferry", icon: "ship", hint: "Ferries & cruises" },
  { name: "Extra", icon: "ticket", hint: "Insurance, fees & extras" },
];
export const budgetTags = ["Economy", "Comfort", "Premium", "Luxury"] as const;
export type BudgetTag = (typeof budgetTags)[number];
export const serviceBudget = (service: Service): BudgetTag =>
  service.budget || "Comfort";
export interface ServiceVehicleGroup {
  name: string;
  units: number;
  seatsPerVehicle?: number;
  bagsPerVehicle?: number;
  ac?: boolean;
}

export interface ServiceVehicle {
  /** Vehicle class the customer sees, e.g. "Sedan". Never a supplier name. */
  type: string;
  seats: number;
  bags: number;
  ac?: boolean;
  /** Vehicle types and quantities for a single leg with a mixed fleet. */
  fleet?: ServiceVehicleGroup[];
}
export interface Service {
  vendorId?: string;
  vendorName?: string;
  inventoryItemId?: string;
  id: string;
  type: string;
  title: string;
  description: string;
  time: string;
  price: number;
  pricePending?: boolean;
  cost: number;
  image: string;
  layout: "image-left" | "full-image" | "text";
  internalNote: string;
  optional: boolean;
  budget?: BudgetTag;
  video?: string;
  attachment?: string;
  gallery?: string[];
  travellerFeedback?: TravellerFeedback;
  /** Customer-page photo of the hotel or vehicle (V4 · C stays and transport). Optional, additive. */
  photo?: string;
  /** Customer-facing vehicle facts for a transfer (V4 · C). Optional, additive. */
  vehicle?: ServiceVehicle;
  /** The planned transport mode and route are separate from the editable customer title. */
  transportMode?: TransportMode;
  transportRoute?: string;
  customerStay?: {
    destination?: string;
    checkIn: string;
    checkOut: string;
    rooms: number;
    roomType: string;
    mealPlan: string;
  };
}
export interface Day {
  id: string;
  title: string;
  location: string;
  description: string;
  services: Service[];
}
export interface Proposal {
  id: string;
  title: string;
  client: string;
  destination: string;
  start: string;
  travelers: number;
  intro: string;
  cover: string;
  days: Day[];
  inclusions: string;
  exclusions: string;
  terms: string;
  status: "Draft" | "Ready";
  updated: string;
}
export const uid = () => crypto.randomUUID();
export const images = {
  cover: `${import.meta.env.BASE_URL}proposal-media/bali.jpg`,
  stay: `${import.meta.env.BASE_URL}proposal-media/stay.jpg`,
  temple: `${import.meta.env.BASE_URL}proposal-media/temple.jpg`,
  coast: `${import.meta.env.BASE_URL}proposal-media/coast.jpg`,
};
const service = (
  type: string,
  title: string,
  description: string,
  time: string,
  price: number,
  image = "",
): Service => ({
  id: uid(),
  type,
  title,
  description,
  time,
  price,
  cost: Math.round(price * 0.78),
  image,
  layout: "image-left",
  internalNote: "",
  optional: false,
  budget: type === "Stay" || type === "Experience" ? "Premium" : "Comfort",
});
export function sample(): Proposal {
  return {
    id: uid(),
    title: "A little closer to paradise",
    client: "Aarav & Meera Shah",
    destination: "Bali, Indonesia",
    start: "2027-02-14",
    travelers: 2,
    cover: images.cover,
    intro:
      "Slow mornings in Ubud. Golden evenings by the ocean. A thoughtfully paced escape, with a little adventure and plenty of time for just the two of you.",
    days: [
      {
        id: uid(),
        title: "A warm island welcome",
        location: "Ubud",
        description:
          "Touch down, take a breath, and settle into your own little corner of Bali.",
        services: [
          service(
            "Transfer",
            "Airport to Ubud, at your pace",
            "A private, air-conditioned car and a friendly local driver. Meet and greet at Denpasar airport included.",
            "14:00",
            3200,
          ),
          service(
            "Stay",
            "Check in to Alaya Resort Ubud",
            "A peaceful retreat among the rice fields. One deluxe double room, breakfast included, for two nights.",
            "16:00",
            24000,
            images.stay,
          ),
          service(
            "Meal",
            "An evening of Balinese flavours",
            "A welcome dinner for two, with a seasonal three-course menu at the resort.",
            "19:30",
            4500,
          ),
        ],
      },
      {
        id: uid(),
        title: "The green heart of Bali",
        location: "Ubud",
        description:
          "Rice terraces, sacred water, and the kind of views you will remember long after you leave.",
        services: [
          service(
            "Experience",
            "Tegalalang & Tirta Empul discovery",
            "Explore the emerald rice terraces with your private guide, then visit the sacred spring temple. Entrance tickets included.",
            "09:00",
            8500,
            images.temple,
          ),
        ],
      },
      {
        id: uid(),
        title: "From jungle calm to ocean air",
        location: "Uluwatu",
        description:
          "Head south for clifftop views and your first sunset by the sea.",
        services: [
          service(
            "Transfer",
            "Scenic drive to Uluwatu",
            "Private transfer with a stop for coffee along the way.",
            "10:00",
            4200,
          ),
          service(
            "Stay",
            "Your ocean-side hideaway",
            "Two nights in a garden suite, with breakfast for two.",
            "14:00",
            32000,
            images.coast,
          ),
        ],
      },
      {
        id: uid(),
        title: "A day with no hurry",
        location: "Uluwatu",
        description:
          "A free morning to swim, wander, or simply do nothing. The afternoon is yours to make special.",
        services: [
          service(
            "Experience",
            "Uluwatu sunset & Kecak dance",
            "An evening above the ocean, followed by Bali’s iconic fire dance. Private transfers and tickets included.",
            "16:30",
            6500,
            images.coast,
          ),
        ],
      },
      {
        id: uid(),
        title: "Until next time, Bali",
        location: "Denpasar",
        description:
          "One last breakfast in paradise before your private transfer to the airport.",
        services: [
          service(
            "Transfer",
            "A smooth journey home",
            "Private airport transfer. Your driver will confirm pickup around your flight time.",
            "10:00",
            2800,
          ),
        ],
      },
    ],
    inclusions:
      "4 nights accommodation with breakfast\nPrivate transfers as listed\nExperiences and entrance tickets as listed\nLocal assistance throughout your trip",
    exclusions:
      "International flights\nTravel insurance\nPersonal expenses and gratuities",
    terms:
      "Prices are for all travelers and subject to availability at confirmation. A 30% deposit confirms your arrangements. The balance is due 30 days before departure. Cancellation charges depend on the confirmed supplier terms.",
    status: "Draft",
    updated: new Date().toISOString(),
  };
}
export const money = (value: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(value);
export const total = (p: Proposal) =>
  p.days
    .flatMap((d) => d.services)
    .filter((s) => !s.optional)
    .reduce((sum, s) => sum + s.price, 0);
export function dayDate(p: Proposal, index: number) {
  const d = new Date(`${p.start}T12:00:00`);
  d.setDate(d.getDate() + index);
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
export function customerData(p: Proposal) {
  return {
    ...p,
    days: p.days.map((d) => ({
      ...d,
      services: d.services.map(
        ({ cost: _cost, internalNote: _note, ...s }) => s,
      ),
    })),
  };
}
export const storageKey = "parya.proposals.v1";
export function isProposal(value: unknown): value is Proposal {
  return hasProposalShape(value, false);
}
export function isCustomerProposal(value: unknown): boolean {
  return hasProposalShape(value, true);
}
function hasProposalShape(value: unknown, customerDocument: boolean): boolean {
  if (!value || typeof value !== "object") return false;
  const p = value as Proposal;
  const textFields = [
    "id",
    "title",
    "client",
    "destination",
    "intro",
    "cover",
    "inclusions",
    "exclusions",
    "terms",
    "updated",
  ] as const;
  return (
    textFields.every((key) => typeof p[key] === "string") &&
    typeof p.start === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(p.start) &&
    Number.isFinite(new Date(p.start).getTime()) &&
    Number.isInteger(p.travelers) &&
    p.travelers >= 1 &&
    p.travelers <= 100 &&
    ["Draft", "Ready"].includes(p.status) &&
    Array.isArray(p.days) &&
    p.days.length > 0 &&
    p.days.every(
      (d) =>
        d &&
        ["id", "title", "location", "description"].every(
          (key) => typeof d[key as keyof Day] === "string",
        ) &&
        Array.isArray(d.services) &&
        d.services.every(
          (s) =>
            s &&
            [
              "id",
              "type",
              "title",
              "description",
              "time",
              "image",
            ].every((key) => typeof s[key as keyof Service] === "string") &&
            Number.isFinite(s.price) &&
            s.price >= 0 &&
            ((customerDocument && s.internalNote === undefined) || typeof s.internalNote === "string") &&
            ((customerDocument && s.cost === undefined) || (Number.isFinite(s.cost) && s.cost >= 0)) &&
            typeof s.optional === "boolean" &&
            ["image-left", "full-image", "text"].includes(s.layout) &&
            (!s.gallery ||
              (Array.isArray(s.gallery) &&
                s.gallery.every((image) => typeof image === "string"))),
        ),
    )
  );
}
export function load(): Proposal[] {
  try {
    const data = JSON.parse(localStorage.getItem(storageKey) || "null");
    if (Array.isArray(data) && data.length && data.every(isProposal))
      return data;
  } catch {
    /* Recover to a safe sample. */
  }
  return [sample()];
}
