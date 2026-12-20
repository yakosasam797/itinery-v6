import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version E retired; maps to J since 5308be66");

test.beforeEach(async ({ page }) => {
  await page.goto("/proposal.html?version=e");
});
const sample = async (page: Page) => {
  await page.getByRole("button", { name: /Continue editing/ }).click();
};
const fits = async (page: Page) => {
  expect(
    await page.evaluate(
      () =>
        document.documentElement.scrollWidth <= innerWidth &&
        document.documentElement.scrollHeight <= innerHeight,
    ),
  ).toBe(true);
};
const visibleFooter = async (page: Page, selector: string) => {
  const rect = await page.locator(selector).boundingBox();
  expect(rect).not.toBeNull();
  expect(rect!.y).toBeGreaterThan(0);
  expect(rect!.y + rect!.height).toBeLessThanOrEqual(
    page.viewportSize()!.height + 1,
  );
};
const accessible = async (page: Page) => {
  const results = await new AxeBuilder({ page }).analyze();
  expect(
    results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
};

test("E uses the light reference sidebar and a viewport setup with fixed guide and actions", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 800 });
  const sidebar = page.getByRole("complementary", {
    name: "Application sidebar",
  });
  await expect(sidebar).toHaveAttribute("data-collapsed", "false");
  await expect(
    sidebar.getByRole("button", { name: /Search workspace/ }),
  ).toBeVisible();
  expect(
    await sidebar.evaluate((el) => getComputedStyle(el).backgroundColor),
  ).not.toBe("rgb(62, 69, 80)");
  await sample(page);
  await page
    .getByRole("navigation", { name: "Proposal stages" })
    .getByRole("button", { name: /Setup/ })
    .click();
  await visibleFooter(page, ".pd-setup-page > .pd-form-footer");
  const guideBefore = await page.locator(".pd-setup-aside").boundingBox();
  const footerBefore = await page
    .locator(".pd-setup-page > .pd-form-footer")
    .boundingBox();
  await page.locator(".pd-setup-fields").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  expect(
    await page.locator(".pd-setup-fields").evaluate((el) => el.scrollTop),
  ).toBeGreaterThan(0);
  expect(
    await page
      .locator(".pd-setup-fields")
      .evaluate((el) => getComputedStyle(el).scrollbarWidth),
  ).toBe("none");
  expect(await page.locator(".pd-setup-aside").boundingBox()).toEqual(
    guideBefore,
  );
  expect(
    await page.locator(".pd-setup-page > .pd-form-footer").boundingBox(),
  ).toEqual(footerBefore);
  await fits(page);
  await accessible(page);
  await page.screenshot({ path: "artifacts/proposal-e-setup.png" });
  await page
    .getByRole("button", { name: "Save trip details", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Build the journey" }),
  ).toBeVisible();
});

