import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const key = "parya.proposals.h.v1";

for (const version of ["h", "i", "j"]) {
  test(`${version.toUpperCase()} keeps Trip exclusive and persists multiple service types`, async ({
    page,
  }) => {
    test.skip(version !== "j", `Version ${version.toUpperCase()} retired; maps to J since 5308be66`);
    await page.goto(`/proposal.html?version=${version}`);
    await page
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
    const types = setup.getByRole("group", {
      name: "Proposal type",
      exact: true,
    });
    const card = (name: string) =>
      types.getByRole("button", { name: new RegExp(`^${name} `) });
    await expect(card("Trip")).toHaveAttribute("aria-pressed", "true");
    await expect(
      setup.getByRole("heading", {
        name: "Customer & travel preferences",
        exact: true,
      }),
    ).toHaveCount(0);
    for (const label of [
      "Customer type",
      "Departure city",
      "Client email",
      "Client phone",
      "Travel area",
      "Preferences / special requests",
    ]) {
      await expect(setup.getByLabel(label, { exact: true })).toHaveCount(0);
    }
    await card("Visa").click();
    await card("Flight").focus();
    await page.keyboard.press("Space");
    await expect(card("Trip")).toHaveAttribute("aria-pressed", "false");
    await expect(card("Visa")).toHaveAttribute("aria-pressed", "true");
    await expect(card("Flight")).toHaveAttribute("aria-pressed", "true");
    await card("Stay").click();
    await card("Transfer").click();
    await expect(types.getByRole("button", { pressed: true })).toHaveCount(4);
    await card("Trip").click();
    await expect(types.getByRole("button", { pressed: true })).toHaveCount(1);
    await expect(card("Trip")).toHaveAttribute("aria-pressed", "true");
    await card("Flight").click();
    await card("Flight").click();
    await setup
      .getByRole("button", { name: "Create proposal", exact: true })
      .click();
    await expect(setup.getByRole("alert")).toHaveText(
      "Choose Trip or at least one service.",
    );
    await card("Flight").click();
    await card("Stay").click();
    await setup
      .getByLabel("Proposal title", { exact: true })
      .fill("Flight and hotel proposal");
    await setup
      .getByRole("button", { name: "Create proposal", exact: true })
      .click();
    await expect(setup).toHaveCount(0);
    const saved = await page.evaluate(
      (key) => JSON.parse(localStorage.getItem(key)!)[0],
      key,
    );
    expect(saved.kind).toBe("Flight");
    expect(saved.kinds).toEqual(["Flight", "Stay"]);
    expect(saved.editMode).toBe("Advanced");
    await page.reload();
    await page
      .getByRole("button", { name: "Add service to day 1", exact: true })
      .click();
    const picker = page.getByRole("dialog", {
      name: "Add a service",
      exact: true,
    });
    const choices = picker.locator(".pe-service-types > div > button");
    await expect(choices).toHaveCount(2);
    await expect(picker.locator('[data-type="Flight"]')).toBeVisible();
    await expect(picker.locator('[data-type="Stay"]')).toBeVisible();
    await picker.locator('[data-type="Stay"]').click();
    await expect(
      picker.getByRole("heading", {
        name: "What are you adding?",
        exact: true,
      }),
    ).toHaveCount(0);
  });
}

test("I overview follows the traveller details grid and preserves room editing", async ({
  page,
}) => {
  test.skip(true, "Version I retired; maps to J since 5308be66");
  await page.goto("/proposal.html?version=i");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    Object.assign(rows[0], { travelers: 5, children: 2, infants: 1, rooms: 2 });
    rows[0].operations.rooms = [
      {
        id: "room-a",
        adults: 1,
        childAges: [8],
        infants: 1,
        childBeds: "With bed",
      },
      {
        id: "room-b",
        adults: 1,
        childAges: [3],
        infants: 0,
        childBeds: "Without bed",
      },
    ];
    localStorage.setItem(key, JSON.stringify(rows));
  }, key);
  await page.reload();
  await page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", { name: "Overview", exact: true })
    .click();
  const panel = page.locator(".pi-travelers-panel");
  const value = (label: string) =>
    panel
      .locator(".pi-fact")
      .filter({
        has: page.locator("dt", { hasText: new RegExp(`^${label}$`) }),
      })
      .locator("dd");
  await expect(
    panel.getByRole("heading", { name: "Travellers and rooms", exact: true }),
  ).toBeVisible();
  await expect(value("Party")).toHaveText(
    "2 adults · 2 children · 1 infant · 2 rooms",
  );
  await expect(value("Rooms requested")).toHaveText("2 rooms");
  await expect(value("Children")).toHaveText(
    "Age 8, with bed; Age 3, without bed",
  );
  await expect(value("Room 1")).toHaveText(
    "1 adult, child 8 with bed, 1 infant",
  );
  await expect(value("Room 2")).toHaveText("1 adult, child 3 without bed");
  await expect(
    page.getByRole("heading", { name: "Ready to share?", exact: true }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Create version", exact: true }),
  ).toBeEnabled();
  for (const width of [1440, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await panel.scrollIntoViewIfNeeded();
    expect(
      await panel.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(2);
    if (width === 1440 || width === 390) {
      await panel.screenshot({
        path: `artifacts/travellers-rooms-${width}.png`,
      });
    }
  }
  const violations = (
    await new AxeBuilder({ page }).include(".pi-travelers-panel").analyze()
  ).violations.filter((v) => ["serious", "critical"].includes(v.impact || ""));
  expect(violations).toEqual([]);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await panel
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
  await expect(value("Children")).toHaveText(
    "Age 8, with bed; Age 3, without bed",
  );
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    rows[0].operations.rooms = [];
    localStorage.setItem(key, JSON.stringify(rows));
  }, key);
  await page.reload();
  await expect(value("Children")).toHaveText(
    "2 children: ages and beds not specified",
  );
  await expect(value("Room allocation")).toContainText(
    "Allocate your travelers to rooms",
  );
  await expect(
    page.getByRole("button", { name: "Create version", exact: true }),
  ).toBeDisabled();
});
