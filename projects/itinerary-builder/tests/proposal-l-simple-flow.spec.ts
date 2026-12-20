import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const key = "parya.proposals.l.v1";
const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", {
      name: name === "Itinerary" ? /^Itinerary/ : name,
      exact: name !== "Itinerary",
    })
    .click();
async function populatedSimple(page: Page) {
  await page.goto("/proposal.html?version=l&section=Overview");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Apply Bali service plan from inventory" })
    .click();
  // The existing Bali data is a rich test fixture; real records keep their mode fixed.
  await page.evaluate((key) => {
    const records = JSON.parse(localStorage.getItem(key)!);
    const proposal = records.find(
      (p: { id: string }) =>
        p.id === new URL(location.href).searchParams.get("proposal"),
    );
    proposal.editMode = "Simple";
    proposal.days[0].image = "/proposal-media/temple.jpg";
    proposal.days[1].image = "";
    localStorage.setItem(key, JSON.stringify(records));
  }, key);
  await page.reload();
  await nav(page, "Itinerary");
}

test("Simple groups the trip, stages day highlights, routes to the exact supplier rate and preserves preview", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await populatedSimple(page);
  await expect(page.locator(".pl-simple-days .pf-day")).toHaveCount(7);
  await expect(page.locator(".pf-day-marker").first()).toHaveText("Day01");
  await expect(
    page.getByText("Workspace sample vendor contracts and rates", {
      exact: false,
    }),
  ).toHaveCount(0);
  await expect(page.locator(".pf-day-subtotal, .pf-vendor-list")).toHaveCount(
    0,
  );
  await expect(
    page
      .getByRole("region", { name: "Hotels", exact: true })
      .getByRole("listitem"),
  ).toHaveCount(2);
  await expect(page.getByText("No ferry arrangements.")).toHaveCount(0);
  const stories = page.getByRole("region", { name: "Day stories" });
  await stories.getByRole("button", { name: /^Edit title for day 1:/ }).click();
  await stories
    .getByRole("textbox", { name: "Day 1 title", exact: true })
    .fill("Arrival at your own pace");
  await page.keyboard.press("Enter");
  await page.reload();
  await expect(
    stories.getByRole("heading", { name: "Arrival at your own pace" }),
  ).toBeVisible();
  await stories
    .getByRole("button", { name: "Edit day 2", exact: true })
    .click();
  let day = page.getByRole("dialog", { name: "Edit day 2", exact: true });
  await day
    .getByLabel("Day title", { exact: true })
    .fill("A relaxed day beside the sea");
  await day.getByRole("button", { name: "From saved activities" }).click();
  const choices = day
    .getByRole("region", { name: "Saved activities" })
    .getByRole("checkbox");
  await expect(choices.first()).toBeVisible();
  await choices.first().check();
  await day.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(stories.getByText("A relaxed day beside the sea")).toHaveCount(
    0,
  );
  await stories
    .getByRole("button", { name: "Edit day 2", exact: true })
    .click();
  day = page.getByRole("dialog", { name: "Edit day 2", exact: true });
  await day
    .getByLabel("Day title", { exact: true })
    .fill("A relaxed day beside the sea");
  await day.getByRole("button", { name: "From saved activities" }).click();
  await day
    .getByRole("region", { name: "Saved activities" })
    .getByRole("checkbox")
    .first()
    .check();
  await day.getByRole("button", { name: "Save day", exact: true }).click();
  await expect(stories.getByText("A relaxed day beside the sea")).toBeVisible();
  await page.reload();
  await expect(stories.getByText("A relaxed day beside the sea")).toBeVisible();
  const flight = page.getByRole("region", { name: "Flights", exact: true });
  await flight.getByRole("button", { name: /^Edit rate:/ }).click();
  await expect(
    page.getByRole("tab", { name: "Flights", exact: true }),
  ).toHaveAttribute("aria-selected", "true");
  await expect(
    page.getByRole("combobox", { name: "Rate tier", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await nav(page, "Itinerary");
  // Group add actions use the explicitly chosen day, never silently Day 1.
  const target = await page
    .locator(".pl-simple-arrangement-heading select option")
    .nth(3)
    .getAttribute("value");
  await page.getByLabel("Add services on").selectOption(target!);
  await page
    .getByRole("region", { name: "Transport", exact: true })
    .getByRole("button", { name: "Add transport", exact: true })
    .click();
  const picker = page.getByRole("dialog", {
    name: "Add a service",
    exact: true,
  });
  await expect(picker).toContainText("Day 4");
  await picker
    .getByRole("button", { name: /^Add service:/ })
    .first()
    .click();
  const added = await page.evaluate((key) => {
    const p = JSON.parse(localStorage.getItem(key)!).find(
      (p: { id: string }) =>
        p.id === new URL(location.href).searchParams.get("proposal"),
    );
    return p.days[3].services.at(-1);
  }, key);
  await page
    .getByRole("button", {
      name: `Remove arrangement: ${added.title}`,
      exact: true,
    })
    .last()
    .click();
  await page
    .getByRole("dialog", { name: "Remove this arrangement?" })
    .getByRole("button", { name: "Remove arrangement", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Preview itinerary", exact: true })
    .click();
  await expect(
    page
      .locator(".reference-day")
      .filter({ hasText: "A relaxed day beside the sea" }),
  ).toHaveCount(1);
  await nav(page, "Costing");
  await page
    .getByLabel("I reviewed the saved rates, dates, party and terms")
    .check();
  await page.getByRole("button", { name: "Save pricing & terms" }).click();
  await nav(page, "Overview");
  await expect(
    page.getByRole("button", { name: "Create version", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Create version", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Customer version 1", exact: true }),
  ).toBeVisible();
  const version = page.getByRole("dialog", {
    name: "Customer version 1",
    exact: true,
  });
  await version
    .getByRole("button", { name: "Publish customer link", exact: true })
    .click();
  const link = await version
    .getByRole("link", { name: "Open published customer link" })
    .getAttribute("href");
  const response = await page.request.get(link!);
  expect(response.ok()).toBe(true);
  expect(errors).toEqual([]);
});

test("Simple shares Advanced's day timeline and cover design", async ({
  page,
}) => {
  await populatedSimple(page);
  const readDesign = async () => {
    await expect(page.locator(".pf-day")).toHaveCount(7);
    return page.locator(".pf-day").evaluateAll((days) =>
      days.slice(0, 2).map((day) => {
        const read = (selector: string, properties: string[]) => {
          const style = getComputedStyle(day.querySelector(selector)!);
          return Object.fromEntries(
            properties.map((property) => [
              property,
              style.getPropertyValue(property),
            ]),
          );
        };
        return {
          marker: read(".pf-day-marker", [
            "width",
            "height",
            "border-radius",
            "background-color",
            "color",
          ]),
          banner: day.querySelector(".pk-day-banner")
            ? read(".pk-day-banner", [
                "border-radius",
                "padding-top",
                "border-color",
              ])
            : null,
          title: read(".pk-day-title", [
            "font-family",
            "font-size",
            "font-weight",
            "line-height",
          ]),
          timeline: getComputedStyle(day, "::before").borderLeft,
        };
      }),
    );
  };
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    const simple = await readDesign();
    await page.evaluate((key) => {
      const records = JSON.parse(localStorage.getItem(key)!);
      records.find(
        (p: { id: string }) =>
          p.id === new URL(location.href).searchParams.get("proposal"),
      ).editMode = "Advanced";
      localStorage.setItem(key, JSON.stringify(records));
    }, key);
    await page.reload();
    await expect(page.locator(".pl-simple-itinerary")).toHaveCount(0);
    expect(await readDesign()).toEqual(simple);
    await expect(
      page.getByText("Workspace sample vendor contracts and rates", {
        exact: false,
      }),
    ).toHaveCount(0);
    await page.evaluate((key) => {
      const records = JSON.parse(localStorage.getItem(key)!);
      records.find(
        (p: { id: string }) =>
          p.id === new URL(location.href).searchParams.get("proposal"),
      ).editMode = "Simple";
      localStorage.setItem(key, JSON.stringify(records));
    }, key);
    await page.reload();
  }
});

test("Simple remains readable at desktop, tablet and phone widths and exposes keyboard labels", async ({
  page,
}) => {
  await populatedSimple(page);
  for (const width of [1440, 768, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    const itinerary = page.locator(".pl-simple-itinerary");
    await itinerary.locator(".pf-day").first().scrollIntoViewIfNeeded();
    expect(
      await itinerary.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.screenshot({
      path: `design/qa/l-simple-${width}.png`,
      fullPage: true,
    });
    await page
      .getByRole("region", { name: "Simple itinerary arrangements" })
      .scrollIntoViewIfNeeded();
    await page.screenshot({
      path: `design/qa/l-simple-arrangements-${width}.png`,
      fullPage: true,
    });
  }
  const a11y = await new AxeBuilder({ page })
    .include(".pl-simple-itinerary")
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  expect(a11y.violations).toEqual([]);
});
