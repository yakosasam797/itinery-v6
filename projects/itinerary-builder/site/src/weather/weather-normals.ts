import { directRoomRatesVersion, dualViewItineraryVersion, practicalItineraryVersion, unifiedRouteFirstVersion } from "../proposal/route-first/handoff";
import { isCivilDate } from "../supply/dates";

export const weatherConditions = ["sunny", "partly-cloudy", "cloudy", "light-showers", "rainy", "storms", "hazy", "cold", "snow"] as const;
export type WeatherCondition = typeof weatherConditions[number];
export const forecastConditionWords: Record<WeatherCondition, string> = {
  sunny: "mostly sunny", "partly-cloudy": "partly cloudy", cloudy: "cloudy", "light-showers": "light showers",
  rainy: "rain", storms: "thunderstorms", hazy: "fog or haze", cold: "cold", snow: "snow",
};
type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;

export interface WeatherNormal {
  placeId: string;
  month: Month;
  highC: number;
  lowC: number;
  condition: WeatherCondition;
  rainChance?: number;
  advice?: string;
  source: string;
  forecastDate?: string;
}
export type WeatherOverride = Partial<Pick<WeatherNormal, "highC" | "lowC" | "condition" | "rainChance" | "advice">> & {
  forecast?: { date: string; place: string };
};
export const forecastSource = "Open-Meteo";
type Months = readonly [number, number, number, number, number, number, number, number, number, number, number, number];
type Climate = { id: string; high: Months; low: Months; rain: Months; source: string };

// Rounded prototype normals informed by IMD station tables and BMKG provincial
// climate summaries. Neighbouring towns use a local station or terrain proxy.
const imd = "India Meteorological Department · station climatological tables";
const bmkg = "BMKG Indonesia · Bali regional climate, rounded estimates";
const jaipur: Climate = { id: "in-jaipur", high: [23,26,32,37,41,40,35,33,34,34,29,25],
  low: [9,11,17,22,27,28,26,25,24,20,14,10], rain: [2,3,2,3,5,12,30,29,13,4,1,1], source: imd };
const ajmer: Climate = { id: "in-ajmer", high: [23,26,32,37,41,39,34,32,33,34,29,25],
  low: [9,11,17,23,27,28,25,24,23,20,14,10], rain: [2,2,2,3,4,11,34,36,18,5,1,1], source: imd };
const jodhpur: Climate = { id: "in-jodhpur", high: [25,28,34,39,42,41,37,34,35,36,32,27],
  low: [10,12,18,24,28,29,27,25,24,21,15,11], rain: [1,2,2,2,5,9,22,24,10,2,1,1], source: imd };
const udaipur: Climate = { id: "in-udaipur", high: [25,28,33,37,40,38,33,30,32,33,30,27],
  low: [8,10,15,21,25,26,24,23,22,18,13,9], rain: [1,2,2,2,3,13,36,39,20,5,1,1], source: imd };
const denpasar: Climate = { id: "id-denpasar", high: [31,31,31,32,31,30,29,29,30,31,32,31],
  low: [24,24,24,24,24,24,23,23,23,24,24,24], rain: [65,64,49,36,24,15,13,12,15,27,43,60], source: bmkg };
const ubud: Climate = { id: "id-ubud", high: [29,29,30,30,30,29,28,28,29,30,30,29],
  low: [23,23,23,23,23,22,22,22,22,23,23,23], rain: [74,68,58,44,37,24,19,17,23,37,53,68], source: bmkg };
const kochi: Climate = { id: "in-kochi", high: [32,33,33,33,32,29,29,29,30,31,31,32],
  low: [23,24,25,26,26,24,24,24,24,24,24,23], rain: [3,4,9,23,42,76,73,59,49,47,25,8], source: imd };
const hills: Climate = { id: "in-munnar", high: [23,24,26,26,25,22,21,22,23,23,23,23],
  low: [11,12,14,15,16,16,15,15,15,15,13,12], rain: [6,6,13,32,46,73,81,74,55,49,27,12], source: imd };

