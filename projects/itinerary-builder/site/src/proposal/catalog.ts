import { images, type BudgetTag, type Service } from "./model";

const entries: {
  type: string;
  budget: BudgetTag;
  title: string;
  description: string;
  price: number;
  image?: string;
}[] = [
  {
    type: "Stay",
    budget: "Economy",
    title: "A friendly Ubud guesthouse",
    description:
      "A welcoming double room in a locally run guesthouse. Breakfast for two included.",
    price: 4200,
    image: images.stay,
  },
  {
    type: "Stay",
    budget: "Comfort",
    title: "A boutique stay among the palms",
    description:
      "A comfortable double room with a pool and daily breakfast for two.",
    price: 8500,
    image: images.stay,
  },
  {
    type: "Stay",
    budget: "Premium",
    title: "Alaya Resort Ubud",
    description:
      "A deluxe double room with thoughtful Balinese details. Breakfast for two included.",
    price: 12000,
    image: images.stay,
  },
  {
    type: "Stay",
    budget: "Luxury",
    title: "Your own private pool villa",
    description:
      "A secluded one-bedroom villa, private pool, breakfast, and personal host.",
    price: 28500,
    image: images.stay,
  },
  {
    type: "Transfer",
    budget: "Economy",
    title: "Shared airport shuttle",
    description:
      "A shared, air-conditioned transfer from Denpasar airport to Ubud for two travelers.",
    price: 1200,
  },
  {
    type: "Transfer",
    budget: "Comfort",
    title: "Private airport welcome",
    description:
      "Meet your driver at arrivals and travel to Ubud in a private air-conditioned car.",
    price: 3200,
  },
  {
    type: "Transfer",
    budget: "Premium",
    title: "Arrive in a premium SUV",
    description:
      "A private airport transfer with extra luggage space and refreshments.",
    price: 5800,
  },
  {
    type: "Transfer",
    budget: "Luxury",
    title: "Chauffeur arrival experience",
    description:
      "A luxury vehicle, personal airport assistance, and a dedicated chauffeur.",
    price: 12000,
  },
  {
    type: "Experience",
    budget: "Economy",
    title: "Ubud village walking tour",
    description:
      "Join a small-group walk through local lanes, craft workshops, and rice fields.",
    price: 1800,
    image: images.temple,
  },
  {
    type: "Experience",
    budget: "Comfort",
    title: "Rice terraces & temple discovery",
    description:
      "Discover the green heart of Bali with a local guide and a small group.",
    price: 4500,
    image: images.temple,
  },
  {
    type: "Experience",
    budget: "Premium",
    title: "A private day in the green heart of Bali",
    description:
      "A private guide, your own vehicle, temple tickets, and a leisurely local lunch.",
    price: 8500,
    image: images.temple,
  },
  {
    type: "Experience",
    budget: "Luxury",
    title: "Sunrise, from a different perspective",
    description:
      "A privately hosted sunrise experience, followed by a chef-prepared breakfast.",
    price: 22000,
    image: images.coast,
  },
  {
    type: "Meal",
    budget: "Economy",
    title: "A taste of the local warung",
    description:
      "A relaxed Balinese lunch for two at a much-loved local kitchen.",
    price: 900,
  },
  {
    type: "Meal",
    budget: "Comfort",
    title: "An evening of Balinese flavours",
    description: "A seasonal three-course welcome dinner for two.",
    price: 4500,
  },
  {
    type: "Meal",
    budget: "Premium",
    title: "A table above the ocean",
    description:
      "A sunset dinner for two at a clifftop restaurant, including private transfers.",
    price: 8500,
  },
  {
    type: "Meal",
    budget: "Luxury",
    title: "A private chef, just for you",
    description:
      "A tasting menu designed around your preferences and served in your villa.",
    price: 16000,
  },
  {
    type: "Flight",
    budget: "Economy",
    title: "Domestic flight · economy",
    description:
      "An example economy fare for two. Route, baggage, and fare rules must be confirmed.",
    price: 12500,
  },
  {
    type: "Flight",
    budget: "Premium",
    title: "Domestic flight · premium cabin",
    description:
      "An example premium cabin fare for two. Confirm routing and availability before quoting.",
    price: 32000,
  },
  {
    type: "Extra",
    budget: "Comfort",
    title: "Travel insurance allowance",
    description:
      "An estimated allowance for two travelers. Policy and coverage to be confirmed.",
    price: 2400,
  },
];
export const serviceCatalog: Service[] = entries.map((entry, index) => ({
  ...entry,
  id: `catalog-${index}`,
  image: entry.image || "",
  time: "09:00",
  cost: Math.round(entry.price * 0.78),
  layout: "image-left",
  internalNote: "",
  optional: false,
  vendorId: `vendor-${entry.type.toLowerCase()}-${entry.type === "Stay" ? entry.budget.toLowerCase() : "bali"}`,
  vendorName:
    entry.type === "Stay"
      ? {
          Economy: "Ubud Village Guesthouse",
          Comfort: "Palm House Bali",
          Premium: "Alaya Resort Ubud",
          Luxury: "Suka Villa Collection",
        }[entry.budget]
      : {
          Transfer: "Bali Welcome Transfers",
          Experience: "Ubud Local Guides",
          Meal: "Island Table Dining",
          Flight: "Bali Air Desk",
          Extra: "Travel Protection Desk",
        }[entry.type] || "Bali Travel Partners",
  inventoryItemId: `inventory-${index}`,
}));
