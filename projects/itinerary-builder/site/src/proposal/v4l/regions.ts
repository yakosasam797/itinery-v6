/**
 * V4 · L regions: what staff search when they start a day. Picking one sets the day's place and suggests its title
 * and intro (staff edit both); the weather comes from the place and the month. A demo seed in the product's voice
 * for the destinations the lab uses; in the product this grows from the agency's past proposals.
 */
export interface LRegion {
  /** The day's place, as the customer page and the weather table read it. */
  name: string;
  area: string;
  title: string;
  intro: string;
  /** The day's main photo on the customer page (the repo's demo photos; hill and beach regions use stand-ins). */
  image: string;
}

const media = import.meta.env.BASE_URL + "proposal-media/";

export const lRegions: LRegion[] = [
  { name: "Jaipur", area: "Rajasthan", title: "First light in the Pink City", intro: "Walk the old city as the bazaars open along its pink façades, then watch Hawa Mahal glow at dusk.", image: media + "rajasthan/hawa-mahal.jpg" },
  { name: "Udaipur", area: "Rajasthan", title: "Palaces reflected in Lake Pichola", intro: "Take your time in the palace courtyards, then follow the lanes down to the water for sunset.", image: media + "rajasthan/pichola.jpg" },
  { name: "Jodhpur", area: "Rajasthan", title: "A fort above the Blue City", intro: "Climb to Mehrangarh in the morning light, then wander the indigo lanes below the walls.", image: media + "rajasthan/mehrangarh.jpg" },
  { name: "Jaisalmer", area: "Rajasthan", title: "A golden fort and a desert evening", intro: "Explore the living fort's sandstone lanes, then ride out to the dunes as the sun goes down.", image: media + "journey/blue-city.jpg" },
  { name: "Pushkar", area: "Rajasthan", title: "Ghats and temples by the holy lake", intro: "Slow down around the lake's ghats, with the evening aarti drifting across the water.", image: media + "rajasthan/pushkar.jpg" },
  { name: "Srinagar", area: "Kashmir", title: "Shikaras on Dal Lake", intro: "Glide past floating gardens and houseboats, then stroll the Mughal gardens above the lake.", image: media + "reference/manali-valley.jpg" },
  { name: "Gulmarg", area: "Kashmir", title: "Meadows of snow and the gondola", intro: "Ride the gondola towards Apharwat for wide Himalayan views, with time to play in the snow.", image: media + "reference/manali-snow.jpg" },
  { name: "Pahalgam", area: "Kashmir", title: "Pine valleys along the Lidder", intro: "Follow the river through pine forest to Betaab and Aru, two of Kashmir's greenest valleys.", image: media + "reference/manali-valley.jpg" },
  { name: "Sonamarg", area: "Kashmir", title: "The meadow of gold", intro: "A day among glaciers and alpine meadows, with an easy walk or pony ride to Thajiwas.", image: media + "reference/manali-snow.jpg" },
  { name: "Leh", area: "Ladakh", title: "Settle in at 11,500 feet", intro: "Rest and acclimatise today, with a gentle evening walk to Shanti Stupa for the view.", image: media + "reference/shimla-sunrise.jpg" },
  { name: "North Goa", area: "Goa", title: "Beaches and forts of North Goa", intro: "From Fort Aguada's ramparts to sunset at Vagator, with beach shacks in between.", image: media + "coast.jpg" },
  { name: "South Goa", area: "Goa", title: "Quiet sands of South Goa", intro: "Long, unhurried beaches at Colva and Palolem, and the old churches of Margao.", image: media + "journey/seminyak-beach.jpg" },
  { name: "Gangtok", area: "Sikkim", title: "Prayer flags over Gangtok", intro: "Settle into the hill capital, then spend the evening on MG Marg's car-free promenade.", image: media + "reference/shimla-sunrise.jpg" },
  { name: "Pelling", area: "Sikkim", title: "Kanchenjunga from Pelling", intro: "Wake to the mountain at sunrise and visit Pemayangtse, one of Sikkim's oldest monasteries.", image: media + "reference/manali-valley.jpg" },
  { name: "Darjeeling", area: "West Bengal", title: "Tea hills and the toy train", intro: "Walk the tea estates and ride the heritage toy train around the Batasia Loop.", image: media + "reference/shimla-sunrise.jpg" },
  { name: "Munnar", area: "Kerala", title: "Into the tea hills of Munnar", intro: "Wind up through rolling tea estates to cool air and misty viewpoints.", image: media + "butterfly-garden.jpg" },
  { name: "Alleppey", area: "Kerala", title: "A day on the backwaters", intro: "Board a houseboat and drift through palm-lined canals past paddy fields and village life.", image: media + "coast.jpg" },
  { name: "Wayanad", area: "Kerala", title: "Forests and caves of Wayanad", intro: "Climb to the Edakkal caves and walk among spice plantations in the green hills.", image: media + "temple.jpg" },
  { name: "Kochi", area: "Kerala", title: "Old Kochi by the harbour", intro: "Chinese fishing nets, spice warehouses and the lanes of Fort Kochi and Mattancherry.", image: media + "coast.jpg" },
  { name: "Ubud", area: "Bali", title: "Rice terraces and temples of Ubud", intro: "Walk the terraces at Tegallalang in the morning, then the palace and market in the afternoon.", image: media + "ubud-rice-terraces.jpg" },
  { name: "Seminyak", area: "Bali", title: "Sunset in Seminyak", intro: "An easy beach day, with boutiques in the afternoon and sunset from the sand.", image: media + "journey/seminyak-sunset.jpg" },
  { name: "Uluwatu", area: "Bali", title: "Cliffs and the Kecak dance", intro: "Visit the cliff-top temple and stay for the Kecak fire dance as the sun sets.", image: media + "uluwatu-cliff.jpg" },
  { name: "Manali", area: "Himachal Pradesh", title: "Cedar forests and the Beas", intro: "Old Manali's cafés, the Hadimba temple among the cedars, and the river at dusk.", image: media + "reference/manali-valley.jpg" },
  { name: "Shimla", area: "Himachal Pradesh", title: "The Ridge and the Mall Road", intro: "Stroll the colonial Ridge and Mall Road, with a ride on the heritage railway if time allows.", image: media + "reference/shimla-sunrise.jpg" },
];

export const regionByName = (name: string) => lRegions.find((region) => region.name.toLowerCase() === name.trim().toLowerCase());

/**
 * What picking a region changes on a day: the place, its photo as the day's main photo, and with a new place its
 * suggested title and intro (staff edit them after). Picking the same place again keeps what staff wrote; an empty
 * title or intro is always filled. The places and add-ons staff add later follow the main photo as thumbnails.
 */
export function applyRegion<T extends { location: string; title: string; description: string; image?: string }>(day: T, region: LRegion): T {
  const samePlace = day.location.trim().toLowerCase() === region.name.toLowerCase();
  const previous = regionByName(day.location);
  const ownPhoto = day.image && day.image !== previous?.image;
  return {
    ...day,
    location: region.name,
    title: samePlace && day.title.trim() ? day.title : region.title,
    description: samePlace && day.description.trim() ? day.description : region.intro,
    image: ownPhoto && samePlace ? day.image : region.image,
  };
}

/** Search regions by name, area or title words. */
export function searchRegions(query: string): LRegion[] {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return lRegions.filter((region) => words.every((word) => `${region.name} ${region.area} ${region.title}`.toLowerCase().includes(word)));
}
