import type { OperationalProposal } from "../l-types";
import type { Service } from "../model";
import type { ServiceFacts } from "../operations-model";
import { isVariantAH } from "../variant";
import { daysBetween } from "../../supply/dates";
import { setCommercialManual } from "../v4o/commercial";
import { familyTripDays } from "./family-trip-itinerary";

// Keep the original browser draft as the baseline for detecting untouched saves.
const seed: OperationalProposal = {
  "children": 2,
  "client": "Agarwal and Mehta families",
  "commercialOptions": {
    "732f602a-b485-4b46-b46f-63861cc8aa5b": {
      "lines": {},
      "price": {
        "amount": 96000,
        "gstBasis": "exclusive",
        "mode": "package",
        "taxPercent": 0
      }
    },
    "base": {
      "lines": {},
      "price": {
        "amount": 66000,
        "gstBasis": "exclusive",
        "mode": "package",
        "taxPercent": 0
      }
    }
  },
  "cover": "",
  "days": [
    {
      "description": "",
      "id": "4774260e-7fae-4d7e-808f-cae8e5099a83",
      "image": "",
      "location": "",
      "services": [
        {
          "cost": 0,
          "customerStay": {
            "checkIn": "2026-10-01",
            "checkOut": "2026-10-08",
            "mealPlan": "Breakfast",
            "roomType": "Deluxe Room",
            "rooms": 2
          },
          "description": "Stay in Jaipur.",
          "id": "j-stay-4774260e-7fae-4d7e-808f-cae8e5099a83-mxa8ghcv",
          "image": "/itinerary/proposal-media/stays/jaipur-haveli.jpg",
          "internalNote": "",
          "layout": "text",
          "optional": false,
          "photo": "/itinerary/proposal-media/stays/jaipur-haveli.jpg",
          "price": 0,
          "tierGroup": "j-stay-4774260e-7fae-4d7e-808f-cae8e5099a83-mxa8ghcv",
          "tierIds": [
            "base"
          ],
          "time": "14:00",
          "title": "Pink Courtyard Haveli",
          "type": "Stay",
          "vendorId": "",
          "vendorName": ""
        },
        {
          "cost": 0,
          "customerStay": {
            "checkIn": "2026-10-01",
            "checkOut": "2026-10-08",
            "mealPlan": "Breakfast",
            "roomType": "Premium Room",
            "rooms": 2
          },
          "description": "Premium Room in Jaipur.",
          "id": "d479fcb3-a726-4446-8c48-d5eb939b2330",
          "image": "/itinerary/proposal-media/stays/jaipur-haveli.jpg",
          "internalNote": "",
          "layout": "text",
          "optional": false,
          "photo": "/itinerary/proposal-media/stays/jaipur-haveli.jpg",
          "price": 0,
          "tierGroup": "j-stay-4774260e-7fae-4d7e-808f-cae8e5099a83-mxa8ghcv",
          "tierIds": [
            "732f602a-b485-4b46-b46f-63861cc8aa5b"
          ],
          "time": "14:00",
          "title": "Pink Courtyard Haveli",
          "type": "Stay",
          "vendorId": "",
          "vendorName": ""
        }
      ],
      "title": ""
    },
    {
      "description": "",
      "id": "9398c7ea-0ebb-4cce-8167-05b996a98643",
      "image": "",
      "location": "",
      "services": [],
      "title": ""
    },
    {
      "description": "",
      "id": "33f685f3-7c3b-422b-8e0c-16794b0ad77e",
      "image": "",
      "location": "",
      "services": [],
      "title": ""
    },
    {
      "description": "",
      "id": "7377ec15-1b37-40db-8589-ba647d54b098",
      "image": "",
      "location": "",
      "services": [],
      "title": ""
    },
    {
      "description": "",
      "id": "bc3feb2d-e281-4fea-93c0-956eb0e74793",
      "image": "",
      "location": "",
      "services": [],
      "title": ""
    },
    {
      "description": "",
      "id": "68feb412-cf9b-43d4-8bab-7dd0ddf702ea",
      "image": "",
      "location": "",
      "services": [],
      "title": ""
    },
    {
      "description": "",
      "id": "1be6f1dc-6a2b-44bb-9f8c-549ea382c5a2",
      "image": "",
      "location": "",
      "services": [],
      "title": ""
    },
    {
      "description": "",
      "id": "3b086d93-46ee-4627-b2b0-e10d8e1b0f13",
      "image": "",
      "location": "",
      "services": [],
      "title": ""
    }
  ],
  "destination": "Rajasthan",
  "editMode": "Simple",
  "exclusions": "",
  "groups": 1,
  "id": "7551f2c2-fcb5-4225-9baf-3b6937f76eb9",
  "inclusions": "",
  "infants": 0,
  "intro": "",
  "jHotels": {
    "d479fcb3-a726-4446-8c48-d5eb939b2330": {
      "history": [],
      "hotelKey": "ls:pink-courtyard",
      "hotelName": "Pink Courtyard Haveli",
      "serviceId": "d479fcb3-a726-4446-8c48-d5eb939b2330",
      "source": "on-request",
      "status": "not-asked"
    },
    "j-stay-4774260e-7fae-4d7e-808f-cae8e5099a83-mxa8ghcv": {
      "history": [
        {
          "at": "2026-12-05T09:51:34.878Z",
          "note": "Added Pink Courtyard Haveli",
          "on": "2026-12-05",
          "status": "not-asked"
        }
      ],
      "hotelKey": "ls:pink-courtyard",
      "hotelName": "Pink Courtyard Haveli",
      "serviceId": "j-stay-4774260e-7fae-4d7e-808f-cae8e5099a83-mxa8ghcv",
      "source": "on-request",
      "status": "not-asked"
    }
  },
  "kind": "Trip",
  "l": {
    "billing": "lead",
    "budget": 0,
    "coverage": {
      "flights": false,
      "hotels": true,
      "transfers": false
    },
    "customerContact": {
      "email": "",
      "phone": ""
    },
    "families": [
      {
        "id": "3d134d08-bd57-4e70-8b69-8abfaacfd1f8",
        "name": "Agarwal family"
      },
      {
        "id": "94a4e729-9d75-4547-b830-94038fd248e2",
        "name": "Mehta family"
      }
    ],
    "preferences": "",
    "rooms": [
      {
        "beds": {
          "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5": "own",
          "767741f5-74d8-43e9-8f1e-39f3efe247f9": "extra-bed",
          "ca0f2741-49a2-420f-8eec-fc54848e9aa5": "cnb",
          "e08be5b1-ca9d-473d-8062-25f231ad985a": "own"
        },
        "childBeds": {
          "767741f5-74d8-43e9-8f1e-39f3efe247f9": "With bed",
          "ca0f2741-49a2-420f-8eec-fc54848e9aa5": "Without bed"
        },
        "familyId": "3d134d08-bd57-4e70-8b69-8abfaacfd1f8",
        "id": "2ddf7c7f-2170-4b77-b404-f4cd5290e752",
        "travellerIds": [
          "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5",
          "e08be5b1-ca9d-473d-8062-25f231ad985a",
          "767741f5-74d8-43e9-8f1e-39f3efe247f9",
          "ca0f2741-49a2-420f-8eec-fc54848e9aa5"
        ]
      },
      {
        "beds": {
          "226a0bd8-04ea-46f7-8247-7da3ff8364db": "own",
          "5290122f-52f7-4241-a7d5-5f75cd9bb99e": "own"
        },
        "childBeds": {},
        "familyId": "94a4e729-9d75-4547-b830-94038fd248e2",
        "id": "a660eb7f-e57e-4f33-a30a-91e91c6aa34a",
        "travellerIds": [
          "5290122f-52f7-4241-a7d5-5f75cd9bb99e",
          "226a0bd8-04ea-46f7-8247-7da3ff8364db"
        ]
      }
    ],
    "selections": {
      "d479fcb3-a726-4446-8c48-d5eb939b2330": {
        "bags": 0,
        "endDay": 8,
        "handBags": 0,
        "participantIds": [
          "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5",
          "e08be5b1-ca9d-473d-8062-25f231ad985a",
          "767741f5-74d8-43e9-8f1e-39f3efe247f9",
          "ca0f2741-49a2-420f-8eec-fc54848e9aa5",
          "5290122f-52f7-4241-a7d5-5f75cd9bb99e",
          "226a0bd8-04ea-46f7-8247-7da3ff8364db"
        ],
        "startDay": 1,
        "tierId": "",
        "vehicles": 1
      },
      "j-stay-4774260e-7fae-4d7e-808f-cae8e5099a83-mxa8ghcv": {
        "bags": 0,
        "endDay": 8,
        "handBags": 0,
        "participantIds": [
          "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5",
          "e08be5b1-ca9d-473d-8062-25f231ad985a",
          "767741f5-74d8-43e9-8f1e-39f3efe247f9",
          "ca0f2741-49a2-420f-8eec-fc54848e9aa5",
          "5290122f-52f7-4241-a7d5-5f75cd9bb99e",
          "226a0bd8-04ea-46f7-8247-7da3ff8364db"
        ],
        "startDay": 1,
        "tierId": "",
        "vehicles": 1
      }
    },
    "travellers": [
      {
        "age": 30,
        "category": "Adult",
        "familyId": "3d134d08-bd57-4e70-8b69-8abfaacfd1f8",
        "id": "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5",
        "name": "Agarwal and Mehta families",
        "needs": ""
      },
      {
        "age": 30,
        "category": "Adult",
        "familyId": "3d134d08-bd57-4e70-8b69-8abfaacfd1f8",
        "id": "e08be5b1-ca9d-473d-8062-25f231ad985a",
        "name": "",
        "needs": ""
      },
      {
        "age": 8,
        "category": "Child",
        "familyId": "3d134d08-bd57-4e70-8b69-8abfaacfd1f8",
        "id": "767741f5-74d8-43e9-8f1e-39f3efe247f9",
        "name": "",
        "needs": ""
      },
      {
        "age": 5,
        "category": "Child",
        "familyId": "3d134d08-bd57-4e70-8b69-8abfaacfd1f8",
        "id": "ca0f2741-49a2-420f-8eec-fc54848e9aa5",
        "name": "",
        "needs": ""
      },
      {
        "age": 30,
        "category": "Adult",
        "familyId": "94a4e729-9d75-4547-b830-94038fd248e2",
        "id": "5290122f-52f7-4241-a7d5-5f75cd9bb99e",
        "name": "",
        "needs": ""
      },
      {
        "age": 30,
        "category": "Adult",
        "familyId": "94a4e729-9d75-4547-b830-94038fd248e2",
        "id": "226a0bd8-04ea-46f7-8247-7da3ff8364db",
        "name": "",
        "needs": ""
      }
    ]
  },
  "lBookings": {
    "j-stay-4774260e-7fae-4d7e-808f-cae8e5099a83-mxa8ghcv": {
      "booked": false
    }
  },
  "lRoomsPlanned": true,
  "operations": {
    "archived": false,
    "events": [],
    "expiryDays": 14,
    "facts": {
      "d479fcb3-a726-4446-8c48-d5eb939b2330": {
        "basis": "Per room",
        "confirmation": "To confirm",
        "dropoff": "",
        "endDay": 8,
        "mealPlan": "Breakfast",
        "pickup": "",
        "quantity": 2,
        "roomType": "Premium Room",
        "startDay": 1
      }
    },
    "internalNote": "",
    "notes": [],
    "owner": "Vikram Singh",
    "rateQuotes": {
      "d479fcb3-a726-4446-8c48-d5eb939b2330": {
        "options": {
          "kind": "stay",
          "roomPlan": [
            {
              "beds": {
                "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5": "own",
                "767741f5-74d8-43e9-8f1e-39f3efe247f9": "extra-bed",
                "ca0f2741-49a2-420f-8eec-fc54848e9aa5": "cnb",
                "e08be5b1-ca9d-473d-8062-25f231ad985a": "own"
              },
              "childBeds": {
                "767741f5-74d8-43e9-8f1e-39f3efe247f9": "With bed",
                "ca0f2741-49a2-420f-8eec-fc54848e9aa5": "Without bed"
              },
              "id": "2ddf7c7f-2170-4b77-b404-f4cd5290e752",
              "roomTypeName": "Premium Room",
              "travellerIds": [
                "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5",
                "e08be5b1-ca9d-473d-8062-25f231ad985a",
                "767741f5-74d8-43e9-8f1e-39f3efe247f9",
                "ca0f2741-49a2-420f-8eec-fc54848e9aa5"
              ]
            },
            {
              "beds": {
                "226a0bd8-04ea-46f7-8247-7da3ff8364db": "own",
                "5290122f-52f7-4241-a7d5-5f75cd9bb99e": "own"
              },
              "childBeds": {},
              "id": "a660eb7f-e57e-4f33-a30a-91e91c6aa34a",
              "roomTypeName": "Premium Room",
              "travellerIds": [
                "5290122f-52f7-4241-a7d5-5f75cd9bb99e",
                "226a0bd8-04ea-46f7-8247-7da3ff8364db"
              ]
            }
          ]
        }
      },
      "j-stay-4774260e-7fae-4d7e-808f-cae8e5099a83-mxa8ghcv": {
        "options": {
          "kind": "stay",
          "roomPlan": [
            {
              "beds": {
                "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5": "own",
                "767741f5-74d8-43e9-8f1e-39f3efe247f9": "extra-bed",
                "ca0f2741-49a2-420f-8eec-fc54848e9aa5": "cnb",
                "e08be5b1-ca9d-473d-8062-25f231ad985a": "own"
              },
              "childBeds": {
                "767741f5-74d8-43e9-8f1e-39f3efe247f9": "With bed",
                "ca0f2741-49a2-420f-8eec-fc54848e9aa5": "Without bed"
              },
              "id": "2ddf7c7f-2170-4b77-b404-f4cd5290e752",
              "roomTypeId": "deluxe",
              "roomTypeName": "Deluxe Room",
              "travellerIds": [
                "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5",
                "e08be5b1-ca9d-473d-8062-25f231ad985a",
                "767741f5-74d8-43e9-8f1e-39f3efe247f9",
                "ca0f2741-49a2-420f-8eec-fc54848e9aa5"
              ]
            },
            {
              "beds": {
                "226a0bd8-04ea-46f7-8247-7da3ff8364db": "own",
                "5290122f-52f7-4241-a7d5-5f75cd9bb99e": "own"
              },
              "childBeds": {},
              "id": "a660eb7f-e57e-4f33-a30a-91e91c6aa34a",
              "roomTypeId": "deluxe",
              "roomTypeName": "Deluxe Room",
              "travellerIds": [
                "5290122f-52f7-4241-a7d5-5f75cd9bb99e",
                "226a0bd8-04ea-46f7-8247-7da3ff8364db"
              ]
            }
          ]
        }
      }
    },
    "rates": {},
    "ratesReviewed": false,
    "rooms": [
      {
        "adults": 2,
        "childAges": [
          8,
          5
        ],
        "childBeds": "With bed",
        "id": "2ddf7c7f-2170-4b77-b404-f4cd5290e752",
        "infants": 0
      },
      {
        "adults": 2,
        "childAges": [],
        "childBeds": "Without bed",
        "id": "a660eb7f-e57e-4f33-a30a-91e91c6aa34a",
        "infants": 0
      }
    ],
    "versions": []
  },
  "queryId": "q_agarwal_rajasthan",
  "recommendedTierId": "base",
  "requestedDays": 8,
  "requestedRoute": {
    "endCity": "Jaipur",
    "startCity": "Jaipur",
    "stops": [
      {
        "city": "Jaipur",
        "id": "96dba902-ed67-4602-8aa2-a906b2d9d0c1",
        "nights": 7
      }
    ]
  },
  "requirements": {
    "customerType": "Individual",
    "departureCity": "",
    "destinationType": "Domestic",
    "email": "",
    "phone": "",
    "preferences": ""
  },
  "rooms": 2,
  "route": {
    "endCity": "Jaipur",
    "startCity": "Jaipur",
    "stops": [
      {
        "city": "Jaipur",
        "id": "96dba902-ed67-4602-8aa2-a906b2d9d0c1",
        "nights": 7
      }
    ]
  },
  "routeDayAuthoring": "manual",
  "routeVehicles": [],
  "start": "2026-10-01",
  "status": "Draft",
  "stayRequirements": [
    {
      "dayId": "4774260e-7fae-4d7e-808f-cae8e5099a83",
      "destination": "Jaipur",
      "families": [
        {
          "id": "3d134d08-bd57-4e70-8b69-8abfaacfd1f8",
          "name": "Agarwal family",
          "requests": []
        },
        {
          "id": "94a4e729-9d75-4547-b830-94038fd248e2",
          "name": "Mehta family",
          "requests": []
        }
      ],
      "mealPlan": "CPAI",
      "nights": 7,
      "rooms": [
        {
          "familyId": "3d134d08-bd57-4e70-8b69-8abfaacfd1f8",
          "id": "2ddf7c7f-2170-4b77-b404-f4cd5290e752",
          "label": "Room 1",
          "occupants": [
            {
              "bed": "own",
              "category": "adult",
              "travellerId": "3b1d30f9-f06a-4cf4-ab98-fa449e81b4e5"
            },
            {
              "bed": "own",
              "category": "adult",
              "travellerId": "e08be5b1-ca9d-473d-8062-25f231ad985a"
            },
            {
              "age": 8,
              "bed": "extra-bed",
              "category": "child",
              "travellerId": "767741f5-74d8-43e9-8f1e-39f3efe247f9"
            },
            {
              "age": 5,
              "bed": "cnb",
              "category": "child",
              "travellerId": "ca0f2741-49a2-420f-8eec-fc54848e9aa5"
            }
          ]
        },
        {
          "familyId": "94a4e729-9d75-4547-b830-94038fd248e2",
          "id": "a660eb7f-e57e-4f33-a30a-91e91c6aa34a",
          "label": "Room 1",
          "occupants": [
            {
              "bed": "own",
              "category": "adult",
              "travellerId": "5290122f-52f7-4241-a7d5-5f75cd9bb99e"
            },
            {
              "bed": "own",
              "category": "adult",
              "travellerId": "226a0bd8-04ea-46f7-8247-7da3ff8364db"
            }
          ]
        }
      ],
      "sameHotel": true
    }
  ],
  "terms": "Prices are for all travelers and subject to availability at confirmation. A 30% deposit confirms your arrangements. The balance is due 30 days before departure. Cancellation charges depend on the confirmed supplier terms.",
  "tiers": [
    {
      "id": "base",
      "name": "Standard",
      "schedule": {
        "balance": {
          "due": {
            "days": 7,
            "kind": "before-travel"
          },
          "label": "Balance"
        },
        "source": "agency-default",
        "steps": [
          {
            "amount": {
              "kind": "percent",
              "value": 25
            },
            "due": {
              "kind": "on-acceptance"
            },
            "id": "s1",
            "label": "To confirm"
          },
          {
            "amount": {
              "kind": "percent",
              "value": 50
            },
            "due": {
              "days": 30,
              "kind": "before-travel"
            },
            "id": "s2",
            "label": "Second payment"
          }
        ]
      }
    },
    {
      "id": "732f602a-b485-4b46-b46f-63861cc8aa5b",
      "name": "Premium",
      "note": "Premium Room upgrade at Pink Courtyard Haveli.",
      "schedule": {
        "balance": {
          "due": {
            "days": 7,
            "kind": "before-travel"
          },
          "label": "Balance"
        },
        "source": "agency-default",
        "steps": [
          {
            "amount": {
              "kind": "percent",
              "value": 25
            },
            "due": {
              "kind": "on-acceptance"
            },
            "id": "s1",
            "label": "To confirm"
          },
          {
            "amount": {
              "kind": "percent",
              "value": 50
            },
            "due": {
              "days": 30,
              "kind": "before-travel"
            },
            "id": "s2",
            "label": "Second payment"
          }
        ]
      }
    }
  ],
  "title": "Rajasthan Family Trip",
  "travelers": 6,
  "updated": "2026-12-05T09:53:29.238Z"
};

