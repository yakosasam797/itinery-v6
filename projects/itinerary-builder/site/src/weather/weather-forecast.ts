import { useEffect, useState } from "react";
import { daysBetween } from "../supply/dates";
import { publicWeatherOverride, type WeatherCondition, type WeatherOverride } from "./weather-normals";

type ForecastResult =
  | { status: "ready"; weather: WeatherOverride }
  | { status: "unmatched" | "unavailable" };
type ForecastState = ForecastResult | { status: "idle" | "out-of-range" | "loading" };

const dayConditions = new Map<number, WeatherCondition>([
  [0, "sunny"], [1, "sunny"], [2, "partly-cloudy"], [3, "cloudy"],
  [45, "hazy"], [48, "hazy"], [51, "light-showers"], [53, "light-showers"], [55, "rainy"],
  [56, "light-showers"], [57, "rainy"], [61, "rainy"], [63, "rainy"], [65, "rainy"],
  [66, "rainy"], [67, "rainy"], [71, "snow"], [73, "snow"], [75, "snow"], [77, "snow"],
  [80, "light-showers"], [81, "rainy"], [82, "rainy"], [85, "snow"], [86, "snow"],
  [95, "storms"], [96, "storms"], [99, "storms"],
]);

function inForecastWindow(date: string) {
  const daysAway = daysBetween(new Date().toISOString().slice(0, 10), date);
  // Allow the adjoining day at either edge because the provider uses the destination's local date.
  return daysAway >= -1 && daysAway <= 16;
}

async function request(url: string, params: Record<string, string>, signal: AbortSignal) {
  const response = await fetch(`${url}?${new URLSearchParams(params)}`, { signal });
  if (!response.ok) throw new Error("Weather lookup failed.");
  return response.json();
}

async function fetchForecast(place: string, date: string, signal: AbortSignal): Promise<ForecastResult> {
  const location = await request("https://geocoding-api.open-meteo.com/v1/search", {
    name: place, count: "1", language: "en",
  }, signal);
  const { latitude, longitude } = location?.results?.[0] ?? {};
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return { status: "unmatched" };

  const forecast = await request("https://api.open-meteo.com/v1/forecast", {
    latitude: String(latitude), longitude: String(longitude), timezone: "auto", forecast_days: "16",
    daily: "temperature_2m_max,temperature_2m_min,weather_code",
  }, signal);
  const daily = forecast?.daily;
  const index = daily?.time?.indexOf(date) ?? -1;
  const weather = publicWeatherOverride({
    highC: daily?.temperature_2m_max?.[index], lowC: daily?.temperature_2m_min?.[index],
    condition: dayConditions.get(daily?.weather_code?.[index]), forecast: { date, place },
  });
  if (weather?.highC === undefined || weather.lowC === undefined || !weather.condition || weather.highC < weather.lowC) {
    return { status: "unavailable" };
  }
  return { status: "ready", weather };
}

export function useLocationForecast(place: string, date: string, enabled: boolean): ForecastState {
  const available = enabled && place.length >= 2 && place.length <= 160 && inForecastWindow(date);
  const key = JSON.stringify([place, date]);
  const [result, setResult] = useState<{ key: string; data: ForecastResult }>();

  useEffect(() => {
    if (!available) return;
    const controller = new AbortController();
    let active = true;
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const finish = (data: ForecastResult) => {
      clearTimeout(timeout);
      if (active) setResult({ key, data });
    };
    const debounce = setTimeout(() => {
      timeout = setTimeout(() => controller.abort(), 5000);
      fetchForecast(place, date, controller.signal).then(finish, () => finish({ status: "unavailable" }));
    }, 400);
    return () => {
      active = false;
      clearTimeout(debounce);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [available, date, key, place]);

  if (!enabled || place.length < 2 || place.length > 160 || !date) return { status: "idle" };
  if (!available) return { status: "out-of-range" };
  return result?.key === key ? result.data : { status: "loading" };
}
