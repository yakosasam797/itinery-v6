import { test, expect, type Page, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version I retired; maps to J since 5308be66");
const key = "parya.proposals.h.v1";
const record = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!)[0], key);
async function open(page: Page) {
  await page.goto("/proposal.html?version=i&section=Itinerary");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await nav(page, "Itinerary");
}
async function nav(page: Page, name: string) {
  await page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", {
      name: name === "Itinerary" ? /^Itinerary/ : name,
      exact: name !== "Itinerary",
    })
    .click();
}
async function city(page: Page, editor: Locator, label: string, value: string) {
  await editor.getByLabel(label, { exact: false }).first().click();
  await page
    .getByRole("combobox", {
      name: `Search cities for ${label.toLowerCase()}`,
      exact: true,
    })
    .fill(value);
  await page.getByRole("option", { name: value, exact: true }).click();
}

test("I starts with a compact route and saves cities, night counts and dates without losing services", async ({
  page,
}) => {
  await open(page);
  const initial = await record(page);
  await expect(page.locator(".pf-builder-heading")).toHaveCount(0);
  await expect(
    page.getByRole("heading", { name: "Build the journey", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Trip details", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Trip route", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Edit route and dates", exact: true })
    .click();
  const editor = page.getByRole("region", {
    name: "Edit trip route",
    exact: true,
  });
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await city(page, editor, "Start city", "Delhi");
  await city(page, editor, "Stop 1 city", "Srinagar");
  await editor
    .getByRole("spinbutton", { name: "Nights at stop 1", exact: true })
    .fill("2");
  await city(page, editor, "Stop 2 city", "Gulmarg");
  await editor
    .getByRole("spinbutton", { name: "Nights at stop 2", exact: true })
    .fill("2");
  await editor.getByRole("button", { name: "Add a stop", exact: true }).click();
  await city(page, editor, "Stop 3 city", "Pahalgam");
  await editor
    .getByRole("button", { name: "More nights at stop 3", exact: true })
    .click();
  await city(page, editor, "End city", "Srinagar");
  await editor.getByLabel("Departure date", { exact: true }).fill("2027-01-10");
  await expect(editor.locator(".pr-duration")).toContainText(
    "5 nights, 6 days",
  );
  await editor
    .getByRole("button", { name: "Move stop 3 earlier", exact: true })
    .click();
  await expect(
    editor.getByLabel("Stop 2 city", { exact: false }),
  ).toContainText("Pahalgam");
  await editor
    .getByRole("button", { name: "Move stop 2 later", exact: true })
    .click();
  expect((await record(page)).days).toEqual(initial.days);
  await editor.getByRole("button", { name: "Save route", exact: true }).click();
  await expect(editor).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Edit route and dates", exact: true }),
  ).toBeFocused();
  const saved = await record(page);
  expect(saved.days.map((d: any) => d.location)).toEqual([
    "Srinagar",
    "Srinagar",
    "Gulmarg",
    "Gulmarg",
    "Pahalgam",
    "Srinagar",
  ]);
  expect(
    saved.days.slice(0, initial.days.length).map((d: any) => d.services),
  ).toEqual(initial.days.map((d: any) => d.services));
  expect(saved.operations.ratesReviewed).toBe(false);
  expect(saved.start).toBe("2027-01-10");
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Trip route", exact: true }),
  ).toContainText("Pahalgam");
  await expect(page.locator(".pf-day")).toHaveCount(6);
  await page
    .getByRole("button", { name: "Edit route and dates", exact: true })
    .click();
  await editor
    .getByRole("spinbutton", { name: "Nights at stop 1", exact: true })
    .fill("0");
  await editor
    .getByRole("spinbutton", { name: "Nights at stop 2", exact: true })
    .fill("0");
  await editor
    .getByRole("spinbutton", { name: "Nights at stop 3", exact: true })
    .fill("0");
  await editor.getByRole("button", { name: "Save route", exact: true }).click();
  await expect(editor.getByRole("alert")).toContainText("have content");
  await nav(page, "Overview");
  const guard = page.getByRole("dialog", {
    name: "Leave unsaved route changes?",
    exact: true,
  });
  await guard
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(editor).toBeVisible();
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await record(page)).route).toEqual(saved.route);
});

