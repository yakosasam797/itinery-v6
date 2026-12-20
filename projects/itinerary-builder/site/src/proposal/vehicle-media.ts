export const vehicleMediaFile = {
  sedan: "sedan.jpg",
  mpv: "mpv.jpg",
  suv: "suv.jpg",
  tempo: "tempo-traveller.jpg",
  coach: "coach.jpg",
} as const;

export function vehicleMediaUrl(vehicle: keyof typeof vehicleMediaFile, base = import.meta.env.BASE_URL) {
  return `${base}proposal-media/transport/${vehicleMediaFile[vehicle]}`;
}
