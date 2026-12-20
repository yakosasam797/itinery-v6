import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version H retired; maps to J since 5308be66");
const key = "parya.proposals.h.v1";
const sample = async (page: Page) => {
  await page.goto("/proposal.html?version=h");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
};
const section = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", { name, exact: true })
    .click();

test("H creates both fixed itinerary modes with independent query context and reloadable six sections", async ({
  page,
}) => {
  await page.goto("/proposal.html?version=h");
  await page
    .getByRole("button", {
      name: "Create proposal for Aarav & Meera Shah",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /Create from scratch/ }).click();
  let setup = page.getByRole("dialog", {
    name: "Trip requirements",
    exact: true,
  });
  await setup
    .getByLabel("Proposal title", { exact: true })
    .fill("H simple family journey");
  await setup.getByLabel("Return date", { exact: true }).fill("2027-02-16");
  await setup
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await expect(page.locator(".pf-day")).toHaveCount(3);
  await expect(
    page.getByRole("region", { name: "Simple itinerary arrangements" }),
  ).toBeVisible();
  await section(page, "Settings");
  await page.getByRole("button", { name: "Add room", exact: true }).click();
  await page.getByLabel("Room 1 adults", { exact: true }).fill("2");
  await page
    .getByRole("button", { name: "Save proposal settings", exact: true })
    .click();
  await section(page, "Activity");
  await page
    .getByLabel("Team note", { exact: true })
    .fill("Internal follow-up only");
  await page
    .getByRole("button", { name: "Add team note", exact: true })
    .click();
  await expect(page.locator(".ph-events")).toContainText("Added team note");
  await page.reload();
  await expect(page.getByLabel("Team note", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(
    page.getByRole("heading", {
      name: "People and proposal settings.",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Back to Queries", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Create proposal for The Menon family",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /Create from scratch/ }).click();
  setup = page.getByRole("dialog", { name: "Trip requirements", exact: true });
  await setup.getByRole("button", { name: /Advanced itinerary/ }).click();
  await setup
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await expect(page.locator(".pf-add-service")).toHaveCount(8);
  const records = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    key,
  );
  expect(records[0].editMode).toBe("Advanced");
  expect(records[0].queryId).toBe("Q-2046");
  expect(records[1].editMode).toBe("Simple");
});

test("H service unit totals, staged copy, missing rates, snapshots and decisions remain independent", async ({
  page,
}) => {
  await sample(page);
  await page
    .getByRole("button", { name: /Edit service: Airport to Ubud/ })
    .click();
  let editor = page.getByRole("dialog", { name: "Edit service", exact: true });
  await editor
    .getByRole("combobox", { name: "Pricing basis", exact: true })
    .selectOption("Per vehicle");
  await editor.getByLabel("Quantity", { exact: true }).fill("3");
  await editor.getByLabel("Client price (INR)", { exact: true }).fill("1000");
  await editor
    .getByRole("button", { name: "Save service", exact: true })
    .click();
  await expect(page.locator(".pf-total")).toContainText("85,500");
  await page
    .getByRole("button", { name: /Edit service: Airport to Ubud/ })
    .click();
  editor = page.getByRole("dialog", { name: "Edit service", exact: true });
  await editor
    .getByRole("combobox", { name: "Itinerary day", exact: true })
    .selectOption({ label: "Day 2 - Ubud" });
  await editor
    .getByLabel("Copy as a new service; keep the original", { exact: true })
    .check();
  await editor
    .getByRole("button", { name: "Save service", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: /Edit service: Airport to Ubud/ }),
  ).toHaveCount(2);
  await page
    .getByRole("button", { name: /Edit service: Airport to Ubud/ })
    .first()
    .click();
  editor = page.getByRole("dialog", { name: "Edit service", exact: true });
  await editor
    .getByRole("combobox", { name: "Rate status", exact: true })
    .selectOption("Unpriced");
  await editor
    .getByRole("button", { name: "Save service", exact: true })
    .click();
  await expect(page.locator(".pf-total")).toContainText("Awaiting rates");
  await section(page, "Overview");
  await expect(
    page.getByRole("button", { name: "Create frozen version", exact: true }),
  ).toBeDisabled();
  await section(page, "Itinerary");
  await page
    .getByRole("button", { name: /Edit service: Airport to Ubud/ })
    .first()
    .click();
  editor = page.getByRole("dialog", { name: "Edit service", exact: true });
  await editor
    .getByRole("combobox", { name: "Rate status", exact: true })
    .selectOption("Priced");
  await editor
    .getByRole("button", { name: "Save service", exact: true })
    .click();
  await section(page, "Overview");
  await page
    .getByRole("button", { name: "Create frozen version", exact: true })
    .click();
  const version = page.getByRole("dialog", {
    name: "Customer version 1",
    exact: true,
  });
  await expect(version).toBeVisible();
  await expect(version).not.toContainText("Agency markup");
  await version
    .getByRole("button", { name: "Accept proposal", exact: true })
    .click();
  const decision = page.getByRole("dialog", {
    name: "Accept this proposal?",
    exact: true,
  });
  await decision
    .getByLabel("Your full name", { exact: true })
    .fill("Aarav Shah");
  await decision.getByRole("checkbox").check();
  await decision
    .getByRole("button", { name: "Confirm acceptance", exact: true })
    .click();
  await expect(version).toContainText("Accepted");
  await version
    .getByRole("button", { name: "Back to presentation", exact: true })
    .click();
  await version
    .getByRole("button", { name: "Close Customer version 1", exact: true })
    .click();
  await section(page, "Itinerary");
  await page.getByRole("button", { name: "Edit day 1", exact: true }).click();
  const day = page.getByRole("dialog", { name: "Edit day 1", exact: true });
  await day
    .getByLabel("Day title", { exact: true })
    .fill("Changed after acceptance");
  await day.getByRole("button", { name: "Save day", exact: true }).click();
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    key,
  );
  expect(saved[0].operations.versions[0].response.status).toBe("Accepted");
  expect(saved[0].operations.versions[0].document.days[0].title).not.toBe(
    "Changed after acceptance",
  );
  await section(page, "Overview");
  await expect(page.locator(".ph-version-list")).toContainText("Aarav Shah");
});

