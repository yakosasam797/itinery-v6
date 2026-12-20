import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const key = "parya.proposals.h.v1";
async function open(page: Page) {
  await page.goto("/proposal.html?version=j&section=Itinerary");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Itinerary builder", exact: true }),
  ).toBeVisible();
}
const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", { name, exact: true })
    .click();

test("J uses the shared activity views with proposal typography and no team notes", async ({
  page,
}) => {
  await open(page);
  await page.evaluate((key) => {
    const records = JSON.parse(localStorage.getItem(key)!);
    records[0].operations.notes.push({
      id: "saved-note",
      at: "2026-11-02T09:00:00Z",
      text: "Existing private handover note",
    });
    records[0].operations.events.push({
      id: "activity-detail",
      at: "2026-11-02T09:00:00Z",
      title: "Updated day details",
      note: "Airport pickup moved to 14:30.",
      actor: "Priya Nair",
    });
    localStorage.setItem(key, JSON.stringify(records));
  }, key);
  await page.reload();
  await nav(page, "Activity");
  const activity = page.getByRole("region", {
    name: "Proposal activity",
    exact: true,
  });
  await expect(
    activity.getByRole("heading", { name: "Proposal history", exact: true }),
  ).toBeVisible();
  await expect(activity.getByText("Team notes", { exact: true })).toHaveCount(
    0,
  );
  await expect(activity.getByLabel("Team note", { exact: true })).toHaveCount(
    0,
  );
  await expect(activity).not.toContainText("Existing private handover note");
  const row = activity
    .locator(".pt-activity-row")
    .filter({ hasText: "Updated day details" });
  await expect(row).toContainText("Airport pickup moved to 14:30.");
  await expect(row).toContainText("Priya Nair");
  await expect(row.locator("time")).toContainText("14:30");
  await expect(row.locator("strong")).toHaveCSS("font-family", /Onest/);
  await expect(row.locator("time")).toHaveCSS("font-family", /JetBrains Mono/);
  await activity
    .getByRole("button", { name: "Customer versions", exact: true })
    .click();
  await expect(activity).toContainText("No activity in this category yet.");
  await activity
    .getByRole("button", { name: "All activity", exact: true })
    .click();
  await activity.getByRole("button", { name: "Table", exact: true }).click();
  await expect(activity.getByRole("table")).toContainText(
    "Updated day details",
  );
  await activity.getByRole("button", { name: "Timeline", exact: true }).click();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await activity.evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
  }
  for (const theme of ["light", "dark"]) {
    await page
      .locator(".pt-theme")
      .evaluate((el, theme) => el.setAttribute("data-theme", theme), theme);
    const result = await new AxeBuilder({ page })
      .include(".pj-activity")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(result.violations).toEqual([]);
  }
  expect(
    await page.evaluate(
      (key) =>
        JSON.parse(localStorage.getItem(key)!)[0].operations.notes.at(-1).text,
      key,
    ),
  ).toBe("Existing private handover note");
});

