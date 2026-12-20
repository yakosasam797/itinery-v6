import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";

test.skip(true, "Versions A–C retired; the default proposal route opens J since 5308be66");

test.beforeEach(async ({ page }) => {
  await page.goto("/proposal.html");
});

test("simple workflow adds a service and persists across reload and editor modes", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Flight", exact: true }).click();
  await page
    .getByRole("button", {
      name: /Add service: Domestic flight.*economy/,
      exact: true,
    })
    .click();
  await page
    .getByRole("button", {
      name: /Edit Domestic flight.*economy/,
      exact: true,
    })
    .click();
  await page.getByLabel("Service title").fill("Flight to paradise");
  await page
    .getByLabel("Customer description")
    .fill("A comfortable morning flight.");
  await page.getByLabel("Customer price").fill("12500");
  await page.getByRole("button", { name: "Save service" }).click();
  await expect(
    page.getByRole("heading", { name: "Flight to paradise" }),
  ).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Flight to paradise" }),
  ).toBeVisible();
  await expect(page.getByText("Trip at a glance")).toBeVisible();
});

test("advanced data stays private in preview and customer exports", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Edit Airport to Ubud, at your pace",
      exact: true,
    })
    .click();
  await page
    .getByLabel("Internal note")
    .fill("PRIVATE supplier negotiation 98765");
  await page.getByLabel("Internal cost").fill("1987");
  await page.getByRole("button", { name: "Save service" }).click();
  await page
    .getByRole("button", { name: "Share proposal", exact: true })
    .click();
  const jsonDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export customer data" }).click();
  const data = await readFile((await (await jsonDownload).path())!, "utf8");
  expect(data).not.toContain("PRIVATE");
  expect(data).not.toContain("internalNote");
  expect(data).not.toContain('"cost"');
  const htmlDownload = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download customer page" }).click();
  const html = await readFile((await (await htmlDownload).path())!, "utf8");
  expect(html).not.toContain("PRIVATE");
  expect(html).not.toContain("Internal cost");
  expect(html).toContain("data:image/jpeg;base64,");
  await page.getByRole("button", { name: "Review preview" }).click();
  await expect(
    page.getByRole("heading", { name: "Your journey, day by day." }),
  ).toBeVisible();
  await expect(
    page.getByText("PRIVATE supplier negotiation 98765"),
  ).toHaveCount(0);
  await page.screenshot({
    path: "artifacts/proposal-customer.png",
    fullPage: true,
  });
});

test("day creation, editing, reordering, and deletion stay connected", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Add day", exact: true }).click();
  await page.getByRole("button", { name: "Edit day details" }).click();
  await page.getByLabel("Day title").fill("One more day in paradise");
  await page.getByLabel("Location", { exact: true }).fill("Seminyak");
  await page.getByRole("button", { name: "Done", exact: true }).click();
  await page.getByRole("button", { name: "Move day earlier" }).click();
  await expect(
    page.getByRole("heading", { name: "One more day in paradise" }),
  ).toBeVisible();
  await expect(page.locator(".ps-day-label")).toContainText("Day 5");
  await page.getByRole("button", { name: "Delete day", exact: true }).click();
  await page.getByRole("button", { name: "Delete day", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "One more day in paradise" }),
  ).toHaveCount(0);
});

test("optional services are excluded from the trip total", async ({ page }) => {
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await page.getByRole("button", { name: "Experience", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Add service: Ubud village walking tour",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", {
      name: "Edit Ubud village walking tour",
      exact: true,
    })
    .click();
  await page.getByLabel("Service title").fill("Optional spa ritual");
  await page.getByLabel("Customer price").fill("99999");
  await page.getByLabel("Optional experience").check();
  await page.getByRole("button", { name: "Save service" }).click();
  await expect(page.locator(".ps-inspector")).toContainText("₹85,700");
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.locator(".ps-customer-investment")).toContainText(
    "₹85,700",
  );
  await expect(
    page.getByText("Optional · ₹99,999", { exact: true }),
  ).toBeVisible();
});