test("I edits title, description, cover and saved activities in one staged day popup", async ({
  page,
}) => {
  await open(page);
  const initial = await record(page);
  const first = page.locator(".pf-day").first();
  await first
    .getByRole("button", { name: "Add a cover photo", exact: true })
    .click();
  let modal = page.getByRole("dialog", { name: "Edit day 1", exact: true });
  await modal
    .getByLabel("Day title", { exact: true })
    .fill("A morning in the old city");
  await modal
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Walk through the lanes before a relaxed afternoon.");
  await modal
    .getByRole("button", { name: "Use Coastal sunset", exact: true })
    .click();
  await modal
    .getByRole("button", { name: "From saved activities", exact: true })
    .click();
  await modal
    .getByRole("searchbox", { name: "Search saved activities", exact: true })
    .fill("Ubud village walking tour");
  await modal
    .getByRole("checkbox", { name: /Ubud village walking tour/ })
    .check();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  expect((await record(page)).days).toEqual(initial.days);
  await modal.getByRole("button", { name: "Cancel", exact: true }).click();
  expect((await record(page)).days).toEqual(initial.days);
  await first.getByRole("button", { name: "Edit day", exact: true }).click();
  modal = page.getByRole("dialog", { name: "Edit day 1", exact: true });
  await expect(modal.getByLabel("Day title", { exact: true })).toHaveValue(
    initial.days[0].title,
  );
  await modal
    .getByLabel("Day title", { exact: true })
    .fill("A morning in the old city");
  await modal
    .getByRole("textbox", { name: "Description", exact: true })
    .fill("Walk through the lanes before a relaxed afternoon.");
  await modal.locator(".pc-cover summary").click();
  await modal
    .getByRole("button", { name: "Use Coastal sunset", exact: true })
    .click();
  await modal
    .getByRole("button", { name: "From saved activities", exact: true })
    .click();
  await modal
    .getByRole("searchbox", { name: "Search saved activities", exact: true })
    .fill("Ubud village walking tour");
  await modal
    .getByRole("checkbox", { name: /Ubud village walking tour/ })
    .check();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await modal.screenshot({ path: "artifacts/day-editor-desktop.png" });
  await modal.getByRole("button", { name: "Save day", exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(
    first.getByRole("heading", {
      name: "A morning in the old city",
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    first.getByRole("img", { name: "Cover photo for day 1", exact: true }),
  ).toHaveAttribute("src", /coast.jpg$/);
  await expect(first).toContainText("Walk through the lanes");
  const saved = await record(page);
  const activity = saved.days[0].services.find(
    (s: any) => s.title === "Ubud village walking tour",
  );
  expect(activity.price).toBe(1800);
  expect(activity.id).not.toMatch(/^catalog-/);
  expect(saved.operations.rates[activity.id]).toBe("Priced");
  expect(saved.days[0].services).toHaveLength(
    initial.days[0].services.length + 1,
  );
  await page.reload();
  await nav(page, "Costing");
  await expect(
    page.getByRole("heading", { name: "Costing", exact: true }),
  ).toHaveCount(0);
  const custom = page.getByRole("button", {
    name: "Add custom cost",
    exact: true,
  });
  await expect(
    page
      .locator(".pi-service-table-head")
      .getByRole("button", { name: "Add custom cost", exact: true }),
  ).toBeVisible();
  await expect(
    page
      .getByRole("navigation", { name: "Proposal sections" })
      .getByRole("button", { name: "Add custom cost", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("tab", { name: /^Activities/ }).click();
  await expect(page.getByRole("tabpanel")).toContainText(
    "Ubud village walking tour",
  );
  await custom.click();
  await expect(page.getByLabel("Cost name", { exact: true })).toBeVisible();
});

test("I route editor and unified day popup fit phones and remain accessible", async ({
  page,
}) => {
  await open(page);
  await page
    .getByRole("button", { name: "Edit route and dates", exact: true })
    .click();
  const editor = page.getByRole("region", {
    name: "Edit trip route",
    exact: true,
  });
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await editor.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(2);
    await expect(
      editor.getByRole("button", { name: "Save route", exact: true }),
    ).toBeInViewport();
  }
  await editor.screenshot({ path: "artifacts/route-editor-mobile.png" });
  const routeScan = await new AxeBuilder({ page })
    .include(".pr-editor")
    .analyze();
  expect(
    routeScan.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
  await editor.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .locator(".pf-day")
    .first()
    .getByRole("button", { name: "Edit day", exact: true })
    .click();
  const modal = page.getByRole("dialog", { name: "Edit day 1", exact: true });
  await modal
    .getByRole("button", { name: "From saved activities", exact: true })
    .click();
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await modal.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(2);
    await expect(
      modal.getByRole("button", { name: "Save day", exact: true }),
    ).toBeInViewport();
  }
  await modal.screenshot({ path: "artifacts/day-editor-mobile.png" });
  const scan = await new AxeBuilder({ page })
    .include('[role="dialog"]')
    .analyze();
  expect(
    scan.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
});