test("E picks a service type in a modal and retains the full inspector and image layouts", async ({
  page,
}) => {
  await sample(page);
  await expect(
    page.getByRole("group", { name: "Itinerary detail level" }),
  ).toHaveCount(0);
  await visibleFooter(page, ".pd-builder-footer");
  const circle = page.locator(".pd-node-circle").first();
  expect(await circle.evaluate((el) => getComputedStyle(el).borderRadius)).toBe(
    "12px",
  );
  await page
    .getByRole("button", { name: "Add service to day 2", exact: true })
    .click();
  const dialog = page.getByRole("dialog", {
    name: "Add a service",
    exact: true,
  });
  await expect(dialog).toBeVisible();
  await expect(
    dialog.getByRole("heading", { name: "What are you adding?" }),
  ).toBeVisible();
  await dialog.getByRole("button", { name: /Stay Hotels/ }).click();
  await dialog
    .getByRole("combobox", { name: "Budget", exact: true })
    .selectOption("Premium");
  await accessible(page);
  await page.screenshot({ path: "artifacts/proposal-e-add-service.png" });
  await dialog
    .getByRole("button", {
      name: "Add service: Alaya Resort Ubud",
      exact: true,
    })
    .click();
  const inspector = page.getByRole("complementary", {
    name: "Service details",
    exact: true,
  });
  await expect(inspector.getByLabel("Service title")).toHaveValue(
    "Alaya Resort Ubud",
  );
  await inspector
    .getByLabel("Internal operations note")
    .fill("PRIVATE vendor note");
  await inspector
    .getByRole("button", { name: "Full image", exact: true })
    .click();
  await expect(
    inspector.getByRole("button", { name: "Change service image" }),
  ).toBeVisible();
  await inspector.getByRole("button", { name: "Change service image" }).click();
  await page
    .getByRole("button", { name: "Use Coastal sunset", exact: true })
    .click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    inspector.getByRole("button", { name: "Full image", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await visibleFooter(page, ".pd-builder-footer");
  await fits(page);
  await page.locator(".pd-inspector").evaluate((el) => {
    el.scrollTop = 0;
  });
  await page.screenshot({ path: "artifacts/proposal-e-inspector.png" });
});

test("E custom visa creation stays in a modal and works without a trip", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Create proposal for Riya Kapoor" })
    .click();
  await page
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await page.getByRole("button", { name: "Add service", exact: true }).click();
  const dialog = page.getByRole("dialog", {
    name: "Add a service",
    exact: true,
  });
  await dialog
    .getByRole("button", { name: "Custom service", exact: true })
    .click();
  await dialog.getByLabel("Service title").fill("UAE tourist visa");
  await dialog.getByLabel("Vendor / supplier").fill("Visa partner");
  await dialog.getByLabel("Client price (INR)").fill("8500");
  await dialog
    .getByLabel("Client description")
    .fill(
      "30-day single entry. Processing time and documents to be confirmed.",
    );
  await dialog
    .getByRole("button", { name: "Add visa service", exact: true })
    .click();
  await expect(dialog).not.toBeVisible();
  await expect(page.getByLabel("Service title")).toHaveValue(
    "UAE tourist visa",
  );
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  await expect(page.locator(".pe-mobile-decision-bar")).toContainText("8,500");
  await expect(page.locator(".pe-travel-document")).toContainText(
    "UAE tourist visa",
  );
});

test("E customer view is mobile first with persistent review, terms, and acceptance", async ({
  page,
}) => {
  await sample(page);
  await page.getByRole("button", { name: /Edit Airport to Ubud/ }).click();
  await page
    .getByLabel("Internal operations note")
    .fill("PRIVATE supplier arrangement");
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  expect(
    (await page.locator(".pd-client-page").boundingBox())!.width,
  ).toBeLessThanOrEqual(440);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".pe-travel-document")).not.toContainText(
    "PRIVATE",
  );
  await expect(
    page.getByRole("button", { name: "Review & accept", exact: true }),
  ).toBeVisible();
  await visibleFooter(page, ".pe-mobile-decision-bar");
  await accessible(page);
  await page.screenshot({
    path: "artifacts/proposal-e-client-mobile.png",
    fullPage: true,
  });
  await page.getByRole("link", { name: /Day 4/ }).click();
  await expect(
    page.getByRole("button", { name: "Review & accept", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Review & accept", exact: true })
    .click();
  const dialog = page.getByRole("dialog", { name: "Accept this proposal?" });
  await dialog
    .getByText("Review payment & cancellation terms", { exact: true })
    .click();
  await expect(dialog).toContainText("30% deposit");
  await dialog.getByLabel("Your full name").fill("Aarav Shah");
  await dialog.getByRole("checkbox").check();
  await dialog
    .getByRole("button", { name: "Confirm acceptance", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Proposal accepted", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".pe-mobile-decision-bar")).toContainText(
    "Accepted",
  );
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
});

test("E short and phone viewports keep actions visible while content scrolls independently", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 640 });
  await sample(page);
  await visibleFooter(page, ".pd-builder-footer");
  await fits(page);
  const footer = await page.locator(".pd-builder-footer").boundingBox();
  await page.locator(".pd-timeline").evaluate((el) => {
    el.scrollTop = el.scrollHeight;
  });
  expect(await page.locator(".pd-builder-footer").boundingBox()).toEqual(
    footer,
  );
  await page
    .getByRole("navigation", { name: "Proposal stages" })
    .getByRole("button", { name: /Setup/ })
    .click();
  await visibleFooter(page, ".pd-setup-page > .pd-form-footer");
  await page.setViewportSize({ width: 390, height: 720 });
  await visibleFooter(page, ".pd-setup-page > .pd-form-footer");
  await fits(page);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("button", { name: /Edit Airport to Ubud/ }).click();
  await expect(page.getByLabel("Service title")).toBeVisible();
  await visibleFooter(page, ".pd-builder-footer");
  await page
    .getByRole("button", { name: "Back to itinerary", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Add service to day 1", exact: true })
    .click();
  await accessible(page);
  const rect = (await page.getByRole("dialog").boundingBox())!;
  expect(rect.y).toBeGreaterThanOrEqual(0);
  expect(rect.y + rect.height).toBeLessThanOrEqual(720);
  await page.screenshot({ path: "artifacts/proposal-e-picker-mobile.png" });
  await page
    .getByRole("button", { name: "Close service picker", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Continue to pricing", exact: true })
    .click();
  await visibleFooter(page, ".pd-pricing > .pd-form-footer");
  await fits(page);
  await page.getByLabel("Package price (INR)").fill("95000");
  await page
    .getByRole("button", { name: "Save & preview", exact: true })
    .click();
  await expect(page.locator(".pd-review-stage")).toBeVisible();
});
