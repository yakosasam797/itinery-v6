import { test, expect, type Page, type Locator } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const storageKey = "parya.proposals.h.v1";
const editButton = (page: Page) =>
  page.getByRole("button", { name: "Edit route and dates", exact: true });
const dialog = (page: Page) =>
  page.getByRole("dialog", { name: "Route and dates", exact: true });
const record = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!)[0], storageKey);

async function open(page: Page) {
  await page.goto("/proposal.html?version=k&section=Itinerary");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await editButton(page).click();
  await expect(dialog(page)).toBeVisible();
}

async function city(page: Page, modal: Locator, label: string, value: string) {
  await modal.getByLabel(label, { exact: false }).first().click();
  await page
    .getByRole("combobox", {
      name: `Search cities for ${label.toLowerCase()}`,
      exact: true,
    })
    .fill(value);
  await page.getByRole("option", { name: value, exact: true }).click();
}

test("K edits the complete route in a modal and saves without leaving the itinerary", async ({
  page,
}) => {
  await open(page);
  const modal = dialog(page);
  const initial = await record(page);
  const url = page.url();
  await expect(page.locator(".pf-day")).toHaveCount(initial.days.length);
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await city(page, modal, "Start city", "Delhi");
  await city(page, modal, "Stop 1 city", "Srinagar");
  await modal
    .getByRole("spinbutton", { name: "Nights at stop 1", exact: true })
    .fill("2");
  await city(page, modal, "Stop 2 city", "Gulmarg");
  await modal
    .getByRole("spinbutton", { name: "Nights at stop 2", exact: true })
    .fill("2");
  await modal.getByRole("button", { name: "Add a stop", exact: true }).click();
  await city(page, modal, "Stop 3 city", "Pahalgam");
  await modal
    .getByRole("button", { name: "More nights at stop 3", exact: true })
    .click();
  await modal
    .getByRole("button", { name: "Move stop 3 earlier", exact: true })
    .click();
  await expect(modal.getByLabel("Stop 2 city", { exact: false })).toContainText(
    "Pahalgam",
  );
  await modal
    .getByRole("button", { name: "Move stop 2 later", exact: true })
    .click();
  await city(page, modal, "End city", "Srinagar");
  await modal.getByLabel("Departure date", { exact: true }).fill("2027-01-10");
  await expect(modal.locator(".pr-duration")).toContainText("5 nights, 6 days");
  expect(await record(page)).toEqual(initial);
  expect(page.url()).toBe(url);
  await modal.getByRole("button", { name: "Save route", exact: true }).click();
  await expect(modal).toHaveCount(0);
  await expect(editButton(page)).toBeFocused();
  expect(page.url()).toBe(url);
  const saved = await record(page);
  expect(saved.start).toBe("2027-01-10");
  expect(saved.route.startCity).toBe("Delhi");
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
  await page.reload();
  await expect(
    page.getByRole("region", { name: "Trip route", exact: true }),
  ).toContainText("Pahalgam");
  await expect(page.locator(".pf-day")).toHaveCount(6);
});

test("K stages changes until Save and discards them through Cancel, close or Escape", async ({
  page,
}) => {
  await open(page);
  const initial = await record(page);
  for (const action of ["Cancel", "Close Route and dates", "Escape"]) {
    const modal = dialog(page);
    await modal
      .getByLabel("Departure date", { exact: true })
      .fill("2027-02-10");
    await modal
      .getByRole("button", { name: "Add a stop", exact: true })
      .click();
    await modal
      .getByRole("button", { name: "Save route", exact: true })
      .click();
    await expect(modal.getByRole("alert")).toContainText("Choose a city");
    await expect(modal).toBeVisible();
    if (action === "Escape") await page.keyboard.press("Escape");
    else await modal.getByRole("button", { name: action, exact: true }).click();
    await expect(modal).toHaveCount(0);
    await expect(editButton(page)).toBeFocused();
    expect(await record(page)).toEqual(initial);
    await editButton(page).click();
    await expect(
      dialog(page).getByLabel("Departure date", { exact: true }),
    ).toHaveValue(initial.start);
  }
});

test("K modal keeps long routes scrollable and actions visible on desktop and phones", async ({
  page,
}) => {
  await open(page);
  const modal = dialog(page);
  for (let i = 0; i < 8; i++) {
    await modal
      .getByRole("button", { name: "Add a stop", exact: true })
      .click();
  }
  for (const viewport of [
    { width: 1440, height: 900 },
    { width: 768, height: 900 },
    { width: 390, height: 844 },
    { width: 320, height: 568 },
  ]) {
    await page.setViewportSize(viewport);
    expect(
      await modal.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(2);
    expect(
      await modal
        .locator("form")
        .evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(2);
    await expect(
      modal.getByRole("button", { name: "Save route", exact: true }),
    ).toBeInViewport();
    await expect(
      modal.getByRole("button", { name: "Close Route and dates", exact: true }),
    ).toBeInViewport();
    await modal
      .getByLabel("End city", { exact: false })
      .first()
      .scrollIntoViewIfNeeded();
    await expect(
      modal.getByLabel("End city", { exact: false }).first(),
    ).toBeInViewport();
  }
  await modal.screenshot({ path: "artifacts/k-route-modal-mobile.png" });
  const scan = await new AxeBuilder({ page })
    .include(".pr-route-dialog")
    .analyze();
  expect(
    scan.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await modal.screenshot({ path: "artifacts/k-route-modal-desktop.png" });
});
