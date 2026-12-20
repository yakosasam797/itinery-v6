import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const key = "parya.proposals.h.v1";
const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", { name, exact: true })
    .click();
async function open(page: Page, child = false) {
  await page.goto("/proposal.html?version=j&section=Costing");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page.evaluate(
    ({ key, child }) => {
      const rows = JSON.parse(localStorage.getItem(key)!);
      rows[0].start = "2026-10-15";
      if (child) {
        rows[0].travelers = 3;
        rows[0].children = 1;
        rows[0].operations.rooms[0].childAges = [7];
        rows[0].operations.rooms[0].childBeds = "Without bed";
      }
      localStorage.setItem(key, JSON.stringify(rows));
    },
    { key, child },
  );
  await page.reload();
  await nav(page, "Costing");
}
const editor = (page: Page) => page.locator(".pj-vendor-editor");
async function selectHotel(page: Page) {
  await page
    .getByRole("button", {
      name: "Edit rate for Check in to Alaya Resort Ubud",
      exact: true,
    })
    .click();
  await page
    .getByRole("combobox", { name: "Vendor rate card", exact: true })
    .selectOption("hill-retreat");
  await page
    .getByRole("combobox", { name: "Checkout day", exact: true })
    .selectOption("3");
}
test("J accommodation keeps source rates, nightly math, tax confirmation and supplier privacy connected", async ({
  page,
}) => {
  await open(page);
  await selectHotel(page);
  await expect(editor(page)).toContainText("RC-2026-0119");
  await expect(editor(page)).toContainText("Confirm supplier tax treatment");
  await expect(editor(page).locator(".pj-calculation-totals")).toContainText(
    "Not confirmed",
  );
  await page
    .getByRole("combobox", { name: "Supplier tax treatment", exact: true })
    .selectOption("Not applicable");
  await expect(editor(page).locator(".pj-calculation-totals")).toContainText(
    "11,600",
  );
  await expect(editor(page).locator(".pj-calculation-totals")).toContainText(
    "13,340",
  );
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await expect(page.locator(".pj-line-source").first()).toContainText(
    "RC-2026-0119",
  );
  await page.reload();
  const p = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    key,
  );
  const stay = p.days
    .flatMap((d: any) => d.services)
    .find((s: any) => s.type === "Stay");
  expect(p.operations.costings[stay.id].cardVersion).toBe(1);
  expect(stay.cost).toBe(11600);
  expect(stay.price).toBe(13340);
  await page
    .getByRole("button", {
      name: "Edit rate for Check in to Alaya Resort Ubud",
      exact: true,
    })
    .click();
  await page
    .getByRole("combobox", { name: "Meal plan", exact: true })
    .selectOption("AP");
  await expect(editor(page).locator(".pj-calculation-totals")).toContainText(
    "17,250",
  );
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await page
    .getByRole("button", { name: "Preview proposal", exact: true })
    .click();
  const preview = page.getByRole("dialog", {
    name: "Prepare the client proposal",
    exact: true,
  });
  await expect(preview).not.toContainText("RC-2026-0119");
  await expect(preview).not.toContainText("Supplier tax");
});
test("J missing child rates persist as unresolved and accept an explicit confirmed free rate", async ({
  page,
}) => {
  await open(page, true);
  await selectHotel(page);
  await page
    .getByRole("combobox", { name: "Supplier tax treatment", exact: true })
    .selectOption("Not applicable");
  await expect(editor(page)).toContainText(
    "Child 5–11 · Without bed: rate not supplied",
  );
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await expect(
    page.getByRole("complementary", { name: "Client quote", exact: true }),
  ).toContainText("Awaiting rates");
  await page.reload();
  await page
    .getByRole("button", {
      name: "Edit rate for Check in to Alaya Resort Ubud",
      exact: true,
    })
    .click();
  await page
    .getByLabel("Child 5–11 · Without bed · override rate (INR)", {
      exact: true,
    })
    .fill("0");
  await page
    .getByLabel("Child 5–11 · Without bed · override reason", { exact: true })
    .fill("Supplier confirmed child stays free without an extra bed.");
  await expect(editor(page).locator(".pj-cost-ready")).toBeVisible();
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await expect(
    page.getByRole("complementary", { name: "Client quote", exact: true }),
  ).not.toContainText("Awaiting rates");
  const record = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    key,
  );
  expect(Object.values(record.operations.costings)[0]).toMatchObject({
    overrides: {
      "child-without": {
        amount: 0,
        reason: "Supplier confirmed child stays free without an extra bed.",
      },
    },
  });
});
test("J transport and activity use the appropriate supplier unit, capacity and charges", async ({
  page,
}) => {
  await open(page);
  await page.getByRole("tab", { name: /Transport/ }).click();
  await page
    .getByRole("button", {
      name: "Edit rate for Airport to Ubud, at your pace",
      exact: true,
    })
    .click();
  await page
    .getByRole("combobox", { name: "Vendor rate card", exact: true })
    .selectOption("kochi-transfers");
  await page
    .getByRole("combobox", { name: "Supplier tax treatment", exact: true })
    .selectOption("Not applicable");
  await page.getByLabel("Pickup time", { exact: true }).fill("23:00");
  await expect(editor(page).locator(".pj-calculation-totals")).toContainText(
    "2,645",
  );
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await page.getByRole("tab", { name: /Activities/ }).click();
  await page
    .getByRole("button", {
      name: "Edit rate for Tegalalang & Tirta Empul discovery",
      exact: true,
    })
    .click();
  await page
    .getByRole("combobox", { name: "Vendor rate card", exact: true })
    .selectOption("backwater-kayak");
  await page
    .getByRole("combobox", { name: "Activity pricing option", exact: true })
    .selectOption("tandem");
  await page.getByLabel("Sessions", { exact: true }).fill("2");
  await page
    .getByRole("combobox", { name: "Supplier tax treatment", exact: true })
    .selectOption("Added");
  await page.getByLabel("Supplier tax (%)", { exact: true }).fill("18");
  await expect(editor(page).locator(".pj-calculation-totals")).toContainText(
    "8,496",
  );
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await page.reload();
  await page.getByRole("tab", { name: /Activities/ }).click();
  await expect(page.getByRole("tabpanel")).toContainText("RC-ACT-KAYAK-TRAIL");
});
test("J costing guards unsaved drafts, fits phones and keeps its refined Overview and header usable without a Settings tab", async ({
  page,
}) => {
  await open(page);
  await selectHotel(page);
  await nav(page, "Overview");
  const guard = page.getByRole("dialog", {
    name: "Leave unsaved costing changes?",
    exact: true,
  });
  await expect(guard).toBeVisible();
  await guard
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await expect(
    page.getByRole("combobox", { name: "Vendor rate card", exact: true }),
  ).toHaveValue("hill-retreat");
  await page
    .getByRole("combobox", { name: "Supplier tax treatment", exact: true })
    .selectOption("Not applicable");
  for (const width of [1617, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page
        .locator(".pi-page")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  for (const theme of ["light", "dark"]) {
    await page
      .locator(".pt-theme")
      .evaluate((el, theme) => el.setAttribute("data-theme", theme), theme);
    const r = await new AxeBuilder({ page })
      .include(".pj-operational-costing")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(r.violations).toEqual([]);
  }
  await page.getByRole("button", { name: "Save costing", exact: true }).click();
  await nav(page, "Overview");
  await expect(
    page
      .getByRole("navigation", { name: "Proposal sections" })
      .getByRole("button", { name: "Settings", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Trip plan summary" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Edit travellers and rooms", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Travelers & proposal details",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Back to overview", exact: true })
    .click();
  for (const width of [1617, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    expect(
      await page
        .locator(".pj-overview")
        .evaluate((el) => el.scrollWidth <= el.clientWidth + 1),
    ).toBe(true);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  for (const theme of ["light", "dark"]) {
    await page
      .locator(".pt-theme")
      .evaluate((el, theme) => el.setAttribute("data-theme", theme), theme);
    const r = await new AxeBuilder({ page })
      .include(".pj-shell")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(r.violations).toEqual([]);
  }
});
