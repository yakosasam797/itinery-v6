import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version G retired; maps to J since 5308be66");

const openDraft = (page: Page) =>
  page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();

test.beforeEach(async ({ page }) => {
  await page.goto("/proposal.html?version=g");
  await expect(
    page.getByRole("button", { name: "Continue latest draft", exact: true }),
  ).toBeVisible();
});

test("G aligns populated and empty service areas with the day and keeps F available", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1849, height: 1000 });
  await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("parya.proposals.v1")!);
    const services = records[0].days[0].services;
    records[0].days[0].services = [
      ...services,
      ...services.map((service: object) => ({
        ...service,
        id: crypto.randomUUID(),
      })),
    ];
    records[0].days[1].services = [];
    localStorage.setItem("parya.proposals.v1", JSON.stringify(records));
  });
  await page.reload();
  await openDraft(page);
  const days = page.locator(".pf-day");
  for (const day of [days.first(), days.nth(1)]) {
    const info = (await day.locator(".pg-day-info").boundingBox())!;
    const add = (await day.locator(".pf-add-service").boundingBox())!;
    expect(Math.abs(info.y - add.y)).toBeLessThanOrEqual(4);
    expect(add.x).toBeGreaterThan(info.x + info.width);
  }
  const first = (await days
    .first()
    .locator(".pf-service-tile")
    .first()
    .boundingBox())!;
  const add = (await days.first().locator(".pf-add-service").boundingBox())!;
  expect(first.y).toBe(add.y);
  await expect(days.nth(1).locator(".pf-day-bottom")).toHaveCount(0);
  await expect(days.nth(1)).toContainText("No services yet");
  await days
    .first()
    .getByRole("button", { name: "Show all services", exact: true })
    .click();
  await expect(days.first().locator(".pf-vendor-service")).toHaveCount(6);
  await page.screenshot({ path: "artifacts/proposal-g-six-services.png" });
  await page
    .getByRole("button", { name: "Version F Query proposal", exact: true })
    .click();
  await expect(page.locator(".pg-shell")).toHaveCount(0);
  await expect(page.locator(".pf-proposal-heading")).toContainText(
    "A little closer to paradise",
  );
  await expect(page.locator(".pf-vendor-service")).toHaveCount(6);
  await page
    .getByRole("button", { name: "Version G Balanced itinerary", exact: true })
    .click();
  await expect(page.locator(".pg-shell")).toBeVisible();
  await expect(page.locator(".pf-vendor-service")).toHaveCount(6);
});

test("G adds to an empty day in place, edits the service, and opens client preview", async ({
  page,
}) => {
  await page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("parya.proposals.v1")!);
    records[0].days[1].services = [];
    localStorage.setItem("parya.proposals.v1", JSON.stringify(records));
  });
  await page.reload();
  await openDraft(page);
  const day = page.locator(".pf-day").nth(1);
  await day
    .getByRole("button", { name: "Add service to day 2", exact: true })
    .click();
  const picker = page.getByRole("dialog", {
    name: "Add a service",
    exact: true,
  });
  await picker.getByRole("button", { name: /Stay Hotels/ }).click();
  await picker
    .getByRole("button", {
      name: "Add service: Alaya Resort Ubud",
      exact: true,
    })
    .click();
  await expect(day.locator(".pf-service-tile")).toHaveCount(1);
  await expect(day.locator(".pf-vendor-service")).toHaveCount(1);
  await expect(day.locator(".pg-empty-day-hint")).toHaveCount(0);
  await day
    .getByRole("button", {
      name: "Edit details for Alaya Resort Ubud",
      exact: true,
    })
    .click();
  const editor = page.getByRole("dialog", {
    name: "Edit service",
    exact: true,
  });
  await editor.getByLabel("Service title").fill("A peaceful stay in Ubud");
  await editor
    .getByRole("button", { name: "Save service", exact: true })
    .click();
  await expect(day.locator(".pf-service-tile")).toContainText(
    "A peaceful stay in Ubud",
  );
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Client preview", exact: true }),
  ).toContainText("A peaceful stay in Ubud");
});

test("G wraps dense service rows and keeps mobile controls, cards, and totals inside the viewport", async ({
  page,
}) => {
  await openDraft(page);
  const day = page.locator(".pf-day").first();
  await day
    .getByRole("button", { name: "Show all services", exact: true })
    .click();
  for (const width of [1440, 1280, 820, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    const fits = await page.evaluate(() => {
      const selectors = [
        ".pf-itinerary",
        ".pg-day-overview",
        ".pf-service-strip",
        ".pf-vendor-list",
        ".pf-vendor-service",
      ];
      return (
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight &&
        selectors.every((selector) =>
          [...document.querySelectorAll(selector)].every(
            (el) => el.scrollWidth <= el.clientWidth,
          ),
        )
      );
    });
    expect(fits, `layout fits at ${width}px`).toBe(true);
    const footer = (await page.locator(".pf-workspace-footer").boundingBox())!;
    expect(footer.y + footer.height).toBeLessThanOrEqual(844);
    await page.screenshot({ path: `artifacts/proposal-g-${width}.png` });
  }
  const scan = await new AxeBuilder({ page }).analyze();
  expect(
    scan.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