test("blank proposal and reusable library work", async ({ page }) => {
  await page
    .getByRole("button", { name: "Proposal library", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Proposal title").fill("A week in Japan");
  await dialog.getByLabel("Prepared for").fill("The Rao family");
  await dialog.getByLabel("Destination", { exact: true }).fill("Kyoto, Japan");
  await dialog.getByRole("button", { name: "Create proposal" }).click();
  await page.getByRole("button", { name: "Continue to itinerary" }).click();
  await expect(
    page.getByText("A fresh day, full of possibilities."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Duplicate proposal" }).click();
  await expect(
    page.getByRole("heading", { name: "A week in Japan · copy" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Proposal library", exact: true })
    .click();
  await page.getByLabel("Search proposals").fill("Rao");
  await expect(page.locator(".ps-library-card")).toHaveCount(2);
});

test("mobile workspace and customer view fit without horizontal overflow", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    page.getByRole("heading", { name: "Make every day a good day." }),
  ).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "artifacts/proposal-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "artifacts/proposal-customer-mobile.png",
    fullPage: true,
  });
});

test("editor and preview have no serious accessibility findings", async ({
  page,
}) => {
  await page.screenshot({
    path: "artifacts/proposal-simple.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await page.screenshot({
    path: "artifacts/proposal-advanced.png",
    fullPage: true,
  });
  const editor = await new AxeBuilder({ page }).analyze();
  expect(
    editor.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  const preview = await new AxeBuilder({ page }).analyze();
  expect(
    preview.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
});

test("media uses direct upload and inventory drag-and-drop, with no URL fields", async ({
  page,
}) => {
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Edit Check in to Alaya Resort Ubud",
      exact: true,
    })
    .click();
  await expect(page.locator("input[type=url]")).toHaveCount(0);
  const image = page.getByRole("region", {
    name: "Service image",
    exact: true,
  });
  await image
    .getByLabel("Upload Service image")
    .setInputFiles("site/public/proposal-media/stay.jpg");
  await expect(image.locator(".ps-media-selected img")).toHaveAttribute(
    "src",
    /^data:image/,
  );
  await image
    .getByRole("button", { name: "Use Coastal sunset", exact: true })
    .dragTo(image.getByTestId("media-drop-image"));
  await expect(image.locator(".ps-media-selected img")).toHaveAttribute(
    "src",
    /coast.jpg$/,
  );
  await page
    .getByRole("region", { name: "Add a gallery image", exact: true })
    .getByRole("button", { name: "Use Temple visit", exact: true })
    .click();
  await page.getByLabel("Upload Supporting document").setInputFiles({
    name: "travel-guide.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("Your travel guide"),
  });
  await page.getByLabel("Display layout").selectOption("full-image");
  await page.getByRole("button", { name: "Save service" }).click();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(page.locator(".ps-customer-service.full-image")).toHaveCount(1);
  await expect(page.locator(".ps-customer-gallery img")).toHaveCount(1);
  await expect(
    page.getByRole("link", { name: "Download document" }),
  ).toHaveAttribute("href", /^data:text\/plain/);
});

test("corrupt local records recover safely", async ({ page }) => {
  await page.evaluate(() =>
    localStorage.setItem(
      "parya.proposals.v1",
      JSON.stringify([{ id: "bad", title: "Invalid", days: [] }]),
    ),
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "A little closer to paradise" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Your journey, day by day." }),
  ).toBeVisible();
});

test("sample query prefills requirements and unfinished days cannot be marked ready", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Proposal library", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await page.getByLabel("Start from").selectOption("query");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "Create proposal" })
    .click();
  await expect(page.getByLabel("Prepared for")).toHaveValue(
    "Aarav & Meera Shah",
  );
  await expect(page.getByLabel("Number of days")).toHaveValue("5");
  await page
    .getByRole("button", { name: "Share proposal", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Mark as ready" }),
  ).toBeDisabled();
  await expect(
    page.getByText("Before marking ready, add", { exact: false }),
  ).toContainText("a title, location, and service for every day");
});

test("Version C combines budget, type, and search filters without changing pricing", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Version C Service discovery", exact: true })
    .click();
  await expect(page.locator(".ps-services .ps-budget-tag")).toHaveCount(3);
  await page.getByLabel("Filter day by budget").selectOption("Premium");
  await expect(page.locator(".ps-service")).toHaveCount(1);
  await expect(page.locator(".ps-service")).toContainText("Alaya");
  await expect(page.locator(".ps-day-footer")).toContainText("₹31,700");
  await page.getByLabel("Search day services").fill("airport");
  await expect(
    page.getByText("No services match these filters."),
  ).toBeVisible();
  await page.getByRole("button", { name: "Clear day filters" }).click();
  await expect(page.locator(".ps-service")).toHaveCount(3);
  await page.getByLabel("Filter day by type").selectOption("Meal");
  await expect(page.locator(".ps-service")).toHaveCount(1);
  await expect(page.locator(".ps-service")).toContainText("Balinese flavours");
  await page.getByRole("button", { name: "Clear day filters" }).click();
  await page.locator(".pt-shell-content").evaluate((element) => {
    element.scrollTop = 0;
  });
  await page.screenshot({
    path: "artifacts/proposal-version-c.png",
    fullPage: true,
  });
});

test("Version C searches the library and saves the chosen budget tag", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Version C Service discovery", exact: true })
    .click();
  await page.getByRole("button", { name: "Add from inventory" }).click();
  await page.getByLabel("Service type filter").selectOption("Stay");
  await page.getByLabel("Budget tag filter").selectOption("Luxury");
  await page.getByLabel("Search CRM inventory").fill("private");
  await expect(page.locator(".ps-budget-card")).toHaveCount(1);
  await page
    .getByRole("button", {
      name: "Add service: Your own private pool villa",
      exact: true,
    })
    .click();
  await expect(
    page
      .locator(".ps-service")
      .filter({ hasText: "Your own private pool villa" }),
  ).toContainText("Suka Villa Collection");
  await page
    .getByRole("button", {
      name: "Edit Your own private pool villa",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Service type", exact: true }),
  ).toHaveValue("Stay");
  await expect(page.getByLabel("Service budget tag")).toHaveValue("Luxury");
  await page.getByRole("button", { name: "Save service" }).click();
  await page.reload();
  await page
    .getByRole("button", { name: "Version C Service discovery", exact: true })
    .click();
  await page.getByLabel("Filter day by budget").selectOption("Luxury");
  await expect(page.locator(".ps-service")).toHaveCount(1);
  await expect(page.locator(".ps-service")).toContainText(
    "Your own private pool villa",
  );
});

test("Version C service library sorts, handles empty results, fits mobile, and remains accessible", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Version C Service discovery", exact: true })
    .click();
  await page.getByRole("button", { name: "Add from inventory" }).click();
  await page.getByLabel("Service type filter").selectOption("Stay");
  await page.getByLabel("Sort services").selectOption("low");
  await expect(page.locator(".ps-budget-card").first()).toContainText(
    "friendly Ubud guesthouse",
  );
  await page.getByLabel("Sort services").selectOption("high");
  await expect(page.locator(".ps-budget-card").first()).toContainText(
    "Your own private pool villa",
  );
  await page.getByLabel("Search CRM inventory").fill("not-a-real-service");
  await expect(page.getByText("No services match just yet.")).toBeVisible();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .first()
    .click();
  await page.screenshot({
    path: "artifacts/proposal-service-library.png",
    fullPage: true,
  });
  const findings = await new AxeBuilder({ page }).analyze();
  expect(
    findings.violations.filter(
      (v) => v.impact === "critical" || v.impact === "serious",
    ),
  ).toEqual([]);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await expect(page.getByLabel("Budget tag filter")).toBeVisible();
  await page.screenshot({
    path: "artifacts/proposal-service-library-mobile.png",
    fullPage: true,
  });
  await page.getByRole("button", { name: "Close vendor inventory" }).click();
  await page.locator(".pt-shell-content").evaluate((element) => {
    element.scrollTop = 0;
  });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  await page.screenshot({
    path: "artifacts/proposal-version-c-mobile.png",
    fullPage: true,
  });
});

test("global UI switch changes the entire module while preserving proposal and editor mode", async ({
  page,
}) => {
  const versions = page.getByRole("navigation", { name: "Module UI versions" });
  await expect(page.locator(".ps-mode button")).toHaveCount(2);
  await versions
    .getByRole("button", { name: "Version B Journey canvas", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Journey canvas" }),
  ).toBeVisible();
  await expect(page.locator(".ps-canvas-day")).toHaveCount(5);
  await page.getByRole("button", { name: "Advanced", exact: true }).click();
  await page
    .getByRole("button", {
      name: "Edit Airport to Ubud, at your pace",
      exact: true,
    })
    .click();
  await page
    .getByLabel("Service title")
    .fill("Private arrival, beautifully arranged");
  await page.getByRole("button", { name: "Save service" }).click();
  await versions
    .getByRole("button", { name: "Version C Service discovery", exact: true })
    .click();
  await expect(page.locator(".ps-discovery-launcher")).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Private arrival, beautifully arranged",
    }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Advanced", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", { name: /Pricing/ })
    .click();
  await versions
    .getByRole("button", { name: "Version A Guided workspace", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "A clear price. No surprises." }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Preview", exact: true }).click();
  await versions
    .getByRole("button", { name: "Version B Journey canvas", exact: true })
    .click();
  await expect(page.locator(".ps-customer-ui-b")).toBeVisible();
  await expect(
    page.getByRole("heading", {
      name: "Private arrival, beautifully arranged",
    }),
  ).toBeVisible();
});

test("canvas adds a CRM vendor offering to the correct day through a bounded modal", async ({
  page,
}) => {
  await page
    .getByRole("button", { name: "Version B Journey canvas", exact: true })
    .click();
  const day = page.getByRole("article", {
    name: "Day 3: Uluwatu",
    exact: true,
  });
  await day.getByRole("button", { name: "Transfer", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "Add a vendor service" });
  await expect(dialog).toBeVisible();
  const bounds = await dialog.boundingBox();
  expect(bounds!.width).toBeLessThan(1440);
  await dialog.getByLabel("Search CRM inventory").fill("Bali Welcome");
  await dialog.getByLabel("Budget tag filter").selectOption("Comfort");
  await dialog
    .getByRole("button", {
      name: "Add service: Private airport welcome",
      exact: true,
    })
    .click();
  await expect(
    day.getByRole("button", {
      name: "Edit Private airport welcome",
      exact: true,
    }),
  ).toBeVisible();
  const supplier = await page.evaluate(() =>
    JSON.parse(
      localStorage.getItem("parya.proposals.v1")!,
    )[0].days[2].services.at(-1),
  );
  expect(supplier.vendorName).toBe("Bali Welcome Transfers");
  expect(supplier.inventoryItemId).toBeTruthy();
});

test("all three UI versions fit phones and keep their module-level toggle", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  for (const [version, name] of [
    ["a", "Version A Guided workspace"],
    ["b", "Version B Journey canvas"],
    ["c", "Version C Service discovery"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(
      page.getByRole("navigation", { name: "Module UI versions" }),
    ).toBeVisible();
    await page.screenshot({
      path: `artifacts/proposal-ui-${version}-mobile.png`,
      fullPage: true,
    });
  }
});

test("module versions have distinct desktop compositions and accessible controls", async ({
  page,
}) => {
  for (const [version, name] of [
    ["a", "Version A Guided workspace"],
    ["b", "Version B Journey canvas"],
    ["c", "Version C Service discovery"],
  ]) {
    await page.getByRole("button", { name, exact: true }).click();
    await page.locator(".pt-shell-content").evaluate((element) => {
      element.scrollTop = 0;
    });
    await page.screenshot({
      path: `artifacts/proposal-ui-${version}.png`,
      fullPage: true,
    });
    const result = await new AxeBuilder({ page }).analyze();
    expect(
      result.violations.filter(
        (v) => v.impact === "serious" || v.impact === "critical",
      ),
    ).toEqual([]);
  }
});