test("H standalone creation and past/template copies do not attach unrelated queries or prices", async ({
  page,
}) => {
  await page.goto("/proposal.html?version=h");
  await page
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await page.getByRole("button", { name: /Create from scratch/ }).click();
  let setup = page.getByRole("dialog", {
    name: "Trip requirements",
    exact: true,
  });
  await expect(
    setup.getByLabel("Client / lead traveler", { exact: true }),
  ).toHaveValue("");
  await setup
    .getByLabel("Proposal title", { exact: true })
    .fill("Independent proposal");
  await setup
    .getByLabel("Client / lead traveler", { exact: true })
    .fill("Independent client");
  await setup.getByLabel("Destination / route", { exact: true }).fill("Goa");
  await setup
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await page.getByRole("button", { name: "Trip details", exact: true }).click();
  setup = page.getByRole("dialog", { name: "Edit trip details", exact: true });
  await expect(
    setup.getByRole("button", { name: /Advanced itinerary/ }),
  ).toBeDisabled();
  await setup
    .getByRole("button", { name: "Save trip details", exact: true })
    .click();
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    key,
  );
  expect(saved[0].queryId).toBeUndefined();
  await section(page, "Overview");
  await page
    .getByRole("button", { name: "Save as itinerary template", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Back to Queries", exact: true })
    .click();
  await page
    .getByRole("button", {
      name: "Create proposal for Riya Kapoor",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /Use an itinerary template/ }).click();
  await page
    .getByRole("dialog", { name: "Use an itinerary template", exact: true })
    .getByRole("button", { name: /Independent proposal/ })
    .click();
  setup = page.getByRole("dialog", { name: "Trip requirements", exact: true });
  await expect(
    setup.getByLabel("Client / lead traveler", { exact: true }),
  ).toHaveValue("Riya Kapoor");
  await setup
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  const copied = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    key,
  );
  expect(copied[0].id).not.toBe(copied[1].id);
  expect(copied[0].operations.versions).toEqual([]);
  expect(copied[0].quotedPrice).toBeUndefined();
  expect(copied[0].operations.ratesReviewed).toBe(false);
});

test("H preserves corrupt storage and detects a competing saved tab without overwriting either", async ({
  page,
  context,
}) => {
  await sample(page);
  const other = await context.newPage();
  await other.goto("/proposal.html?version=h");
  await other
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await section(page, "Activity");
  await page
    .getByLabel("Team note", { exact: true })
    .fill("First tab saved note");
  await page
    .getByRole("button", { name: "Add team note", exact: true })
    .click();
  await expect(other.getByRole("alert")).toContainText("Another tab changed");
  await other
    .getByRole("button", { name: "Load saved copy", exact: true })
    .click();
  await section(other, "Activity");
  await expect(other.locator(".ph-team-note")).toContainText(
    "First tab saved note",
  );
  await other.close();
  await page.evaluate((key) => localStorage.setItem(key, "broken record"), key);
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("could not be read");
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    "broken record",
  );
});

test("H uses G rows without overflow, offers keyboard access and keeps private data out of customer HTML", async ({
  page,
}) => {
  await sample(page);
  await section(page, "Activity");
  await page
    .getByLabel("Team note", { exact: true })
    .fill("SECRET_TEAM_HISTORY");
  await page
    .getByRole("button", { name: "Add team note", exact: true })
    .click();
  await section(page, "Overview");
  await page
    .getByRole("button", { name: "Create frozen version", exact: true })
    .click();
  let client = page.getByRole("dialog", {
    name: "Customer version 1",
    exact: true,
  });
  const downloadPromise = page.waitForEvent("download");
  await client
    .getByRole("button", { name: "Download HTML", exact: true })
    .click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  let html = "";
  for await (const chunk of stream!) html += chunk.toString();
  expect(html).not.toMatch(
    /SECRET_TEAM_HISTORY|internalNote|vendorId|serviceMargins|operations/,
  );
  await client
    .getByRole("button", { name: "Close Customer version 1", exact: true })
    .click();
  await section(page, "Itinerary");
  for (const width of [1440, 1280, 390]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await expect(page.locator(".pg-shell")).toBeVisible();
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await section(page, "Overview");
  const result = await new AxeBuilder({ page }).analyze();
  expect(
    result.violations.filter(
      (v) => v.impact === "serious" || v.impact === "critical",
    ),
  ).toEqual([]);
});
