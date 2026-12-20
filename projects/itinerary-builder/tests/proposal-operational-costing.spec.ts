import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version I retired; maps to J since 5308be66");
const key = "parya.proposals.h.v1";
const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Proposal sections", exact: true })
    .getByRole("button", name==="Itinerary"?{name:/^Itinerary/}:{name,exact:true})
    .click();
async function open(page: Page, start = "2026-10-12", child = false) {
  await page.goto("/proposal.html?version=i&section=Costing");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page.evaluate(
    ({ key, start, child }) => {
      const rows = JSON.parse(localStorage.getItem(key)!);
      rows[0].start = start;
      if (child) {
        rows[0].travelers = 3;
        rows[0].children = 1;
        rows[0].operations.rooms[0].childAges = [8];
      }
      localStorage.setItem(key, JSON.stringify(rows));
    },
    { key, start, child },
  );
  await page.reload();
  await nav(page, "Costing");
}
const editor = (page: Page) => page.locator(".pi-detailed-editor");
async function selectCard(page: Page, category: string, id: string) {
  await page.getByRole("tab", { name: new RegExp("^" + category) }).click();
  await page
    .getByRole("button", { name: /^Edit rate for/ })
    .first()
    .click();
  await page
    .getByRole("combobox", { name: "Vendor rate card", exact: true })
    .selectOption(id);
}
async function confirm(
  page: Page,
  kind: "Stay" | "Transfer" | "Experience" | "Visa",
) {
  await page
    .getByLabel("Supplier confirmation reference", { exact: true })
    .fill("Vendor quote Q-127, confirmed for this arrangement");
  await page
    .getByLabel(
      "Supplier confirmed these rates and charges for this service and location",
      { exact: true },
    )
    .check();
  await page
    .getByLabel(
      kind === "Experience"
        ? "Supplier confirmed the requested session"
        : kind === "Visa"
          ? "Vendor confirmed processing for this application"
          : "Supplier confirmed availability for these dates",
      { exact: true },
    )
    .check();
}
async function noTax(page: Page) {
  await page
    .getByRole("combobox", { name: "Supplier tax treatment", exact: true })
    .selectOption("Not applicable");
  await page
    .getByLabel("Supplier tax confirmation / policy", { exact: true })
    .fill("Supplier confirms no additional tax, Q-127");
}
test("I costs rooms and nights across seasons, saves source details, and keeps frozen customer quotes private and immutable", async ({
  page,
}) => {
  await open(page, "2026-12-18", true);
  await selectCard(page, "Hotels", "rc-acc-2627");
  await page
    .getByRole("combobox", { name: "Checkout day", exact: true })
    .selectOption("4");
  await page
    .getByRole("combobox", { name: "Confirmed weekend days", exact: true })
    .selectOption("Fri/Sat");
  await page
    .getByLabel("Weekend rule confirmation", { exact: true })
    .fill("Vendor confirms Fri/Sat, Q-127");
  await expect(editor(page).locator(".pi-supplier-totals")).toContainText(
    "26,300",
  );
  await expect(editor(page)).toContainText(
    "Included in rates · no extra charge",
  );
  await confirm(page, "Stay");
  await expect(editor(page).locator(".pi-cost-ready")).toBeVisible();
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await page.reload();
  await nav(page, "Costing");
  const saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    key,
  );
  const stay = saved.days
    .flatMap((d: any) => d.services)
    .find((s: any) => s.type === "Stay");
  expect(stay.cost).toBe(26300);
  expect(stay.price).toBe(30245);
  expect(saved.operations.costings[stay.id].detail.weekendEvidence).toContain(
    "Fri/Sat",
  );
  await page
    .getByRole("combobox", { name: "Costing status", exact: true })
    .selectOption("Calculated");
  await expect(page.locator(".pi-cost-line")).toHaveCount(1);
  await page
    .getByRole("searchbox", { name: "Search service costing", exact: true })
    .fill("RC-2026-0114");
  await expect(page.locator(".pi-cost-line")).toHaveCount(1);
  await nav(page, "Overview");
  await page
    .getByRole("button", { name: "Create version", exact: true })
    .click();
  const customer = page.getByRole("dialog", {
    name: "Customer version 1",
    exact: true,
  });
  await expect(customer).toBeVisible();
  await expect(customer).not.toContainText("Q-127");
  await expect(customer).not.toContainText("RC-2026-0114");
  await expect(customer).not.toContainText("Weekend rule");
  await page
    .getByRole("button", { name: "Close Customer version 1", exact: true })
    .click();
  const frozen = await page.evaluate(
    (key) =>
      JSON.parse(localStorage.getItem(key)!)[0].operations.versions[0].document,
    key,
  );
  await nav(page, "Costing");
  await page
    .getByRole("button", { name: /^Edit rate for/ })
    .first()
    .click();
  await page
    .getByRole("combobox", { name: "Meal plan", exact: true })
    .selectOption("CP");
  await expect(
    page.getByLabel(
      "Supplier confirmed these rates and charges for this service and location",
      { exact: true },
    ),
  ).not.toBeChecked();
  await confirm(page, "Stay");
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  expect(
    await page.evaluate(
      (key) =>
        JSON.parse(localStorage.getItem(key)!)[0].operations.versions[0]
          .document,
      key,
    ),
  ).toEqual(frozen);
  const savedCosting = await page.evaluate(
    ({ key, id }) =>
      JSON.parse(localStorage.getItem(key)!)[0].operations.costings[id],
    { key, id: stay.id },
  );
  await page
    .getByRole("button", {
      name: "Version J Day banners & itinerary timeline",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /^Edit rate for/ }).first().click();
  await expect(editor(page)).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Vendor rate card", exact: true }),
  ).toHaveValue("rc-acc-2627");
  await expect(
    page.getByRole("combobox", { name: "Confirmed weekend days", exact: true }),
  ).toHaveValue("Fri/Sat");
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  expect(
    await page.evaluate(
      ({ key, id }) =>
        JSON.parse(localStorage.getItem(key)!)[0].operations.costings[id],
      { key, id: stay.id },
    ),
  ).toEqual(savedCosting);
});
test("I persists a refused blackout as a draft, exposes review issues and does not issue a customer version", async ({
  page,
}) => {
  await open(page, "2026-12-24");
  await selectCard(page, "Hotels", "rc-acc-2627");
  await page
    .getByRole("combobox", { name: "Checkout day", exact: true })
    .selectOption("4");
  await expect(editor(page)).toContainText("hard blackout");
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await expect(page.locator(".pi-cost-line").first()).toContainText(
    "Cannot sell",
  );
  await expect(
    page.getByRole("complementary", { name: "Client quote" }),
  ).toContainText("Awaiting rates");
  await page.reload();
  await nav(page, "Costing");
  await page
    .getByRole("button", { name: "Review issues", exact: true })
    .click();
  await expect(editor(page)).toContainText("25 Dec 2026");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await nav(page, "Overview");
  await expect(
    page.getByRole("button", { name: "Create version", exact: true }),
  ).toBeDisabled();
});
test("I transport uses daily km minima and driver charges, supplier tax and one service markup, with circuit pricing kept separate", async ({
  page,
}) => {
  await open(page);
  await selectCard(page, "Transport", "rc-kerala-private-hire");
  await page
    .getByRole("combobox", { name: "Transport pricing method", exact: true })
    .selectOption("Outstation");
  await page
    .getByRole("combobox", { name: "Vehicle category", exact: true })
    .selectOption("MUV");
  await page
    .getByRole("combobox", { name: "End day · inclusive", exact: true })
    .selectOption("3");
  await page
    .getByLabel("Pickup location", { exact: true })
    .fill("Kochi airport");
  await page
    .getByLabel("Final drop location", { exact: true })
    .fill("Kerala circuit hotel");
  await page.getByLabel("Pickup time", { exact: true }).fill("09:00");
  await page
    .getByLabel("Supplier minimum km / day · 0 if none", { exact: true })
    .fill("250");
  await page.getByLabel("Day 1 planned km", { exact: true }).fill("100");
  await page.getByLabel("Day 2 planned km", { exact: true }).fill("300");
  await page.getByLabel("Day 3 planned km", { exact: true }).fill("200");
  await page
    .getByText("Charge treatments & inclusions", { exact: true })
    .click();
  await page
    .getByRole("combobox", { name: "Driver allowance treatment", exact: true })
    .selectOption("Fixed");
  await page
    .getByLabel("Driver allowance rate (INR)", { exact: true })
    .fill("400");
  await page
    .getByLabel("Driver allowance confirmation", { exact: true })
    .fill("Q-127: INR 400 per vehicle-day");
  await page
    .getByRole("combobox", { name: "Supplier tax treatment", exact: true })
    .selectOption("Added");
  await page
    .getByLabel(
      "Supplier tax (%) · leave blank if included without breakdown",
      { exact: true },
    )
    .fill("5");
  await page
    .getByLabel("Supplier tax confirmation / policy", { exact: true })
    .fill("Supplier quote Q-127 confirms 5% added tax");
  await confirm(page, "Transfer");
  await expect(editor(page).locator(".pi-supplier-totals")).toContainText(
    "18,060",
  );
  await expect(editor(page).locator(".pi-supplier-totals")).toContainText(
    "20,769",
  );
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await page.reload();
  await nav(page, "Costing");
  await page.getByRole("tab", { name: /^Transport/ }).click();
  await page
    .getByRole("button", { name: /^Edit rate for/ })
    .first()
    .click();
  await page
    .getByRole("combobox", { name: "Transport pricing method", exact: true })
    .selectOption("Whole trip");
  await page.getByLabel("Vehicles", { exact: true }).fill("2");
  await expect(editor(page).locator(".pi-supplier-totals")).toContainText(
    "44,400",
  );
  await expect(editor(page)).toContainText(
    "without a second multiplication by 3 days",
  );
  await expect(
    page.getByLabel("Supplier confirmed availability for these dates", {
      exact: true,
    }),
  ).not.toBeChecked();
});
test("I activity capacity, booked sessions and duplicate transfer handling remain connected to the saved quote", async ({
  page,
}) => {
  await open(page, "2026-10-12", true);
  await selectCard(page, "Activities", "rc-act-kayak-trail");
  await page
    .getByRole("combobox", { name: "Activity pricing option", exact: true })
    .selectOption("tandem");
  await page.getByLabel("Supplier units", { exact: true }).fill("1");
  await expect(editor(page)).toContainText("2 places for 3 participants");
  await page.getByLabel("Supplier units", { exact: true }).fill("2");
  await page
    .getByLabel("Requested session", { exact: true })
    .fill("09:00–11:00 · 2-hour session");
  await page
    .getByLabel("This activity requires a transfer", { exact: true })
    .check();
  await expect(editor(page)).toContainText(
    "Activity transfer · supplier rate not supplied",
  );
  await page
    .getByLabel("Transfer already costed elsewhere", { exact: true })
    .check();
  await noTax(page);
  await confirm(page, "Experience");
  await expect(editor(page).locator(".pi-supplier-totals")).toContainText(
    "7,200",
  );
  await expect(editor(page).locator(".pi-cost-ready")).toBeVisible();
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await page.reload();
  await nav(page, "Costing");
  await page.getByRole("tab", { name: /^Activities/ }).click();
  await expect(page.getByRole("tabpanel")).toContainText("RC-ACT-KAYAK-TRAIL");
});
test("I visa uses a separate application date, period fees, applicant counts and missing biometrics", async ({
  page,
}) => {
  await open(page, "2026-10-12");
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    const p = rows[0];
    p.days[0].services.push({
      ...p.days[0].services[0],
      id: "visa-service",
      type: "Visa",
      title: "UAE visa application",
      description: "Tourist visa processing",
    });
    localStorage.setItem(key, JSON.stringify(rows));
  }, key);
  await page.reload();
  await nav(page, "Costing");
  await selectCard(page, "Visa", "rc-visa-uae");
  await page.getByLabel("Application date", { exact: true }).fill("2026-07-01");
  await page
    .getByRole("combobox", { name: "Passport nationality", exact: true })
    .selectOption("Indian");
  await page.getByLabel("Application country", { exact: true }).fill("India");
  await noTax(page);
  await confirm(page, "Visa");
  await expect(editor(page).locator(".pi-supplier-totals")).toContainText(
    "17,600",
  );
  await expect(editor(page).locator(".pi-cost-ready")).toBeVisible();
  await page
    .getByRole("combobox", { name: "Visa product", exact: true })
    .selectOption("90");
  await expect(editor(page)).toContainText(
    "Biometrics · announced: rate not supplied",
  );
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await expect(page.getByRole("tabpanel")).toContainText("Needs rate");
  await page.reload();
  await nav(page, "Costing");
  await page.getByRole("tab", { name: /^Visa/ }).click();
  await page
    .getByRole("button", { name: /^Edit rate for/ })
    .first()
    .click();
  await expect(
    page.getByLabel("Application date", { exact: true }),
  ).toHaveValue("2026-07-01");
});
test("I detailed costing is responsive and has accessible controls in both themes, while keeping unsaved edits guarded", async ({
  page,
}) => {
  await open(page);
  await selectCard(page, "Hotels", "rc-acc-2627");
  await page
    .getByRole("combobox", { name: "Checkout day", exact: true })
    .selectOption("3");
  await nav(page, "Itinerary");
  const guard = page.getByRole("dialog", {
    name: "Leave unsaved costing changes?",
    exact: true,
  });
  await expect(guard).toBeVisible();
  await guard
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await page
        .locator(".pi-detailed-editor")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
  }
  for (const theme of ["light", "dark"]) {
    await page
      .locator(".pt-theme")
      .evaluate((el, theme) => el.setAttribute("data-theme", theme), theme);
    const result = await new AxeBuilder({ page })
      .include(".pi-detailed-costing")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(result.violations).toEqual([]);
  }
  await page
    .locator(".pt-theme")
    .evaluate((el) => el.setAttribute("data-theme", "light"));
  await page.setViewportSize({ width: 1617, height: 995 });
  await page.locator(".pi-page").evaluate((el) => (el.scrollTop = 0));
  await page.screenshot({ path: "design/qa/i-costing-overview.png" });
  await page.locator(".pi-linked-rate").scrollIntoViewIfNeeded();
  await page.screenshot({ path: "design/qa/i-costing-requirements.png" });
});
