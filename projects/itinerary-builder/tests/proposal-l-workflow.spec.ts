import { test, expect, type Page } from "@playwright/test";
const key = "parya.proposals.l.v1";
const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", {
      name: name === "Itinerary" ? /^Itinerary/ : name,
      exact: name !== "Itinerary",
    })
    .click();
async function prepare(page: Page) {
  await page.goto("/proposal.html?version=l&section=Overview");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Apply Bali service plan from inventory" })
    .click();
  await nav(page, "Costing");
  await page
    .getByLabel("I reviewed the saved rates, dates, party and terms")
    .check();
  await page.getByRole("button", { name: "Save pricing & terms" }).click();
  await nav(page, "Overview");
}
test("L creates V1, publishes a private customer document, revises to V2 and books its accepted snapshot", async ({
  page,
  browser,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await prepare(page);
  await expect(
    page.getByRole("button", { name: "Create version", exact: true }),
  ).toBeEnabled();
  await page
    .getByRole("button", { name: "Create version", exact: true })
    .click();
  let preview = page.getByRole("dialog", {
    name: "Customer version 1",
    exact: true,
  });
  await expect(preview).toBeVisible();
  const firstDay = preview.locator(".reference-day").first();
  await expect(firstDay.locator(".fcp-day-logistics dd").first()).toHaveText(
    "09:00",
  );
  await expect(firstDay.locator(".fcp-service-content h4")).toHaveText([
    "Private airport → Seminyak transfer",
    "Bengaluru ↔ Bali — return economy",
    "Seminyak Family Resort",
  ]);
  await preview
    .getByRole("button", { name: "Publish customer link", exact: true })
    .click();
  const link = await preview
    .getByRole("link", { name: "Open published customer link" })
    .getAttribute("href");
  expect(link).toBeTruthy();
  const context = await browser.newContext();
  const customer = await context.newPage();
  await customer.goto(link!);
  await expect(
    customer.getByText("Room 1: Rahul Sharma", { exact: false }).first(),
  ).toBeAttached();
  const body = await customer.locator("body").innerText();
  for (const secret of [
    "Supplier cost",
    "RC-L-",
    "Margin on selling",
    "Bali Family Stays",
  ])
    expect(body).not.toContain(secret);
  await customer
    .getByRole("button", { name: /Request changes/i })
    .first()
    .click();
  await customer.getByLabel("Your full name").fill("Rahul Sharma");
  await customer
    .getByLabel("Requested changes")
    .fill(
      "Upgrade to valley view, add a craft workshop, no difficult waterfalls, keep a free afternoon, under ₹4.6 lakh.",
    );
  await customer.getByRole("button", { name: "Submit response" }).click();
  await expect(
    customer.getByText("Changes requested", { exact: false }).first(),
  ).toBeVisible();
  await preview
    .getByRole("button", { name: /Close Customer version 1/ })
    .click();
  await page.evaluate(() => dispatchEvent(new Event("focus")));
  await expect(
    page.getByText("Original response: Changes requested", { exact: false }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Start revision", exact: true })
    .click();
  // Staff replaces only the Ubud stay through the actual service picker.
  // A prior transfer search on this day must not override the hotel replacement.
  await page
    .getByRole("button", { name: "Add service to day 4", exact: true })
    .click();
  await page.getByRole("button", { name: /^Transfer / }).click();
  await page
    .getByRole("button", { name: "Close service picker", exact: true })
    .click();
  await page
    .getByRole("button", { name: /Ubud Nature Retreat/ })
    .first()
    .click();
  await page.getByRole("button", { name: "Replace vendor service" }).click();
  await expect(
    page.getByRole("button", {
      name: "Add service: Private Seminyak → Ubud transfer",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", {
      name: "Add service: Ubud Valley View Retreat",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Add service: Ubud Valley View Retreat/ })
    .click();
  // Add an activity to the free-morning day, keeping the afternoon in its story.
  const day6 = page.locator(".pf-day").nth(5);
  await day6
    .getByRole("button", { name: "Add service to day 6", exact: true })
    .first()
    .click();
  await page
    .getByRole("button", { name: /Experience/ })
    .first()
    .click();
  await page
    .getByRole("button", {
      name: /Add service: Family Balinese craft workshop/,
    })
    .click();
  await nav(page, "Costing");
  await page
    .getByLabel("I reviewed the saved rates, dates, party and terms")
    .check();
  await page.getByRole("button", { name: "Save pricing & terms" }).click();
  await nav(page, "Overview");
  await page
    .getByRole("button", { name: "Create version", exact: true })
    .click();
  preview = page.getByRole("dialog", {
    name: "Customer version 2",
    exact: true,
  });
  await preview
    .getByRole("button", { name: "Publish customer link", exact: true })
    .click();
  const link2 = await preview
    .getByRole("link", { name: "Open published customer link" })
    .getAttribute("href");
  await customer.goto(link2!);
  await customer
    .getByLabel(/I agree to the itinerary, price and terms/)
    .check();
  await customer
    .getByRole("button", { name: "Approve proposal", exact: true })
    .click();
  await customer.getByLabel("Your full name").fill("Rahul Sharma");
  await customer
    .getByLabel("I have reviewed the price and payment & cancellation terms.", {
      exact: true,
    })
    .check();
  await customer.getByRole("button", { name: "Submit response" }).click();
  await expect(
    customer.getByText("Accepted", { exact: false }).first(),
  ).toBeVisible();
  const token = new URL(link2!).searchParams.get("share");
  const repeated = await Promise.all(
    [1, 2].map(() =>
      customer.request.post(`/api/proposal-l/${token}/response`, {
        data: { status: "Accepted", name: "Rahul Sharma", termsAgreed: true },
      }),
    ),
  );
  expect(repeated.every((r) => r.ok())).toBe(true);
  expect((await repeated[0].json()).at).toBe((await repeated[1].json()).at);
  const publicOffer = await customer.request.get(`/api/proposal-l/${token}`);
  const publicJson = JSON.stringify(await publicOffer.json());
  for (const key of [
    "supplierTotal",
    "vendorId",
    "cardVersion",
    "markupPercent",
    "internalNote",
    '"cost"',
  ])
    expect(publicJson).not.toContain(key);
  await preview
    .getByRole("button", { name: /Close Customer version 2/ })
    .click();
  await page.evaluate(() => dispatchEvent(new Event("focus")));
  await expect(
    page.getByRole("button", { name: "Create draft booking", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Create draft booking", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Compare with accepted version" })
    .click();
  await expect(
    page.getByText("Exact accepted snapshot", { exact: false }),
  ).toBeVisible();
  const bookingRows = page.locator(".pl-table tbody tr");
  // The sample plan has fourteen lines, including day-six transport; V2 adds the workshop.
  await expect(bookingRows).toHaveCount(15);
  const flightRow = bookingRows.filter({
    has: page.getByRole("cell", {
      name: "Bengaluru ↔ Bali — return economy",
      exact: true,
    }),
  });
  await expect(flightRow).toContainText("4 passengers");
  await expect(flightRow).not.toContainText("rooms");
  const transferRow = bookingRows.filter({
    has: page.getByRole("cell", {
      name: "Private airport → Seminyak transfer",
      exact: true,
    }),
  });
  await expect(transferRow).toContainText("1 vehicle(s) · 4 passengers");
  await expect(transferRow).not.toContainText("rooms");
  await expect(
    bookingRows.filter({
      has: page.getByRole("cell", {
        name: "Seminyak Family Resort",
        exact: true,
      }),
    }),
  ).toContainText("2 rooms × 3 nights");
  await page
    .getByRole("button", { name: "Close Bookings", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Create draft booking", exact: true })
    .click();
  const stored = await page.evaluate(
    (key) => ({
      p: JSON.parse(localStorage.getItem(key)!)[0],
      bookings: JSON.parse(localStorage.getItem("parya.bookings.l.v1")!),
    }),
    key,
  );
  expect(stored.p.operations.versions).toHaveLength(2);
  expect(stored.p.operations.versions[0].supersededBy).toBe(
    stored.p.operations.versions[1].id,
  );
  expect(stored.p.operations.versions[1].response.status).toBe("Accepted");
  expect(Object.values(stored.bookings)).toHaveLength(1);
  expect((Object.values(stored.bookings)[0] as any).snapshot).toEqual(
    stored.p.operations.versions[1].commercial,
  );
  expect(stored.p.operations.versions[1].commercial.sellingTotal).toBeLessThan(
    460000,
  );
  expect(errors).toEqual([]);
  await context.close();
});
test("L preserves K, route modal, inline title and pending custom service through refresh", async ({
  page,
}) => {
  await page.goto("/proposal.html?version=l&section=Itinerary");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Edit route and dates", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Route and dates", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Close Route and dates", exact: true })
    .click();
  await page.getByRole("button", { name: /Edit title for day 1:/ }).click();
  await page
    .getByRole("textbox", { name: "Day 1 title" })
    .fill("Arrival and free evening");
  await page.getByRole("textbox", { name: "Day 1 title" }).press("Enter");
  await page.reload();
  await expect(
    page.getByRole("button", {
      name: /Edit title for day 1: Arrival and free evening/,
    }),
  ).toBeVisible();
  expect(
    await page.evaluate(() => localStorage.getItem("parya.proposals.h.v1")),
  ).toBeNull();
  await page
    .getByRole("button", { name: "Add service to day 1", exact: true })
    .click();
  await page
    .getByRole("button", { name: /^Stay / })
    .first()
    .click();
  await page
    .getByRole("button", { name: "Create custom stay", exact: true })
    .click();
  await page
    .getByLabel("Service title", { exact: true })
    .fill("Seminyak hotel — supplier quote awaited");
  await page
    .getByLabel("Client description", { exact: true })
    .fill("Two rooms, breakfast, proper child bed and senior access.");
  await page.reload();
  await expect(page.getByLabel("Service title", { exact: true })).toHaveValue(
    "Seminyak hotel — supplier quote awaited",
  );
  await page
    .getByRole("button", { name: "Add stay service", exact: true })
    .click();
  await nav(page, "Costing");
  await expect(
    page.getByText("Needs quote / review", { exact: false }),
  ).toBeVisible();
  const pending = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0].days[0].services[0],
    key,
  );
  expect(pending.cost).toBe(0);
  expect(pending.price).toBe(0);
});