function proxy(climate: Climate, id: string): Climate { return { ...climate, id, source: climate.source + " · nearby climate proxy" }; }

const places: Record<string, Climate> = {
  jaipur, ajmer, pushkar: proxy(ajmer, "in-pushkar"), jodhpur,
  ranakpur: proxy(udaipur, "in-ranakpur"), udaipur,
  denpasar, "bali airport": proxy(denpasar, "id-bali-airport"), seminyak: proxy(denpasar, "id-seminyak"), ubud, tegallalang: proxy(ubud, "id-tegallalang"),
  "tanah lot": proxy(denpasar, "id-tanah-lot"), sanur: proxy(denpasar, "id-sanur"),
  kochi, cochin: kochi, kerala: kochi, munnar: hills, thekkady: proxy(hills, "in-thekkady"),
  alleppey: proxy(kochi, "in-alappuzha"), alappuzha: proxy(kochi, "in-alappuzha"),
  kumarakom: proxy(kochi, "in-kumarakom"),
};

// V4 · L: places staff pick as a day's region in L that the table above lacks. Rounded estimates from IMD station
// normals (Srinagar, Gulmarg proxy, Leh, Panaji, Gangtok, Darjeeling, Manali) and BMKG for Bali. Read on L only, so
// earlier versions keep exactly the weather they were reviewed with.
const imdHills = imd + " · rounded hill-station estimates";
const srinagar: Climate = { id: "in-srinagar", high: [7,9,14,20,25,29,31,30,28,23,16,10], low: [-2,-1,3,7,11,15,18,18,13,6,1,-1], rain: [30,35,40,30,20,10,12,12,8,8,10,20], source: imdHills };
const gulmarg: Climate = { id: "in-gulmarg", high: [2,3,7,12,17,21,24,23,20,15,9,4], low: [-8,-7,-3,1,5,9,12,11,7,2,-3,-6], rain: [45,50,50,40,25,12,15,15,10,10,15,30], source: imdHills };
const leh: Climate = { id: "in-leh", high: [-2,1,6,12,16,21,25,24,20,13,7,2], low: [-14,-12,-6,-1,3,7,11,10,5,-1,-7,-11], rain: [5,5,5,5,5,5,10,10,5,2,2,3], source: imdHills };
const goa: Climate = { id: "in-goa", high: [32,32,32,33,33,30,29,29,29,32,33,33], low: [20,21,23,25,27,25,24,24,24,24,23,21], rain: [1,1,1,2,10,80,90,85,60,20,5,1], source: imd };
const gangtok: Climate = { id: "in-gangtok", high: [13,14,18,21,22,23,23,23,23,21,18,15], low: [4,5,8,11,14,16,17,17,16,13,9,6], rain: [5,10,20,40,60,80,85,80,65,25,5,3], source: imdHills };
const darjeeling: Climate = { id: "in-darjeeling", high: [9,10,14,17,18,19,20,20,19,17,14,11], low: [2,3,6,9,12,14,15,15,14,11,7,4], rain: [5,10,15,30,55,80,85,80,60,20,5,3], source: imdHills };
const manali: Climate = { id: "in-manali", high: [9,11,15,20,24,26,25,24,23,20,16,12], low: [-3,-1,3,7,10,14,16,16,12,6,1,-2], rain: [25,30,30,20,15,20,45,40,20,5,5,10], source: imdHills };
const lPlaces: Record<string, Climate> = {
  srinagar, kashmir: srinagar, pahalgam: proxy(srinagar, "in-pahalgam"), gulmarg, sonamarg: proxy(gulmarg, "in-sonamarg"), leh, ladakh: leh,
  goa, "north goa": goa, "south goa": proxy(goa, "in-south-goa"), panaji: goa,
  gangtok, pelling: proxy(darjeeling, "in-pelling"), darjeeling, manali, shimla: proxy(manali, "in-shimla"),
  jaisalmer: proxy(jodhpur, "in-jaisalmer"), wayanad: proxy(hills, "in-wayanad"), uluwatu: proxy(denpasar, "id-uluwatu"),
};
export function usesLocationWeather(params = new URLSearchParams(globalThis.location?.search)) {
  const version = params.get("version");
  return version === unifiedRouteFirstVersion || version === directRoomRatesVersion || version === practicalItineraryVersion || version === dualViewItineraryVersion;
}

