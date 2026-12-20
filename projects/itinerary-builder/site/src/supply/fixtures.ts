import { baliFixtures } from "./fixtures/bali";
import {
  atlasCard,
  atlasSupplier,
  referenceActivityCards,
  referenceActivitySuppliers,
} from "./fixtures/experiences";
import { vendor } from "./fixtures/shared";
import { referenceStayCards, referenceStaySuppliers } from "./fixtures/stays";
import {
  referenceTransportCards,
  referenceTransportSuppliers,
} from "./fixtures/transport";
import type { SupplyData } from "./types";

export function seedSupply(): SupplyData {
  const bali = baliFixtures();
  const vendors = [
    vendor("exhosp", "Example Hospitality", ["stay"], {
      code: "V-EXHOSP",
      categories: ["DMC", "Hotelier"],
      contactName: "Ravi Nair",
      phone: "+91 98470 11220",
      email: "ravi.nair@examplehosp.in",
    }),
    vendor("cityride", "CityRide Transfers", ["transport"], {
      phone: "+91 98470 36121",
      email: "bookings@cityride.example",
    }),
    vendor("kochi-local-cabs", "Kochi Local Cabs", ["transport"], {
      code: "V-LOCALCABS",
      phone: "+91 98470 36122",
      email: "desk@kochilocal.example",
    }),
    vendor("kerala-road-trips", "Kerala Road Trips", ["transport"], {
      code: "V-ROADTRIPS",
      phone: "+91 98470 36123",
      email: "ops@keralaroad.example",
    }),
    vendor("south-coast-coaches", "South Coast Coaches", ["transport"], {
      code: "V-SOUTHCOAST",
      phone: "+91 98470 36124",
      email: "hire@southcoast.example",
      regionsServed: ["Kerala", "Karnataka"],
    }),
    vendor("atlas-visa", "Atlas Visa Services", ["visa"], {
      code: "V-ATLASVISA",
      regionsServed: ["United Arab Emirates"],
    }),
    vendor(
      "trailmakers",
      "Trailmakers Experiences",
      ["activity", "transport"],
      {
        contactName: "Nikhil",
        phone: "+91 98470 21458",
        email: "nikhil@trailmakers.in",
      },
    ),
    vendor("summit", "Summit Adventures", ["activity"]),
    ...bali.vendors,
  ];
  const suppliers = [
    ...referenceStaySuppliers,
    ...referenceTransportSuppliers,
    ...referenceActivitySuppliers,
    atlasSupplier,
    ...bali.suppliers,
  ];
  const rateCards = [
    ...referenceStayCards,
    ...referenceTransportCards,
    ...referenceActivityCards,
    atlasCard,
    ...bali.cards,
  ].map((card) => ({
    ...card,
    name: suppliers.find(({ id }) => id === card.supplierId)?.name ?? card.name,
  }));
  const links = rateCards.map(({ vendorId, supplierId }) => ({
    id: vendorId + ":" + supplierId,
    vendorId,
    supplierId,
  }));
  return structuredClone({ vendors, suppliers, links, rateCards });
}