export const v5gFamilyTripId = seed.id;

function withStayQuotes(proposal: OperationalProposal, roomRates: number[], extraBedRate?: number) {
  const stays = proposal.days[0].services.filter(({ customerStay }) => customerStay);
  return stays.reduce((priced, stay, index) => {
    const { checkIn, checkOut, roomType, rooms } = stay.customerStay!;
    const stayCharges = [{ basis: "night" as const, label: roomType, quantity: rooms, rate: roomRates[index] }];
    const extraBed = extraBedRate === undefined ? [] : [
      { basis: "night" as const, kind: "guest-supplement" as const, label: "Child extra bed", quantity: 1, rate: extraBedRate },
    ];
    const charges = [...stayCharges, ...extraBed];
    const amount = daysBetween(checkIn, checkOut) * charges.reduce((total, { quantity, rate }) => total + quantity * rate, 0);
    return { ...priced, ...setCommercialManual(priced, stay.tierIds![0], stay.id, {
      supplier: stay.title, currency: "INR", origin: "agency-data", amount, stayCharges: charges,
    }) };
  }, proposal);
}

export function legacyV5GFamilyTrip(): OperationalProposal {
  return withStayQuotes(structuredClone(seed), [3500, 5200]);
}

const tripImage = (path?: string) => path ? `${import.meta.env.BASE_URL}proposal-media/${path}` : "";
const tripServiceId = (name: string) => `v5g-family-trip-${name}`;

