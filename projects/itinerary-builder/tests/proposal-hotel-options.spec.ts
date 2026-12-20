import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version I retired; maps to J since 5308be66");
const key = "parya.proposals.h.v1";

test("I fetches a hotel's saved card on insertion and changes room and meal variants in costing", async ({
  page,
}) => {
  await page.goto("/proposal.html?version=i&section=Itinerary");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    rows[0].start = "2026-10-12";
    localStorage.setItem(key, JSON.stringify(rows));
  }, key);
  await page.reload();
  const nav = (name: string) =>
    page
      .getByRole("navigation", { name: "Proposal sections" })
      .getByRole(
        "button",
        name === "Itinerary" ? { name: /^Itinerary/ } : { name, exact: true },
      )
      .click();
  await nav("Itinerary");
  await page
    .getByRole("button", { name: "Add service to day 1", exact: true })
    .click();
  const picker = page.getByRole("dialog", {
    name: "Add a service",
    exact: true,
  });
  await picker.locator('[data-type="Stay"]').click();
  await picker
    .getByRole("button", {
      name: "Add service: Example Hospitality accommodation",
      exact: true,
    })
    .click();
  let saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    key,
  );
  const stay = saved.days[0].services.find(
    (s: any) => s.title === "Example Hospitality accommodation",
  );
  expect(saved.operations.costings[stay.id].cardId).toBe("rc-acc-2627");
  expect(saved.operations.costings[stay.id].startDay).toBe(1);
  expect(saved.operations.costings[stay.id].endDay).toBe(3);
  expect(saved.operations.rates[stay.id]).toBe("Unpriced");
  await nav("Costing");
  const options = page.getByRole("region", {
    name: "Hotel rate options for Example Hospitality accommodation",
    exact: true,
  });
  await expect(
    options.getByRole("combobox", { name: "Room category", exact: true }),
  ).toHaveValue("Garden View");
  await expect(
    options.getByRole("combobox", { name: "Hotel meal plan", exact: true }),
  ).toHaveValue("EP");
  await expect(options).toContainText("1 room × 2 nights");
  const before = await options.locator(".ph-hotel-context").innerText();
  await options
    .getByRole("combobox", { name: "Room category", exact: true })
    .selectOption("Lake View Suite");
  await options
    .getByRole("combobox", { name: "Hotel meal plan", exact: true })
    .selectOption("AP");
  await expect(options.locator(".ph-hotel-context")).not.toHaveText(before);
  await expect(
    options.getByRole("button", { name: "Apply hotel options", exact: true }),
  ).toBeVisible();
  await nav("Activity");
  const guard = page.getByRole("dialog", {
    name: "Leave unsaved costing changes?",
    exact: true,
  });
  await guard
    .getByRole("button", { name: "Keep editing", exact: true })
    .click();
  await options
    .getByRole("button", { name: "Apply hotel options", exact: true })
    .click();
  await page.reload();
  await expect(
    options.getByRole("combobox", { name: "Room category", exact: true }),
  ).toHaveValue("Lake View Suite");
  await expect(
    options.getByRole("combobox", { name: "Hotel meal plan", exact: true }),
  ).toHaveValue("AP");
  saved = await page.evaluate(
    (key) => JSON.parse(localStorage.getItem(key)!)[0],
    key,
  );
  expect(saved.operations.facts[stay.id].roomType).toBe("Lake View Suite");
  expect(saved.operations.facts[stay.id].mealPlan).toBe("AP");
  expect(saved.operations.costings[stay.id].detail.rateConfirmed).toBe(false);
  await options
    .getByRole("combobox", { name: "Hotel meal plan", exact: true })
    .selectOption("CP");
  await options
    .getByRole("button", { name: "Cancel options", exact: true })
    .click();
  await expect(
    options.getByRole("combobox", { name: "Hotel meal plan", exact: true }),
  ).toHaveValue("AP");
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await options.scrollIntoViewIfNeeded();
    expect(
      await options.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(2);
  }
  await options.screenshot({ path: "artifacts/hotel-options-mobile.png" });
  const scan = await new AxeBuilder({ page })
    .include(".ph-hotel-options")
    .analyze();
  expect(
    scan.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact || ""),
    ),
  ).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await nav("Activity");
  const activity = page.getByRole("region", {
    name: "Proposal activity",
    exact: true,
  });
  await expect(
    activity.getByRole("heading", { name: "Activity", exact: true }),
  ).toHaveCount(0);
  await expect(
    activity.getByRole("heading", { name: "Team notes", exact: true }),
  ).toHaveCount(0);
  await expect(
    activity.getByText("Only visible to your team", { exact: true }),
  ).toHaveCount(0);
  await expect(
    activity.getByRole("heading", { name: "Recent activity", exact: true }),
  ).toBeVisible();
});