test("J opens retired I links and uses sequential full-width cards without a price column", async ({
  page,
}) => {
  await open(page);
  const retired = new URL(page.url());
  const id = retired.searchParams.get("proposal");
  await expect(page.locator(".pf-price-column, .pf-service-strip")).toHaveCount(
    0,
  );
  await expect(page.getByRole("main")).not.toContainText("₹");
  const firstDay = page.locator(".pj-day").first();
  const cards = firstDay.locator(".pj-service");
  await expect(cards).toHaveCount(3);
  const a = (await cards.nth(0).boundingBox())!,
    b = (await cards.nth(1).boundingBox())!;
  expect(a.width).toBeGreaterThan(650);
  expect(Math.abs(a.x - b.x)).toBeLessThan(2);
  expect(b.y).toBeGreaterThan(a.y + a.height);
  await expect(
    firstDay.getByRole("button", { name: "Add banner for day 1", exact: true }),
  ).toBeVisible();
  retired.searchParams.set("version", "i");
  await page.goto(retired.href);
  await expect(page.locator("[data-ui-version=j]")).toBeVisible();
  await expect(
    page.getByRole("complementary", {
      name: "Proposal pricing summary",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Itinerary builder", exact: true }),
  ).toBeVisible();
  expect(new URL(page.url()).searchParams.get("proposal")).toBe(id);
  await expect(page.locator(".pj-service").first()).toBeVisible();
});

test("J adds, changes, persists and removes a day banner and includes it in customer preview", async ({
  page,
}) => {
  await open(page);
  await page
    .getByRole("button", { name: "Add banner for day 1", exact: true })
    .click();
  let media = page.getByRole("dialog", {
    name: "Choose a day banner",
    exact: true,
  });
  await media
    .getByRole("button", { name: "Use Coastal sunset", exact: true })
    .click();
  await media.getByRole("button", { name: "Done", exact: true }).click();
  await expect(
    page.getByRole("img", { name: "Ubud banner for day 1", exact: true }),
  ).toHaveAttribute("src", /coast.jpg$/);
  const overview = page.locator(".pj-day").first().locator(".pj-day-overview");
  await expect(
    overview.getByRole("group", {
      name: "Service types for day 1",
      exact: true,
    }),
  ).toBeVisible();
  await expect(overview.locator(".pj-overview-service")).toHaveCount(3);
  const background = (await overview.locator(".pj-banner").boundingBox())!;
  const icons = (await overview
    .locator(".pj-overview-services")
    .boundingBox())!;
  const badge = (await overview.locator(".pj-day-index").boundingBox())!;
  const context = (await overview.locator(".pj-day-context").boundingBox())!;
  expect(badge.x).toBeGreaterThanOrEqual(background.x);
  expect(badge.y).toBeGreaterThanOrEqual(background.y);
  expect(Math.abs(badge.y - context.y)).toBeLessThan(2);
  expect(Math.abs(context.y - icons.y)).toBeLessThan(2);
  await expect(overview.locator(".pj-overview-service").first()).toHaveCSS(
    "background-color",
    "rgba(0, 0, 0, 0)",
  );
  await expect(overview.locator(".pj-overview-service").first()).toHaveCSS(
    "border-top-width",
    "0px",
  );
  expect(background.y).toBeLessThanOrEqual(icons.y);
  expect(background.y + background.height).toBeGreaterThanOrEqual(
    icons.y + icons.height,
  );
  await overview
    .getByRole("button", {
      name: "Go to Stay service: Check in to Alaya Resort Ubud",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("article", {
      name: "Check in to Alaya Resort Ubud",
      exact: true,
    }),
  ).toBeFocused();
  await page.reload();
  await expect(
    page.getByRole("img", { name: "Ubud banner for day 1", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Change banner for day 1", exact: true })
    .click();
  media = page.getByRole("dialog", {
    name: "Choose a day banner",
    exact: true,
  });
  await media
    .getByRole("button", { name: "Use Temple visit", exact: true })
    .click();
  await media.getByRole("button", { name: "Done", exact: true }).click();
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  await expect(page.locator(".pe-day-destination").first()).toHaveAttribute(
    "src",
    /temple.jpg$/,
  );
  await page
    .getByRole("button", {
      name: "Close Prepare the client proposal",
      exact: true,
    })
    .click();
  await page
    .getByRole("button", { name: "Remove banner from day 1", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "Add banner for day 1", exact: true }),
  ).toBeFocused();
  await expect(page.locator(".pj-banner")).toHaveCount(0);
  const p = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    key,
  );
  expect(p.days[0].image).toBe("");
});

test("J edits and reorders services and confirms removal before updating costing", async ({
  page,
}) => {
  await open(page);
  const day = page.locator(".pj-day").first();
  await day
    .getByRole("button", {
      name: "Move Airport to Ubud, at your pace later",
      exact: true,
    })
    .click();
  await expect(day.locator(".pj-service h4").first()).toHaveText(
    "Check in to Alaya Resort Ubud",
  );
  await expect(page.getByRole("status")).toContainText("moved to step 2");
  await day
    .getByRole("button", {
      name: "Edit service: Airport to Ubud, at your pace",
      exact: true,
    })
    .click();
  const editor = page.getByRole("dialog", {
    name: "Edit service",
    exact: true,
  });
  await editor
    .getByLabel("Service title", { exact: true })
    .fill("Private airport arrival transfer");
  await editor
    .getByRole("button", { name: "Save service", exact: true })
    .click();
  await expect(day.locator(".pj-service h4").nth(1)).toHaveText(
    "Private airport arrival transfer",
  );
  await day
    .getByRole("button", {
      name: "Remove service: Private airport arrival transfer",
      exact: true,
    })
    .click();
  let confirm = page.getByRole("dialog", {
    name: "Remove this service?",
    exact: true,
  });
  await confirm
    .getByRole("button", { name: "Keep service", exact: true })
    .click();
  await expect(day.locator(".pj-service")).toHaveCount(3);
  await day
    .getByRole("button", {
      name: "Remove service: Private airport arrival transfer",
      exact: true,
    })
    .click();
  confirm = page.getByRole("dialog", {
    name: "Remove this service?",
    exact: true,
  });
  await confirm
    .getByRole("button", { name: "Remove service", exact: true })
    .click();
  await expect(day.locator(".pj-service")).toHaveCount(2);
  await expect(
    day.getByRole("button", { name: "Add service to day 1", exact: true }),
  ).toBeFocused();
  await page
    .getByRole("button", { name: "Continue to costing", exact: true })
    .click();
  await expect(
    page.getByRole("complementary", { name: "Client quote", exact: true }),
  ).toContainText("82,500");
  await page.getByRole("tab", { name: /Transport/ }).click();
  await expect(page.getByRole("tabpanel")).not.toContainText(
    "Private airport arrival transfer",
  );
});

test("J adds vendor services and days, removes whole steps, and preserves frozen versions", async ({
  page,
}) => {
  await open(page);
  await nav(page, "Overview");
  await page
    .getByRole("button", { name: "Create version", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Close Customer version 1", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", { name: /^Itinerary/ })
    .click();
  await page
    .getByRole("button", { name: "Add service to day 1", exact: true })
    .click();
  const picker = page.getByRole("dialog", {
    name: "Add a service",
    exact: true,
  });
  await picker
    .getByRole("button", { name: /Transfer/ })
    .first()
    .click();
  await picker
    .getByRole("button", { name: /Add.*Shared airport shuttle/ })
    .click();
  await expect(
    page.locator(".pj-day").first().locator(".pj-service"),
  ).toHaveCount(4);
  await page.getByRole("button", { name: "Add day", exact: true }).click();
  const form = page.getByRole("dialog", { name: "Add a day", exact: true });
  await form.getByLabel("Place", { exact: true }).fill("Sanur");
  await form
    .getByLabel("Day title", { exact: true })
    .fill("One more day by the ocean");
  await form.getByRole("button", { name: "Add day", exact: true }).click();
  await expect(page.locator(".pj-day")).toHaveCount(6);
  await page.getByRole("button", { name: "Remove day 1", exact: true }).click();
  const confirm = page.getByRole("dialog", {
    name: "Remove this day?",
    exact: true,
  });
  await confirm
    .getByRole("button", { name: "Remove day", exact: true })
    .click();
  await expect(page.locator(".pj-day")).toHaveCount(5);
  await expect(
    page.locator(".pj-day").first().locator(".pj-day-date"),
  ).toContainText("14 Feb 2027");
  const p = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    key,
  );
  expect(p.operations.ratesReviewed).toBe(false);
  expect(p.operations.versions[0].document.days[0].services).toHaveLength(3);
  expect(p.operations.versions[0].document.quotedPrice).toBe(85700);
});

test("J handles empty days, final-day removal and unavailable images without losing controls", async ({
  page,
}) => {
  await open(page);
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    rows[0].days = rows[0].days.slice(0, 1);
    rows[0].days[0].image = "/missing-day-banner.jpg";
    rows[0].days[0].services[0].image = "/missing-service-image.jpg";
    localStorage.setItem(key, JSON.stringify(rows));
  }, key);
  await page.reload();
  await expect(
    page.getByText("Banner unavailable. Choose another image.", {
      exact: true,
    }),
  ).toBeVisible();
  await expect(
    page.getByText("Image unavailable", { exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Remove day 1", exact: true }).click();
  const confirm = page.getByRole("dialog", {
    name: "Remove this day?",
    exact: true,
  });
  await expect(confirm).toContainText("A blank day will remain");
  await confirm
    .getByRole("button", { name: "Remove day", exact: true })
    .click();
  await expect(page.locator(".pj-day")).toHaveCount(1);
  await expect(page.locator(".pj-service")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Add service to day 1", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Add banner for day 1", exact: true }),
  ).toBeVisible();
  await page.reload();
  await expect(page.locator(".pj-service")).toHaveCount(0);
});

test("J banners and services remain accessible, readable and contained across phone and desktop sizes", async ({
  page,
}) => {
  await open(page);
  await page
    .getByRole("button", { name: "Add banner for day 1", exact: true })
    .click();
  const media = page.getByRole("dialog", {
    name: "Choose a day banner",
    exact: true,
  });
  await media
    .getByRole("button", { name: "Use Bali destination cover", exact: true })
    .click();
  await media.getByRole("button", { name: "Done", exact: true }).click();
  for (const width of [1849, 1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 995 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page
        .locator(".pj-itinerary-body")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    await expect(
      page.getByRole("button", { name: "Continue to costing", exact: true }),
    ).toBeInViewport();
  }
  for (const theme of ["light", "dark"]) {
    await page
      .locator(".pt-theme")
      .evaluate((el, theme) => el.setAttribute("data-theme", theme), theme);
    const result = await new AxeBuilder({ page })
      .include(".pj-shell")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(result.violations).toEqual([]);
  }
  await page
    .locator(".pt-theme")
    .evaluate((el) => el.setAttribute("data-theme", "light"));
  await page
    .getByRole("button", { name: "Collapse all days", exact: true })
    .click();
  await expect(page.locator(".pj-day-content").first()).toBeHidden();
  await page
    .getByRole("button", { name: "Expand all days", exact: true })
    .click();
  await expect(page.locator(".pj-day-content").first()).toBeVisible();
  await page.setViewportSize({ width: 1849, height: 1100 });
  await page.locator(".pj-itinerary-body").evaluate((el) => (el.scrollTop = 0));
  await page.screenshot({
    path: "artifacts/proposal-j-desktop.png",
    fullPage: true,
  });
  await page
    .getByRole("button", { name: "Remove banner from day 1", exact: true })
    .click();
  await page.locator(".pj-itinerary-body").evaluate((el) => (el.scrollTop = 0));
  await page.screenshot({
    path: "artifacts/proposal-j-without-banner.png",
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 1000 });
  await page.locator(".pj-itinerary-body").evaluate((el) => (el.scrollTop = 0));
  await page.screenshot({
    path: "artifacts/proposal-j-phone.png",
    fullPage: true,
  });
});
