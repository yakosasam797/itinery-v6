import { withExamplePrices } from "./example-price-breakdown";
import type { PlannerProposal } from "./direction-model";
import { images, type Service } from "./model";
import { team } from "./team";
import { exampleStayPhotos, exampleVehicles } from "./customer/example-stay-media";

const ubud = import.meta.env.BASE_URL + "proposal-media/ubud-retreat.jpg";
const terraces = import.meta.env.BASE_URL + "proposal-media/tegallalang.jpg";
const transfer = import.meta.env.BASE_URL + "proposal-media/sample-transfer.jpg";
const spices = import.meta.env.BASE_URL + "proposal-media/bali-spices.jpg";
const start = "2027-03-14";

function service(id: string, details: Pick<Service, "type" | "title" | "description" | "time"> & Partial<Service>): Service {
  return {
    id,
    cost: 0,
    price: 0,
    image: "",
    layout: "text",
    optional: false,
    internalNote: "",
    ...details,
  };
}

const itinerary: PlannerProposal = {
  id: "example-bali-coast-to-ubud",
  title: "Bali, from the coast to Ubud",
  client: "Maya and Arjun",
  destination: "Bali, Indonesia",
  start,
  travelers: 2,
  rooms: 1,
  intro: "Two nights on the coast, then three in the green hills of Ubud. Catch the tide at Tanah Lot, spend a morning among the rice terraces, and leave an afternoon entirely your own.",
  cover: images.coast,
  customerQuote: { itinerary: 122286, tax: 6114, total: 128400 },
  customerContact: team[1],
  quotedPrice: 128400,
  status: "Ready",
  kind: "Trip",
  updated: "2026-11-23T00:00:00.000Z",
  route: {
    startCity: "Denpasar",
    endCity: "Denpasar",
    stops: [
      { id: "seminyak", city: "Seminyak", nights: 2 },
      { id: "ubud", city: "Ubud", nights: 3 },
    ],
  },
  inclusions: "Five nights in one double room with daily breakfast. Private airport and inter-hotel transfers. The Tanah Lot visit and guided rice-terrace walk are included.",
  exclusions: "International flights, visas, travel insurance, and meals other than breakfast. The cooking class is optional and priced separately.",
  terms: "A 25% deposit holds the reservation once the hotels confirm availability. The balance is due 21 days before arrival. The deposit is refundable for cancellations received at least 30 days before arrival. After that, the deposit is retained. Cancellations within seven days are charged in full.",
  days: [
    {
      id: "arrival",
      title: "Touch down on the coast",
      location: "Seminyak",
      description: "Meet your driver at the airport, check in and take the rest of the afternoon at your own pace.",
      services: [
        service("arrival-transfer", {
          type: "Transfer", title: "Private airport pickup", time: "",
          description: "Your driver meets you in the arrivals hall and takes you straight to Seminyak.",
          image: transfer, ...exampleVehicles.sedan,
        }),
        service("coast-stay", {
          type: "Stay", title: "Seminyak Family Resort", time: "14:00",
          description: "Two nights near the coast, with the pool and a relaxed breakfast to start the day.",
          image: images.stay, photo: exampleStayPhotos.seminyak,
          customerStay: { checkIn: start, checkOut: "2027-03-16", rooms: 1, roomType: "Deluxe double", mealPlan: "Breakfast included" },
        }),
      ],
    },
    {
      id: "temple",
      title: "The sea temple at sunset",
      location: "Tanah Lot",
      description: "Keep the morning free. In the late afternoon, head to Tanah Lot for the view of the temple from the shore.",
      services: [service("temple-visit", {
        type: "Experience", title: "Tanah Lot sunset visit", time: "16:00",
        description: "Private transport and time to explore the viewpoints before sunset.",
        image: images.coast,
      })],
    },
    {
      id: "transfer",
      title: "Inland to Ubud",
      location: "Ubud",
      image: ubud,
      description: "Take breakfast before the drive inland. Check in among the tropical gardens and head into town when you feel like it.",
      services: [
        service("ubud-transfer", {
          type: "Transfer", title: "Private drive to Ubud", time: "11:00",
          description: "Door-to-door from your Seminyak resort to your Ubud retreat.",
          image: transfer, ...exampleVehicles.mpv,
        }),
        service("ubud-stay", {
          type: "Stay", title: "Ubud Nature Retreat", time: "14:00", image: ubud, photo: exampleStayPhotos.ubud,
          description: "Three nights in a garden room, with time to enjoy the pool between outings.",
          customerStay: { checkIn: "2027-03-16", checkOut: "2027-03-19", rooms: 1, roomType: "Deluxe garden double", mealPlan: "Breakfast included" },
        }),
      ],
    },
    {
      id: "terraces",
      title: "Rice terraces and village kitchens",
      location: "Tegallalang",
      description: "Walk the rice terraces with a local guide in the morning. Spend the afternoon in Ubud or join a hands-on Balinese cooking class.",
      services: [
        service("terrace-walk", {
          type: "Experience", title: "Guided rice-terrace walk", time: "09:00",
          description: "A morning at Tegallalang with a private guide and time at the viewpoints.",
          image: terraces,
        }),
        service("cooking", {
          type: "Experience", title: "Balinese cooking class for two", time: "15:00",
          description: "Prepare a Balinese meal together in a village kitchen.",
          image: spices,
          optional: true, price: 5600,
        }),
      ],
    },
    {
      id: "leisure",
      title: "An unhurried day in Ubud",
      location: "Ubud",
      description: "Sleep in, browse the town’s shops, or spend the day by the pool. The day is yours.",
      services: [],
    },
    {
      id: "departure",
      title: "One last breakfast",
      location: "Ubud",
      description: "Enjoy breakfast before check-out. Your private driver takes you to the airport in time for your flight.",
      services: [service("departure-transfer", {
        type: "Transfer", title: "Private transfer to Denpasar airport", time: "",
        description: "Pickup will be timed to your departure flight.",
        image: transfer, ...exampleVehicles.sedan,
      })],
    },
  ],
};

export const exampleCustomerProposal = withExamplePrices(itinerary, {
  "arrival-transfer": [8000],
  "coast-stay": [32000],
  "temple-visit": [9000],
  "ubud-transfer": [10000],
  "ubud-stay": [45000],
  "terrace-walk": [10000],
  "departure-transfer": [8286],
}, true);
