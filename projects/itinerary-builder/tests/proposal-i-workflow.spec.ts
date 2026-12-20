import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version I retired; maps to J since 5308be66");
const key = "parya.proposals.h.v1";
async function open(page: Page, tab = "Itinerary") {
  await page.goto(`/proposal.html?version=i&section=${tab}`);
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await nav(page, tab);
}
async function nav(page: Page, name: string) {
  await page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole(
      "button",
      name === "Itinerary" ? { name: /^Itinerary/ } : { name, exact: true },
    )
    .click();
}
test("I removes individual duplicate services from the icon badge, confirms, updates costing and keeps the itinerary full width", async ({
  page,
}) => {
  await open(page);
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    const p = rows[0];
    const stay = p.days[0].services.find((s: any) => s.type === "Stay");
    const duplicate = { ...stay, id: "duplicate-stay" };
    p.days[0].services.push(duplicate);
    p.operations.rates[duplicate.id] = "Priced";
    p.pricing = {
      taxPercent: 0,
      marginMode: "service",
      marginPercent: 0,
      serviceMargins: { [duplicate.id]: 10 },
    };
    localStorage.setItem(key, JSON.stringify(rows));
  }, key);
  await page.reload();
  const day = page.locator(".pf-day").first();
  const remove = day.getByRole("button", {
    name: "Remove service: Check in to Alaya Resort Ubud",
    exact: true,
  });
  await expect(remove).toHaveCount(2);
  await expect(
    page.getByRole("complementary", {
      name: "Proposal pricing summary",
      exact: true,
    }),
  ).toHaveCount(0);
  await expect(page.locator(".pf-price-column")).toHaveCount(0);
  await remove.nth(1).click();
  let confirm = page.getByRole("dialog", {
    name: "Remove Check in to Alaya Resort Ubud?",
    exact: true,
  });
  await confirm
    .getByRole("button", { name: "Keep service", exact: true })
    .click();
  await expect(remove).toHaveCount(2);
  await remove.nth(1).click();
  confirm = page.getByRole("dialog", {
    name: "Remove Check in to Alaya Resort Ubud?",
    exact: true,
  });
  await confirm
    .getByRole("button", { name: "Remove service", exact: true })
    .click();
  await expect(remove).toHaveCount(1);
  await expect(
    day.getByRole("button", { name: "Add service to day 1", exact: true }),
  ).toBeFocused();
  await expect(page.locator(".pi-record-header")).toContainText("85,700");
  const p = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    key,
  );
  expect(p.days[0].services.some((s: any) => s.id === "duplicate-stay")).toBe(
    false,
  );
  expect(p.operations.rates["duplicate-stay"]).toBeUndefined();
  expect(p.pricing.serviceMargins["duplicate-stay"]).toBeUndefined();
  await page.reload();
  await expect(day.locator(".pi-service-tile-wrap")).toHaveCount(3);
  await day
    .getByRole("button", { name: "Add service to day 1", exact: true })
    .click();
  const picker = page.getByRole("dialog", {
    name: "Add a service",
    exact: true,
  });
  const colors = await picker
    .locator(".pe-service-types > div > button > span")
    .evaluateAll((els) =>
      els.map((el) => ({
        bg: getComputedStyle(el).backgroundColor,
        color: getComputedStyle(el).color,
      })),
    );
  expect(new Set(colors.map((c) => c.bg))).toHaveProperty("size", 1);
  expect(new Set(colors.map((c) => c.color))).toHaveProperty("size", 1);
});
test("I preparation is a page and only client preview opens a modal with desktop/mobile layouts", async ({
  page,
}) => {
  await open(page, "Preview");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Prepare client proposal", exact: true }),
  ).toBeVisible();
  await page.locator(".pi-preview-details > summary").click();
  await page
    .getByRole("textbox", { name: "Client introduction", exact: true })
    .fill("A private journey for your family.");
  await page.reload();
  await page.locator(".pi-preview-details > summary").click();
  await expect(
    page.getByRole("textbox", { name: "Client introduction", exact: true }),
  ).toHaveValue("A private journey for your family.");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  const modal = page.getByRole("dialog", {
    name: "Draft client preview",
    exact: true,
  });
  await expect(modal).toBeVisible();
  const devices = modal.getByRole("group", {
    name: "Client preview device",
    exact: true,
  });
  await expect(
    devices.getByRole("button", { name: "Desktop", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  const desktop = (await modal.locator(".pf-client-paper").boundingBox())!;
  expect(desktop.width).toBeGreaterThan(800);
  await expect(modal.locator(".fcp-document")).toBeVisible();
  await expect(
    modal.getByRole("button", { name: "Approve proposal", exact: true }),
  ).toBeDisabled();
  await expect(modal.locator(".fcp-document")).toContainText(
    "A private journey for your family.",
  );
  await devices.getByRole("button", { name: "Mobile", exact: true }).click();
  const mobile = (await modal.locator(".pf-client-paper").boundingBox())!;
  expect(mobile.width).toBeLessThanOrEqual(390);
  const bar = (await modal.locator(".fcp-mobile-review").boundingBox())!;
  expect(Math.abs(bar.width - mobile.width)).toBeLessThan(2);
  expect(Math.abs(bar.x - mobile.x)).toBeLessThan(2);
  await expect(
    devices.getByRole("button", { name: "Mobile", exact: true }),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(modal).not.toContainText("Supplier costs");
  await expect(modal).not.toContainText("operations notes");
  await modal
    .getByRole("button", { name: "Back to presentation", exact: true })
    .click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("textbox", { name: "Client introduction", exact: true }),
  ).toBeVisible();
  await nav(page, "Itinerary");
  await expect(
    page.getByRole("button", { name: "Preview proposal", exact: true }),
  ).toHaveCount(0);
  await nav(page, "Preview");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(
    page.getByRole("region", { name: "Prepare client proposal", exact: true }),
  ).toBeVisible();
});
test("I uses design-system recent activity with actor columns and retains complete searchable history", async ({
  page,
}) => {
  await open(page, "Activity");
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    rows[0].operations.events = Array.from({ length: 8 }, (_, i) => ({
      id: `history-${i}`,
      title: `Recorded update ${i + 1}`,
      note: `Actual event context ${i + 1}`,
      actor: i % 2 ? "Priya Nair" : "Demo Owner",
      at: `2026-11-02T10:${String(i).padStart(2, "0")}:00Z`,
    }));
    localStorage.setItem(key, JSON.stringify(rows));
  }, key);
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Recent activity", exact: true }),
  ).toBeVisible();
  await expect(
    page.locator(".pt-activity-timeline--columns .pt-activity-row"),
  ).toHaveCount(4);
  await expect(page.locator(".pt-activity-actor").first()).toContainText(
    "Priya Nair",
  );
  await page
    .getByRole("button", { name: "View all activity", exact: true })
    .click();
  await expect(
    page.locator(".pt-activity-timeline--columns .pt-activity-row"),
  ).toHaveCount(8);
  await page
    .getByRole("searchbox", { name: "Search proposal activity", exact: true })
    .fill("Recorded update 1");
  await expect(
    page.locator(".pt-activity-timeline--columns .pt-activity-row"),
  ).toHaveCount(1);
  await expect(page.locator(".pt-activity-description")).toContainText(
    "Actual event context 1",
  );
  await expect(
    page
      .getByRole("navigation", { name: "Proposal sections" })
      .getByRole("button", { name: "Settings", exact: true }),
  ).toHaveCount(0);
  await nav(page, "Overview");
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
  await expect(
    page.getByRole("region", { name: "Proposal overview", exact: true }),
  ).toBeVisible();
});
test("I revised itinerary, presentation, client modal and activity fit mobile and remain keyboard accessible", async ({
  page,
}) => {
  await open(page);
  for (const width of [1617, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const tab of ["Itinerary", "Preview", "Activity"]) {
      await nav(page, tab);
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
  }
  for (const tab of ["Itinerary", "Preview", "Activity"]) {
    await nav(page, tab);
    for (const theme of ["light", "dark"]) {
      await page
        .locator(".pt-theme")
        .evaluate((el, theme) => el.setAttribute("data-theme", theme), theme);
      const result = await new AxeBuilder({ page })
        .include(".pi-shell .pt-shell-content")
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze();
      expect(result.violations).toEqual([]);
    }
  }
  await nav(page, "Preview");
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  for (const name of ["Desktop", "Mobile"]) {
    await page
      .getByRole(
        "button",
        name === "Itinerary" ? { name: /^Itinerary/ } : { name, exact: true },
      )
      .click();
    const result = await new AxeBuilder({ page })
      .include(".pi-client-preview-dialog")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(result.violations).toEqual([]);
  }
});
