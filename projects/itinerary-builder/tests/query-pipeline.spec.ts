import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version I retired; maps to J since 5308be66");

const queryKey = "parya.queries.i.v1";
const open = async (page: Page) => {
  await page.goto("/proposal.html?version=i");
  await expect(
    page.getByRole("region", { name: "Query board", exact: true }),
  ).toBeVisible();
};
const lane = (page: Page, name: string) =>
  page.getByRole("region", { name: `${name} queries`, exact: true });

test("I queries matches the reference board and opens the correct proposal flow", async ({
  page,
}) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await open(page);
  await expect(
    page.getByRole("heading", { name: "Queries", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("navigation", { name: "Query types" }).getByRole("button"),
  ).toHaveCount(6);
  for (const name of [
    "Pinned",
    "Unassigned",
    "New",
    "Quoting",
    "Negotiation",
    "Won",
  ])
    await expect(lane(page, name)).toBeAttached();
  await expect(lane(page, "Pinned")).toContainText("No pinned queries");
  await lane(page, "Quoting")
    .getByRole("button", {
      name: "Create proposal for Aarav & Meera Shah",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /Create from scratch/ }).click();
  const setup = page.getByRole("dialog", {
    name: "Trip requirements",
    exact: true,
  });
  await expect(
    setup.getByLabel("Client / lead traveler", { exact: true }),
  ).toHaveValue("Aarav & Meera Shah");
  await expect(setup.getByLabel("Departure date", { exact: true })).toHaveValue(
    "2027-02-14",
  );
  await setup
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await expect(page.locator(".pi-record-title")).toContainText(
    "Aarav & Meera Shah",
  );
  const records = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("parya.proposals.h.v1")!),
  );
  expect(records[0].queryId).toBe("Q-2048");
  expect(errors).toEqual([]);
});

test("I query search, categories, filters, sorting, and board/list controls work together", async ({
  page,
}) => {
  await open(page);
  await page.keyboard.press("/");
  await expect(
    page.getByRole("textbox", {
      name: "Search queries or customers",
      exact: true,
    }),
  ).toBeFocused();
  await page
    .getByRole("textbox", { name: "Search queries or customers", exact: true })
    .fill("Aarav");
  await expect(page.locator(".pq-card")).toHaveCount(1);
  await page
    .getByRole("textbox", { name: "Search queries or customers", exact: true })
    .fill("no-such-query");
  await expect(
    page.getByText("No matching queries", { exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await page.getByRole("button", { name: "Filters", exact: true }).click();
  await page
    .getByRole("combobox", { name: "Priority filter", exact: true })
    .selectOption("High");
  await page.keyboard.press("Escape");
  await expect(page.locator(".pq-card .pq-priority")).toHaveCount(5);
  await expect(page.locator(".pq-card .pq-priority").first()).toHaveText(
    "High",
  );
  await page.getByRole("button", { name: "List", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Query list", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Sort: Created", exact: true })
    .click();
  await page
    .getByRole("menuitem", { name: "Travel date", exact: true })
    .click();
  const dates = await page
    .locator(".pq-list tbody tr td:nth-child(4)")
    .allTextContents();
  expect(dates.map((d) => new Date(d).getTime())).toEqual(
    dates.map((d) => new Date(d).getTime()).sort((a, b) => a - b),
  );
  await page.getByRole("button", { name: "Filters (1)", exact: true }).click();
  await page
    .getByRole("button", { name: "Clear filters", exact: true })
    .click();
  await page.keyboard.press("Escape");
  await page
    .getByRole("navigation", { name: "Query types" })
    .getByRole("button", { name: /^Flight/ })
    .click();
  await expect(page.locator(".pq-list tbody tr")).toHaveCount(2);
  await expect(
    page
      .getByRole("navigation", { name: "Main" })
      .getByRole("button", { name: "Flight", exact: true }),
  ).toHaveAttribute("aria-current", "page");
});

test("I query pins, owners and stages persist and support keyboard menus and drag/drop", async ({
  page,
}) => {
  await open(page);
  const q = lane(page, "Unassigned").locator(".pq-card").first();
  const id = await q.locator(".pq-code").innerText();
  await q
    .getByRole("button", { name: `Actions for ${id}`, exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Pin query", exact: true }).click();
  await expect(lane(page, "Pinned").locator(".pq-card")).toHaveCount(1);
  await lane(page, "Pinned")
    .getByRole("button", { name: `Assign ${id}`, exact: true })
    .click();
  await page.getByRole("menuitem", { name: "Priya Nair", exact: true }).click();
  await expect(
    lane(page, "New").getByRole("article", { name: new RegExp(`^${id}:`) }),
  ).toBeVisible();
  await page.reload();
  await expect(lane(page, "Pinned").locator(".pq-card")).toContainText("PN");
  const pinned = lane(page, "Pinned").locator(".pq-card");
  await pinned
    .getByRole("button", { name: `Actions for ${id}`, exact: true })
    .focus();
  await page.keyboard.press("Enter");
  await page
    .getByRole("menuitem", { name: "Move to Quoting", exact: true })
    .click();
  const records = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!),
    queryKey,
  );
  expect(records.find((q: { id: string }) => q.id === id).stage).toBe(
    "Quoting",
  );
  await pinned.dragTo(lane(page, "New").locator("header"));
  await expect(page.getByRole("status")).toContainText(`moved to New`);
});

test("I adds a query in the selected lane and uses its customer context", async ({
  page,
}) => {
  await open(page);
  await lane(page, "New")
    .getByRole("button", { name: "Add query to New", exact: true })
    .click();
  const form = page.getByRole("dialog", { name: "Add query", exact: true });
  await form
    .getByLabel("Query title", { exact: true })
    .fill("A new Kerala holiday");
  await form.getByLabel("Customer", { exact: true }).fill("Devika Nair");
  await form
    .getByLabel("Destination or route", { exact: true })
    .fill("Kochi, Kerala");
  await form.getByLabel("Travel date", { exact: true }).fill("2027-03-12");
  await form.getByLabel("Travelers", { exact: true }).fill("4");
  await form.getByRole("button", { name: "Add query", exact: true }).click();
  await expect(lane(page, "New")).toContainText("A new Kerala holiday");
  await page.reload();
  await lane(page, "New")
    .getByRole("button", {
      name: "Create proposal for Devika Nair",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /Create from scratch/ }).click();
  const setup = page.getByRole("dialog", {
    name: "Trip requirements",
    exact: true,
  });
  await expect(
    setup.getByLabel("Client / lead traveler", { exact: true }),
  ).toHaveValue("Devika Nair");
  await expect(setup.getByLabel("Departure date", { exact: true })).toHaveValue(
    "2027-03-12",
  );
});

test("I query board fits phones, remains keyboard accessible and matches desktop composition", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1867, height: 995 });
  await open(page);
  await page.screenshot({
    path: "artifacts/query-pipeline-desktop.png",
    fullPage: true,
  });
  for (const theme of ["light", "dark"]) {
    await page.evaluate((theme) => {
      document.documentElement.setAttribute("data-theme", theme);
    }, theme);
    const axe = await new AxeBuilder({ page })
      .include(".pq-workspace")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(axe.violations).toEqual([]);
  }
  await page.evaluate(() =>
    document.documentElement.setAttribute("data-theme", "light"),
  );
  for (const width of [1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page
        .locator(".pq-workspace")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    await page.getByRole("button", { name: "List", exact: true }).click();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "Board", exact: true }).click();
  }
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: "artifacts/query-pipeline-phone.png",
    fullPage: true,
  });
});
