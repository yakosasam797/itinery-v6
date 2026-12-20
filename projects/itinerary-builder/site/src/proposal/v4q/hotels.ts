import type { LStay } from "../v4l/stays";

const media = import.meta.env.BASE_URL + "proposal-media/";

interface RajasthanHotel extends LStay {
  roomTypes: string[];
}

const hotels = [
  { key: "q:samode-haveli", name: "Samode Haveli", city: "Jaipur", stars: 4, kind: "Heritage haveli", image: "stays/jaipur-samode-haveli.jpg", roomTypes: ["Standard", "Deluxe"] },
  { key: "q:rambagh-palace", name: "Rambagh Palace", city: "Jaipur", stars: 5, kind: "Palace hotel", image: "stays/jaipur-haveli.jpg", roomTypes: ["Deluxe", "Palace room"] },
  { key: "q:clarks-safari", name: "Clarks Safari Pushkar", city: "Pushkar", stars: 4, kind: "Resort", image: "stays/pushkar-heritage.jpg", roomTypes: ["Standard", "Deluxe"] },
  { key: "q:pushkar-palace", name: "Pushkar Palace", city: "Pushkar", stars: 4, kind: "Heritage hotel", image: "stays/pushkar-palace.jpg", roomTypes: ["Deluxe", "Lake-view suite"] },
  { key: "q:pushkar-ghat-haveli", name: "Pushkar Ghat Haveli", city: "Pushkar", stars: 3, kind: "Heritage haveli", image: "rajasthan/pushkar.jpg", roomTypes: ["Standard", "Deluxe", "Lake-view room"] },
  { key: "q:singhvis-haveli", name: "Singhvi’s Haveli", city: "Jodhpur", stars: 3, kind: "Heritage haveli", image: "stays/jodhpur-singhvi-haveli.jpg", roomTypes: ["Standard", "Deluxe", "Heritage suite"] },
  { key: "q:umaid-bhawan", name: "Umaid Bhawan Palace", city: "Jodhpur", stars: 5, kind: "Palace hotel", image: "stays/jodhpur-haveli.jpg", roomTypes: ["Deluxe", "Palace room"] },
  { key: "q:amet-haveli", name: "Amet Haveli", city: "Udaipur", stars: 4, kind: "Heritage haveli", image: "stays/udaipur-lakeside-haveli.jpg", roomTypes: ["Standard", "Deluxe"] },
  { key: "q:taj-lake-palace", name: "Taj Lake Palace", city: "Udaipur", stars: 5, kind: "Palace hotel", image: "stays/udaipur-lake-hotel.jpg", roomTypes: ["Deluxe", "Luxury lake-view room"] },
] satisfies Omit<RajasthanHotel, "area" | "region" | "rating" | "reviews">[];

export const qRajasthanHotels: RajasthanHotel[] = hotels.map((hotel) => ({
  ...hotel,
  image: media + hotel.image,
  area: "",
  region: "Rajasthan",
  rating: 0,
  reviews: 0,
}));

const normalName = (name: string) => name.trim().replaceAll("’", "'").toLowerCase();

export function qRajasthanHotelRoomTypes(name: string): string[] {
  return qRajasthanHotels.find((hotel) => normalName(hotel.name) === normalName(name))?.roomTypes ?? [];
}