function completeFamilyTrip(): OperationalProposal {
  const source = structuredClone(seed);
  const routeDetails = source.l!;
  const sourceOps = source.operations!;
  const participantIds = routeDetails.travellers.map(({ id }) => id);
  const selections = { ...routeDetails.selections };
  const facts = { ...sourceOps.facts };
  const days = source.days.map((day, index) => {
    const { title, description, image, items } = familyTripDays[index];
    const startDay = index + 1;
    const arranged: Service[] = items.map((item) => {
      const id = tripServiceId(item.id);
      const endDay = item.transport?.endDay ?? startDay;
      selections[id] = {
        startDay, endDay, participantIds, tierId: "", vehicles: 1, bags: item.transport ? 6 : 0, handBags: 0,
      };
      if (item.transport) {
        facts[id] = {
          quantity: 1, basis: "Per vehicle", startDay, endDay,
          pickup: item.transport.pickup, dropoff: item.transport.dropoff,
          roomType: "", mealPlan: "", confirmation: "To confirm",
        } satisfies ServiceFacts;
      }
      return {
        id, type: item.type, title: item.title, description: item.description, time: item.time,
        cost: 0, price: 0, image: tripImage(item.image), layout: "text", internalNote: "",
        optional: item.type === "Extra",
        ...(item.transport && { vehicle: { type: "12-seat Tempo Traveller", seats: 12, bags: 6, ac: true } }),
      };
    });
    const stays = day.services.map((service) => ({
      ...service,
      description: `Seven nights with breakfast at Pink Courtyard Haveli. One ${service.customerStay!.roomType} per family.`,
      image: tripImage("stays/jaipur-haveli.jpg"),
      photo: tripImage("stays/jaipur-haveli.jpg"),
    }));
    const services = [...stays, ...arranged].sort((first, second) => first.time.localeCompare(second.time));
    return {
      ...day, title, description, location: "Jaipur", image: tripImage(image), services,
      plan: arranged.map(({ id }) => ({ id: `plan-${id}`, serviceId: id, time: "", title: "", description: "" })),
    };
  });
  let proposal = withStayQuotes({
    ...source,
    days,
    groups: 2,
    cover: tripImage("rajasthan/hawa-mahal-960.webp"),
    intro: "Spend seven nights in Jaipur with the Agarwal and Mehta families. The trip pairs forts and markets with a hands-on workshop, private transport and time to rest. Both options follow the same itinerary. Choose Deluxe rooms with Standard or Premium rooms with Premium.",
    inclusions: "Seven nights at Pink Courtyard Haveli with daily breakfast and one room per family. The Agarwal room includes one extra bed for the 8-year-old. The 5-year-old shares existing bedding.\nPrivate airport transfers and sightseeing transport for both families.\nAdmission to Jantar Mantar, Amber Fort and Albert Hall Museum, plus the family block-printing workshop.\nWelcome dinner and farewell thali lunch.",
    exclusions: "Flights, travel insurance, personal expenses and meals outside the itinerary. The optional Chokhi Dhani evening is quoted separately.",
    terms: "The package price covers all six travellers. Rooms and activities are subject to availability at confirmation.",
    paymentTerms: "Use the proposal reference when making a payment.",
    customTerms: [
      { id: "important-notes", title: "Important notes", content: "Carry a photo ID for check-in. Share flight times, dietary needs and child seat requests before departure. Bring comfortable shoes for the fort and market visits." },
      { id: "cancellation", title: "Cancellation policy", content: "Contact the trip planner if you need to cancel or change dates. Any charges follow the hotel and activity terms provided at confirmation. The planner will confirm any refund in writing." },
    ],
    l: { ...routeDetails, selections, coverage: { ...routeDetails.coverage, transfers: true } },
    operations: { ...sourceOps, facts },
  }, [2800, 4300], 300);
  for (const { id: optionId } of proposal.tiers ?? []) {
    for (const { id, type, cost, supplier } of familyTripDays.flatMap(({ items }) => items)) {
      proposal = { ...proposal, ...setCommercialManual(proposal, optionId, tripServiceId(id), {
        supplier, amount: cost, currency: "INR", origin: "agency-data",
        ...(type === "Extra" && { note: "Supplement: group × 1" }),
      }) };
    }
  }
  return proposal;
}

function savedContent(value: OperationalProposal) {
  return JSON.stringify(value, (_key, entry: unknown) => entry && typeof entry === "object" && !Array.isArray(entry)
    ? Object.fromEntries(Object.entries(entry).sort(([first], [second]) => first.localeCompare(second)))
    : entry);
}

export function withV5GFamilyTrip(records: OperationalProposal[]): OperationalProposal[] {
  if (!isVariantAH()) return records;
  const existing = records.find(({ id }) => id === v5gFamilyTripId);
  if (!existing) return [...records, completeFamilyTrip()];
  // The first release was autosaved as soon as the workspace opened. Upgrade only an exact copy of that draft.
  if (savedContent(existing) !== savedContent(legacyV5GFamilyTrip())) return records;
  return records.map((record) => record === existing ? completeFamilyTrip() : record);
}
