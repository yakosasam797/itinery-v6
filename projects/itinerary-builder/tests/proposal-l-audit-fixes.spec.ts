import { test, expect, type Page, type Locator } from "@playwright/test";

const key = "parya.proposals.l.v1";
const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", {
      name: name === "Itinerary" ? /^Itinerary/ : name,
      exact: name !== "Itinerary",
    })
    .click();
async function open(page: Page, plan = false) {
  await page.goto("/proposal.html?version=l&section=Overview");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  if (plan)
    await page
      .getByRole("button", { name: "Apply Bali service plan from inventory" })
      .click();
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

test("L resumes the same new requirements draft after Cancel, reopening and refresh", async ({
  page,
}) => {
  await page.goto("/proposal.html?version=l");
  const start = async () => {
    await page
      .getByRole("button", {
        name: "Create proposal for Rahul Sharma",
        exact: true,
      })
      .click();
    await page.getByRole("button", { name: /Create from scratch/ }).click();
  };
  await start();
  const setup = page.getByRole("dialog", {
    name: "Trip requirements",
    exact: true,
  });
  await setup
    .getByLabel("Proposal title", { exact: true })
    .fill("Retained Bali family requirements");
  for (const [i, name, age] of [
    [1, "Rahul Sharma", 38],
    [2, "Priya Sharma", 36],
    [3, "Rahul's mother", 62],
    [4, "Aarav Sharma", 8],
  ] as const) {
    await setup.getByLabel(`Traveller ${i} name`, { exact: true }).fill(name);
    await setup
      .getByLabel(`Traveller ${i} age`, { exact: true })
      .fill(String(age));
  }
  await setup
    .getByLabel("Traveller 3 dietary / mobility needs", { exact: true })
    .fill("Vegetarian; avoid climbing");
  await setup
    .getByLabel("Traveller 3 room", { exact: false })
    .selectOption({ label: "Room 2" });
  await setup.getByRole("button", { name: /^Advanced itinerary/ }).click();
  const id = await page.evaluate(
    () => JSON.parse(localStorage.getItem("parya.l.creation.QRY-L-BALI")!).id,
  );
  await setup.getByRole("button", { name: "Cancel", exact: true }).click();
  await start();
  await expect(setup.getByLabel("Proposal title", { exact: true })).toHaveValue(
    "Retained Bali family requirements",
  );
  await page.reload();
  await expect(setup).toBeVisible();
  await expect(setup).toContainText("QRY-L-BALI");
  await expect(
    setup.getByLabel("Traveller 2 name", { exact: true }),
  ).toHaveValue("Priya Sharma");
  await expect(
    setup.getByLabel("Traveller 3 age", { exact: true }),
  ).toHaveValue("62");
  await expect(
    setup.getByLabel("Traveller 3 room", { exact: false }),
  ).toHaveValue(
    (await setup
      .getByLabel("Traveller 3 room", { exact: false })
      .locator('option:has-text("Room 2")')
      .getAttribute("value")) || "",
  );
  await expect(
    setup.getByLabel("Traveller 3 dietary / mobility needs", { exact: true }),
  ).toHaveValue("Vegetarian; avoid climbing");
  await expect(
    setup.getByRole("button", { name: /^Advanced itinerary/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await setup
    .getByRole("button", { name: "Create proposal", exact: true })
    .click();
  await expect(setup).toHaveCount(0);
  expect(new URL(page.url()).searchParams.get("proposal")).toBe(id);
  const saved = await page.evaluate(
    ({ key, id }) => ({
      p: JSON.parse(localStorage.getItem(key)!).find((p: any) => p.id === id),
      pending: localStorage.getItem("parya.l.creation.QRY-L-BALI"),
    }),
    { key, id },
  );
  expect(saved.p.l.travellers.map((t: any) => t.age)).toEqual([38, 36, 62, 8]);
  expect(saved.p.l.rooms[1].travellerIds).toEqual([saved.p.l.travellers[2].id]);
  expect(saved.pending).toBeNull();
});

test("L blocks a costing bed downgrade without relying on dietary or mobility notes", async ({
  page,
}) => {
  await open(page, true);
  await page.getByRole("button", { name: "Edit trip", exact: true }).click();
  const setup = page.getByRole("dialog", {
    name: "Edit trip details",
    exact: true,
  });
  await setup
    .getByLabel("Traveller 4 dietary / mobility needs", { exact: true })
    .fill("Vegetarian; proper extra bed");
  await setup
    .getByRole("button", { name: "Save trip details", exact: true })
    .click();
  await nav(page, "Costing");
  await page
    .getByRole("button", { name: "Edit costing", exact: true })
    .first()
    .click();
  await page
    .getByLabel("Aarav Sharma child option", { exact: false })
    .selectOption("Without bed");
  await expect(page.getByText(/requires a proper bed/)).toBeVisible();
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await page
    .getByLabel("I reviewed the saved rates, dates, party and terms")
    .check();
  await page.getByRole("button", { name: "Save pricing & terms" }).click();
  await nav(page, "Overview");
  await expect(
    page.getByRole("button", { name: "Create version", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByText(
      /Seminyak Family Resort: Aarav Sharma requires a proper bed/,
    ),
  ).toBeVisible();
});

test("L Vendors opens the workspace placeholder without leaving the proposal", async ({
  page,
}) => {
  await open(page);
  const proposal = page.url();
  await page
    .getByRole("navigation", { name: "Main", exact: true })
    .getByRole("button", { name: "Vendors", exact: true })
    .click();
  const modal = page.getByRole("dialog", { name: "Vendors", exact: true });
  await expect(modal).toContainText("Vendors is outside this itinerary preview");
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await expect(page).toHaveURL(proposal);
});

test("L keeps Bengaluru endpoints when the departure-day place changes to Ubud", async ({
  page,
}) => {
  await open(page);
  await nav(page, "Itinerary");
  await page
    .getByRole("button", { name: "Edit route and dates", exact: true })
    .click();
  const route = page.getByRole("dialog", {
    name: "Route and dates",
    exact: true,
  });
  await city(page, route, "End city", "Bengaluru");
  await route.getByRole("button", { name: "Save route", exact: true }).click();
  await page.getByRole("button", { name: "Edit day 7", exact: true }).click();
  const day = page.getByRole("dialog", { name: "Edit day 7", exact: true });
  await day.getByLabel("Place", { exact: true }).fill("Ubud");
  await day.getByRole("button", { name: "Save day", exact: true }).click();
  await page.reload();
  const summary = page.getByRole("region", { name: "Trip route", exact: true });
  await expect(summary.locator("li").first()).toContainText("Bengaluru");
  await expect(summary.locator("li").last()).toContainText("Bengaluru");
  await expect(summary).toContainText("Final day in Ubud");
  await page
    .getByRole("button", { name: "Edit route and dates", exact: true })
    .click();
  await expect(
    route.getByLabel("End city", { exact: false }).first(),
  ).toContainText("Bengaluru");
  await route.getByRole("button", { name: "Save route", exact: true }).click();
  const p = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    key,
  );
  expect(p.days[6].location).toBe("Ubud");
  expect(p.route.endCity).toBe("Bengaluru");
});

test("L defaults services to time order and saves a deliberate custom order", async ({
  page,
}) => {
  await open(page, true);
  await nav(page, "Itinerary");
  const firstDay = page.locator(".pf-day").first();
  const tiles = firstDay.locator(".pf-service-tile strong");
  await expect(tiles).toHaveText([
    "Private airport → Seminyak transfer",
    "Bengaluru ↔ Bali — return economy",
    "Seminyak Family Resort",
  ]);
  await firstDay
    .getByRole("button", { name: /Edit service: Seminyak Family Resort/ })
    .click();
  const editor = page.getByRole("dialog", {
    name: "Edit service",
    exact: true,
  });
  await editor
    .getByLabel("Day service order", { exact: false })
    .selectOption("manual");
  await editor
    .getByLabel("Position in day", { exact: false })
    .selectOption("0");
  await editor
    .getByRole("button", { name: "Save service", exact: true })
    .click();
  await page.reload();
  await expect(tiles.first()).toHaveText("Seminyak Family Resort");
  await firstDay
    .getByRole("button", { name: /Edit service: Seminyak Family Resort/ })
    .click();
  await expect(
    editor.getByLabel("Day service order", { exact: false }),
  ).toHaveValue("manual");
  await editor
    .getByLabel("Day service order", { exact: false })
    .selectOption("chronological");
  await editor
    .getByRole("button", { name: "Save service", exact: true })
    .click();
  await expect(tiles.first()).toHaveText("Private airport → Seminyak transfer");
});
