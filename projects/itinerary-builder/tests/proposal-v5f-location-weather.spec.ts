import { expect, test } from "@playwright/test";

const itinerary = "/proposal.html?version=ag&proposal=v4t-rajasthan&section=Itinerary";
const geocoding = "https://geocoding-api.open-meteo.com/v1/search?*";
const dailyForecast = "https://api.open-meteo.com/v1/forecast?*";

test("V5 K fills the day’s weather from its location and uses it in Preview", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-02-01T12:00:00Z"));
  await page.route(geocoding, (route) => {
    const name = new URL(route.request().url()).searchParams.get("name");
    return route.fulfill({ json: { results: [{ name, latitude: name === "Jodhpur" ? 26.27 : 26.92, longitude: 73.02 }] } });
  });
  await page.route(dailyForecast, (route) => {
    const jodhpur = new URL(route.request().url()).searchParams.get("latitude") === "26.27";
    return route.fulfill({ json: { daily: { time: ["2027-02-06"], temperature_2m_max: [jodhpur ? 31 : 24],
      temperature_2m_min: [jodhpur ? 17 : 11], weather_code: [jodhpur ? 80 : 0] } } });
  });

  await page.goto("/proposal.html?version=ak&proposal=v5g-across-rajasthan&section=Itinerary&journeyLayout=editable-worksheet");
  await page.getByRole("button", { name: "Edit day 1", exact: true }).click();
  const location = page.getByRole("combobox", { name: "Location" });
  const weather = page.getByRole("region", { name: "Weather", exact: true });
  await expect(weather).toContainText("24° / 11°");
  await location.fill("Jodhpur");
  await page.getByRole("option", { name: "Jodhpur", exact: true }).click();
  await expect(weather).toContainText("31° / 17° · light showers · Forecast · Open-Meteo");
  await weather.getByRole("button", { name: "Edit weather", exact: true }).click();
  await expect(weather.getByRole("textbox", { name: "High temperature" })).toHaveValue("31");
  await expect(weather.getByRole("textbox", { name: "Low temperature" })).toHaveValue("17");
  await page.getByRole("button", { name: "Save day", exact: true }).click();
  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  const preview = page.locator(".journey-preview-document");
  await expect(preview.getByRole("img", { name: /Forecast for Jodhpur on 6 February by Open-Meteo: high 31 degrees, low 17 degrees/ })).toBeVisible();
});

test("fetches weather when a day location changes and keeps the dated forecast through save", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2027-02-01T12:00:00Z"));
  let releaseJaipur = () => {};
  const holdJaipur = new Promise<void>((resolve) => { releaseJaipur = resolve; });
  await page.route(geocoding, async (route) => {
    const name = new URL(route.request().url()).searchParams.get("name");
    if (name === "Jaipur") await holdJaipur;
    await route.fulfill({ json: { results: [{ name, latitude: name === "Jodhpur" ? 26.27 : 26.92, longitude: 73.02 }] } });
  });
  await page.route(dailyForecast, async (route) => {
    const jodhpur = new URL(route.request().url()).searchParams.get("latitude") === "26.27";
    await route.fulfill({ json: { daily: { time: ["2027-02-05", "2027-02-06"], temperature_2m_max: [20, jodhpur ? 31 : 24],
      temperature_2m_min: [10, jodhpur ? 17 : 11], weather_code: [2, jodhpur ? 80 : 0] } } });
  });

  await page.goto(itinerary);
  const editDay = page.getByRole("button", { name: "Edit day 1", exact: true });
  await Promise.all([page.waitForRequest(geocoding), editDay.click()]);
  const location = page.getByRole("combobox", { name: "Location" });
  const weather = page.getByRole("region", { name: "Weather", exact: true });
  await expect(weather.getByText("Looking up weather…")).toBeVisible();
  await location.fill("Jodhpur");
  await page.getByRole("option", { name: "Jodhpur", exact: true }).click();
  await expect(weather.getByText("31° / 17° · light showers · Forecast · Open-Meteo", { exact: true })).toBeVisible();
  releaseJaipur();
  await page.getByRole("button", { name: "Save day", exact: true }).click();
  await expect(editDay).toBeFocused();
  await expect(page.getByRole("button", { name: "Weather: forecast 31° / 17° · light showers. Edit" })).toBeVisible();

  await page.getByRole("tab", { name: "Preview", exact: true }).click();
  const preview = page.locator(".journey-preview-document");
  await expect(preview.getByRole("img", { name: /Forecast for Jodhpur on 6 February by Open-Meteo: high 31 degrees, low 17 degrees/ })).toBeVisible();
  const footer = preview.locator(".cx-footer");
  await expect(footer.getByText(/Forecasts can change\. Typical weather shows monthly estimates\./)).toBeVisible();
  await expect(footer.getByRole("link", { name: "Open-Meteo", exact: true })).toBeVisible();
});

test("uses location and month for an estimate when the trip is outside the forecast window", async ({ page }) => {
  await page.clock.setFixedTime(new Date("2026-12-05T12:00:00Z"));
  const calls: string[] = [];
  await page.route(geocoding, (route) => {
    calls.push(route.request().url());
    return route.abort();
  });
  await page.goto(itinerary);
  await page.getByRole("button", { name: "Edit day 1", exact: true }).click();
  const location = page.getByRole("combobox", { name: "Location" });
  const weather = page.getByRole("region", { name: "Weather", exact: true });
  await location.fill("Udaipur");
  await page.getByRole("option", { name: "Udaipur", exact: true }).click();
  await expect(weather.getByText("28° / 10° · mostly sunny · Typical weather for the month", { exact: true })).toBeVisible();
  await expect(weather.getByRole("textbox", { name: "High temperature" })).toHaveCount(0);
  await weather.getByRole("button", { name: "Edit weather" }).click();
  const high = weather.getByRole("textbox", { name: "High temperature" });
  await expect(high).toHaveValue("28");
  await high.fill("35");
  await weather.getByRole("button", { name: "Use automatic weather" }).click();
  await expect(weather.getByText(/28° \/ 10°.*Typical weather/)).toBeVisible();
  await page.getByRole("button", { name: "Save day", exact: true }).click();
  await expect(page.getByRole("button", { name: "Weather: typically 28° / 10° · mostly sunny. Edit" })).toBeVisible();
  expect(calls).toEqual([]);
});
