interface TripItem {
  id: string;
  type: "Place" | "Experience" | "Meal" | "Transfer" | "Extra";
  title: string;
  description: string;
  time: string;
  cost: number;
  supplier: string;
  image?: string;
  transport?: { pickup: string; dropoff: string; endDay?: number };
}

interface TripDay {
  title: string;
  description: string;
  image?: string;
  items: TripItem[];
}

export const familyTripDays: TripDay[] = [
  {
    title: "Arrival in Jaipur",
    description: "Meet your driver at Jaipur Airport, check in at the haveli and get together for dinner after a quiet afternoon.",
    image: "stays/jaipur-haveli.jpg",
    items: [
      {
        id: "airport-pickup", type: "Transfer", title: "Jaipur Airport pickup",
        description: "Meet your driver in arrivals for a private ride to the haveli. The pickup time follows your flight.",
        time: "12:00", cost: 1400, supplier: "Jaipur private transport",
        transport: { pickup: "Jaipur Airport", dropoff: "Pink Courtyard Haveli" },
      },
      {
        id: "welcome-dinner", type: "Meal", title: "Welcome dinner at the haveli",
        description: "Share a set dinner together, with vegetarian and mild options for the children.",
        time: "19:00", cost: 1500, supplier: "Pink Courtyard Haveli",
      },
    ],
  },
  {
    title: "The Pink City",
    description: "Explore Jaipur’s old city with a photo stop at Hawa Mahal and a visit to the stone instruments of Jantar Mantar.",
    image: "rajasthan/hawa-mahal-960.webp",
    items: [
      {
        id: "sightseeing-vehicle", type: "Transfer", title: "Private Jaipur sightseeing vehicle",
        description: "A private vehicle for both families on the planned outings from 2 to 7 October, with hotel pickup.",
        time: "09:00", cost: 9600, supplier: "Jaipur private transport",
        transport: { pickup: "Pink Courtyard Haveli", dropoff: "Jaipur sightseeing and return", endDay: 7 },
      },
      {
        id: "hawa-mahal", type: "Place", title: "Hawa Mahal photo stop",
        description: "Pause across the street for a view of the Palace of Winds before walking toward Jantar Mantar.",
        time: "09:30", cost: 0, supplier: "Public viewpoint",
      },
      {
        id: "jantar-mantar", type: "Experience", title: "Jantar Mantar visit",
        description: "See the stone sundials and learn how they measure time. Admission is included.",
        time: "10:30", cost: 600, supplier: "Jantar Mantar admission", image: "journey/jantar.jpg",
      },
    ],
  },
  {
    title: "Amber Fort and Jal Mahal",
    description: "Spend the morning at Amber Fort, then stop beside Man Sagar Lake for a view of Jal Mahal on the way back.",
    image: "rajasthan/amber-960.webp",
    items: [
      {
        id: "amber-fort", type: "Experience", title: "Amber Fort",
        description: "Explore the fort’s courtyards and gateways at a pace that suits both families. Admission is included.",
        time: "09:30", cost: 1500, supplier: "Amber Fort admission",
      },
      {
        id: "jal-mahal", type: "Place", title: "Jal Mahal lakeside stop",
        description: "See the palace from the lakeside promenade and take a family photo.",
        time: "12:15", cost: 0, supplier: "Public viewpoint",
      },
    ],
  },
  {
    title: "Make a block print",
    description: "Visit a Jaipur workshop where adults and children can try printing a pattern by hand. The afternoon is free.",
    items: [
      {
        id: "block-printing", type: "Experience", title: "Family block-printing workshop",
        description: "Choose a wooden block and print a cloth to take home. The workshop includes materials for all six travellers.",
        time: "10:00", cost: 1200, supplier: "Jaipur artisan workshop",
      },
    ],
  },
  {
    title: "Albert Hall Museum and gardens",
    description: "See the museum’s collections, take a break in Ram Niwas Garden and return to the haveli after lunch.",
    items: [
      {
        id: "albert-hall", type: "Experience", title: "Albert Hall Museum",
        description: "Browse the galleries together and leave time for the children to pick a favourite exhibit. Admission is included.",
        time: "10:30", cost: 600, supplier: "Albert Hall Museum admission",
      },
      {
        id: "ram-niwas", type: "Place", title: "Ram Niwas Garden",
        description: "Take a short walk through the gardens beside the museum before lunch.",
        time: "12:30", cost: 0, supplier: "Public garden",
      },
    ],
  },
  {
    title: "A slow day in Jaipur",
    description: "Keep most of the day free. An evening at Chokhi Dhani can be arranged separately if both families would like to go.",
    items: [
      {
        id: "old-city-walk", type: "Place", title: "A short old-city walk",
        description: "Start from the haveli for an easy morning walk through the nearby lanes, with time to return before lunch.",
        time: "10:30", cost: 0, supplier: "Self-guided walk",
      },
      {
        id: "chokhi-dhani-evening", type: "Extra", title: "Optional Chokhi Dhani evening",
        description: "A folk performance and Rajasthani dinner for both families can be added at an extra charge. Ask for a separate quote.",
        time: "18:30", cost: 5400, supplier: "Chokhi Dhani admission",
      },
    ],
  },
  {
    title: "Bapu Bazaar and a farewell meal",
    description: "Browse for souvenirs in Bapu Bazaar, then meet for a farewell thali lunch before packing for the next morning.",
    image: "journey/jaipur-bazaar.jpg",
    items: [
      {
        id: "bapu-bazaar", type: "Place", title: "Bapu Bazaar",
        description: "Spend the morning browsing textiles, shoes and small gifts. Purchases are at your own expense.",
        time: "10:00", cost: 0, supplier: "Public market",
      },
      {
        id: "farewell-thali", type: "Meal", title: "Rajasthani thali lunch",
        description: "Share a vegetarian thali lunch with mild choices available for the children.",
        time: "13:00", cost: 1800, supplier: "Jaipur thali restaurant", image: "services/rajasthani-thali.jpg",
      },
    ],
  },
  {
    title: "Departure from Jaipur",
    description: "Have breakfast and check out. Your driver will collect both families at the haveli for the airport transfer.",
    items: [
      {
        id: "airport-dropoff", type: "Transfer", title: "Jaipur Airport drop-off",
        description: "Your driver collects you from the haveli. Confirm the pickup time once your flight is booked.",
        time: "10:30", cost: 1400, supplier: "Jaipur private transport",
        transport: { pickup: "Pink Courtyard Haveli", dropoff: "Jaipur Airport" },
      },
    ],
  },
];
