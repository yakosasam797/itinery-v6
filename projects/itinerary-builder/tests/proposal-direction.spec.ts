import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version D retired; maps to J since 5308be66");

test.beforeEach(async ({ page }) => {
  await page.goto("/proposal.html?version=d");
});

test("D starts with queries and creates a simple trip, with dates and persistent images", async ({
  page,
}) => {
  await expect(
    page.getByRole("heading", { name: "Create proposal", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Create proposal for Aarav & Meera Shah" })
    .click();
  await expect(page.getByLabel("Client / lead traveler")).toHaveValue(
    "Aarav & Meera Shah",
  );
  await page.getByLabel("Return date").fill("2027-02-15");
  await page
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await expect(page.locator(".pd-day-row")).toHaveCount(2);
  await expect(
    page.getByRole("button", { name: "Simple", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.getByLabel("Place", { exact: true }).fill("Ubud");
  await page
    .getByRole("button", { name: "Change image", exact: false })
    .click();
  await page
    .getByRole("button", { name: "Use Temple visit", exact: true })
    .click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await page.getByRole("button", { name: "Add service to day 1" }).click();
  const inventory = page.getByRole("dialog", { name: "Add a vendor service" });
  await inventory.getByLabel("Service type filter").selectOption("Transfer");
  await inventory
    .getByRole("button", {
      name: "Add service: Private airport welcome",
      exact: true,
    })
    .click();
  await page
    .getByLabel("Internal operations note")
    .fill("PRIVATE airport arrangement");
  await page.getByRole("button", { name: "Save service", exact: true }).click();
  await page.getByRole("button", { name: "Simple", exact: true }).click();
  await expect(
    page.locator(".pd-simple-day").first().locator("img"),
  ).toHaveAttribute("src", /temple.jpg/);
  await page.reload();
  await page
    .getByRole("button", { name: "Continue editing", exact: false })
    .click();
  await expect(
    page.getByRole("button", { name: "Simple", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.locator(".pd-simple-day").first().locator("img"),
  ).toHaveAttribute("src", /temple.jpg/);
  await expect(
    page.locator(".pd-simple-day").nth(1).locator("img"),
  ).toHaveCount(0);
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Edit Private airport welcome/ }),
  ).toBeVisible();
});

test("D advanced preview keeps private data out and records client acceptance", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Continue editing", exact: false })
    .click();
  await page
    .getByRole("button", { name: /Edit Airport to Ubud, at your pace/ })
    .click();
  await page
    .getByLabel("Internal operations note")
    .fill("PRIVATE vendor negotiation 98765");
  await page.getByLabel("Internal cost (INR)").fill("1987");
  await page.getByRole("button", { name: "Save service", exact: true }).click();
  await page.getByRole("button", { name: "Full image", exact: true }).click();
  await page
    .getByRole("button", { name: "Add service image", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Use Coastal sunset", exact: true })
    .click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  await expect(page.locator(".pd-client-page")).toBeVisible();
  await expect(page.locator(".pd-customer")).not.toContainText("PRIVATE");
  await expect(page.locator(".pd-customer")).not.toContainText("1,987");
  await expect(
    page
      .locator(".pd-customer-service.layout-full-image")
      .first()
      .locator("img"),
  ).toHaveAttribute("src", /coast.jpg/);
  await page
    .getByRole("button", { name: "Accept proposal", exact: true })
    .click();
  const response = page.getByRole("dialog");
  await response.getByLabel("Your full name").fill("Aarav Shah");
  await response.getByRole("checkbox").check();
  await response.getByRole("button", { name: "Confirm acceptance" }).click();
  await expect(
    page.getByText("Proposal accepted", { exact: true }),
  ).toBeVisible();
  await page.reload();
  await page
    .getByRole("button", { name: "Continue editing", exact: false })
    .click();
  await expect(page.locator(".pd-proposal-ident .pd-status")).toHaveText(
    "Accepted",
  );
});

test("D supports a standalone visa and client decline without a trip itinerary", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Create proposal for Riya Kapoor" })
    .click();
  await expect(page.getByLabel("Return date")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await expect(page.locator(".pd-day-row")).toHaveCount(1);
  await page.getByRole("button", { name: "Add service", exact: true }).click();
  await page.getByRole("button", { name: "Add custom visa service" }).click();
  await page.getByLabel("Service title").fill("UAE tourist visa");
  await page
    .getByLabel("Client description")
    .fill(
      "30-day single-entry visa. Estimated processing: five business days. Passport copy and photo required.",
    );
  await page.getByLabel("Vendor / supplier").fill("Local visa partner");
  await page.getByLabel("Client price (INR)").fill("8500");
  await page.getByRole("button", { name: "Save service", exact: true }).click();
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  await expect(page.getByText("Visa proposal", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Decline proposal", exact: true })
    .click();
  await page.getByLabel("Your full name").fill("Riya Kapoor");
  await page
    .getByLabel("Reason / feedback (optional)")
    .fill("My dates changed.");
  await page.getByRole("checkbox").check();
  await page
    .getByRole("button", { name: "Confirm decline", exact: true })
    .click();
  await expect(
    page.getByText("Proposal declined", { exact: true }),
  ).toBeVisible();
});

test("D prevents incomplete client review and confirms destructive day changes", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Create new proposal", exact: true })
    .click();
  await page.getByLabel("Proposal title").fill("A new holiday");
  await page.getByLabel("Client / lead traveler").fill("Test traveler");
  await page.getByLabel("Destination / route").fill("Bali");
  await page.getByLabel("Return date").fill("2027-02-16");
  await page
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Add a place and image for every day",
  );
  await expect(page.getByRole("alert")).toContainText("Set the proposal price");
  await page
    .getByRole("navigation", { name: "Proposal stages" })
    .getByRole("button", { name: /Setup/ })
    .click();
  await page.getByLabel("Return date").fill("2027-02-14");
  await page
    .getByRole("button", { name: "Save trip details", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Shorten this itinerary?" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Keep existing dates", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Back to itinerary", exact: true })
    .click();
  await expect(page.locator(".pd-day-row")).toHaveCount(3);
});

test("D simple trips use a package price and render only the place and day image", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Create new proposal", exact: true })
    .click();
  await page.getByLabel("Proposal title").fill("One day in Ubud");
  await page.getByLabel("Client / lead traveler").fill("Priya Nair");
  await page.getByLabel("Destination / route").fill("Bali");
  await page
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await page.getByRole("button", { name: /Change image/ }).click();
  await page
    .getByRole("button", { name: "Use Temple visit", exact: true })
    .click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("button", { name: "Continue to pricing", exact: true })
    .click();
  await page.getByLabel("Package price (INR)").fill("24000");
  await page
    .getByRole("button", { name: "Save & preview", exact: true })
    .click();
  await page.getByRole("button", { name: /Change cover/ }).click();
  await page
    .getByRole("button", { name: "Use Bali destination cover", exact: true })
    .click();
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  await expect(page.locator(".pd-customer-strip")).toContainText("24,000");
  await expect(page.locator(".pd-customer-day-picture img")).toHaveAttribute(
    "src",
    /temple.jpg/,
  );
  await expect(page.locator(".pd-customer-service")).toHaveCount(0);
});

test("D desktop and mobile surfaces fit and have accessible controls", async ({
  page,
}) => {
  const critical = async () => {
    const result = await new AxeBuilder({ page }).analyze();
    expect(
      result.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      ),
    ).toEqual([]);
  };
  await critical();
  await page.screenshot({
    path: "artifacts/proposal-d-queries.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Continue editing", exact: false })
    .click();
  await critical();
  await page.screenshot({
    path: "artifacts/proposal-d-timeline.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  await critical();
  await page.screenshot({
    path: "artifacts/proposal-d-client.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page
    .getByRole("button", { name: "Back to workspace", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Proposal stages" })
    .getByRole("button", { name: /Itinerary/ })
    .click();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await critical();
  await page.screenshot({
    path: "artifacts/proposal-d-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Back to all queries" }).click();
  await page.getByRole("button", { name: "Create new proposal" }).click();
  await critical();
  await expect
    .poll(() =>
      page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
    )
    .toBe(true);
  await page.screenshot({
    path: "artifacts/proposal-d-setup-mobile.png",
    fullPage: true,
  });
});
