import type { ServiceVehicle } from "../model";
import { vehicleMediaUrl } from "../vehicle-media";

// Example-only hotel and vehicle photographs for the V4 · C stay and transfer cards.
// Sources, authors and licences are listed in public/proposal-media/credits.md.
const media = import.meta.env.BASE_URL + "proposal-media/";

export const exampleStayPhotos = {
  jaipur: media + "stays/jaipur-haveli.jpg",
  pushkar: media + "stays/pushkar-heritage.jpg",
  jodhpur: media + "stays/jodhpur-haveli.jpg",
  udaipur: media + "stays/udaipur-lake-hotel.jpg",
  seminyak: media + "stays/seminyak-resort.jpg",
  ubud: media + "stays/ubud-resort.jpg",
};

export const exampleVehicles = {
  sedan: { photo: vehicleMediaUrl("sedan"), vehicle: { type: "Sedan", seats: 4, bags: 2, ac: true } },
  mpv: { photo: vehicleMediaUrl("mpv"), vehicle: { type: "MPV", seats: 6, bags: 4, ac: true } },
  suv: { photo: vehicleMediaUrl("suv"), vehicle: { type: "Premium SUV", seats: 6, bags: 4, ac: true } },
} satisfies Record<string, { photo: string; vehicle: ServiceVehicle }>;