export function weatherDestination(place: string) {
  return place.split(/→|\s+(?:to|–|—)\s+/i).at(-1)?.trim() ?? "";
}

export function publicWeatherOverride(input: unknown): WeatherOverride | undefined {
  if (typeof input !== "object" || !input) return;
  const raw = input as Record<string, unknown>;
  const result: WeatherOverride = {};
  for (const name of ["highC", "lowC", "rainChance"] as const) {
    const value = raw[name];
    const valid = name === "rainChance" ? [0, 100] : [-60, 60];
    if (typeof value === "number" && Number.isFinite(value) && value >= valid[0] && value <= valid[1]) result[name] = Math.round(value);
  }
  if (weatherConditions.includes(raw.condition as WeatherCondition)) result.condition = raw.condition as WeatherCondition;
  if (typeof raw.advice === "string") result.advice = raw.advice.trim().slice(0, 60);
  if (raw.forecast && typeof raw.forecast === "object") {
    const { date, place } = raw.forecast as Record<string, unknown>;
    if (typeof date === "string" && isCivilDate(date) && typeof place === "string" && place.trim() && place.length <= 160) {
      result.forecast = { date, place: place.trim() };
    }
  }
  return Object.keys(result).length ? result : undefined;
}

export function weatherFor(place: string, isoDate: string, input?: WeatherOverride): WeatherNormal | undefined {
  const month = Number(/^\d{4}-(\d{2})-\d{2}$/.exec(isoDate)?.[1]) as Month;
  if (!(month >= 1 && month <= 12)) return;
  const destination = weatherDestination(place).toLowerCase();
  const placeName = destination.split(",")[0].trim();
  const params = new URLSearchParams(globalThis.location?.search);
  const extra = (usesLocationWeather(params) || ["w", "x"].includes(params.get("version") ?? ""))
    && Object.hasOwn(lPlaces, placeName) ? lPlaces[placeName] : undefined;
  const climate = Object.hasOwn(places, placeName) ? places[placeName] : extra;
  let override = publicWeatherOverride(input);
  if (override?.forecast) {
    const { date, place } = override.forecast;
    const { highC, lowC, condition, rainChance } = override;
    if (date === isoDate && place.toLowerCase() === destination && highC !== undefined && lowC !== undefined && highC >= lowC && condition) {
      return { placeId: placeName, month, highC, lowC, condition, rainChance, forecastDate: date, source: forecastSource };
    }
    override = undefined;
  }
  if (!climate) {
    if (!placeName || override?.highC === undefined || override.lowC === undefined ||
      !override.condition || override.highC < override.lowC) return;
    return { ...override, placeId: placeName, month, highC: override.highC, lowC: override.lowC,
      condition: override.condition, source: "Entered by your travel planner" };
  }
  const highC = climate.high[month - 1];
  const lowC = climate.low[month - 1];
  const rainChance = climate.rain[month - 1];
  const condition = extra && lowC <= 0 && rainChance >= 25 ? "snow" : extra && lowC <= 2 ? "cold"
    : rainChance > 70 ? "rainy" : rainChance > 40 ? "light-showers" : rainChance >= 15 ? "partly-cloudy" : "sunny";
  const advice = extra && lowC <= 0 ? "Pack thermals, gloves and waterproof boots" : rainChance > 40 ? "Carry a light rain jacket" : lowC < 14 ? "Pack a warm layer for the evenings"
    : highC > 36 ? "Mornings are best for sightseeing" : highC >= 30 ? "Sunscreen and a hat are a must" : undefined;
  const result = { placeId: climate.id, month, highC, lowC, rainChance, condition, advice, source: climate.source, ...override } satisfies WeatherNormal;
  return result.highC >= result.lowC ? result : { ...result, highC, lowC };
}
