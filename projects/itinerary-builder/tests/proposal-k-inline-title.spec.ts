import { test, expect, type Page } from "@playwright/test";

const storageKey = "parya.proposals.h.v1";
const record = (page: Page) =>
  page.evaluate((key) => JSON.parse(localStorage.getItem(key)!)[0], storageKey);
async function open(page: Page, cover: boolean) {
  await page.goto("/proposal.html?version=k&section=Itinerary");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page.evaluate(
    ({ key, cover }) => {
      const rows = JSON.parse(localStorage.getItem(key)!);
      rows[0].days[0].title = "";
      rows[0].days[0].image = cover ? "/proposal-media/temple.jpg" : "";
      localStorage.setItem(key, JSON.stringify(rows));
    },
    { key: storageKey, cover },
  );
  await page.reload();
}

for (const cover of [true, false]) {
  test(`K edits day titles in place ${cover ? "inside the banner" : "without a cover"}`, async ({
    page,
  }) => {
    await open(page, cover);
    const initial = await record(page);
    const day = page.locator(".pf-day").first();
    const trigger = day.getByRole("button", { name: /^Edit title for day 1:/ });
    await trigger.click();
    const input = day.getByRole("textbox", {
      name: "Day 1 title",
      exact: true,
    });
    await expect(input).toBeFocused();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await input.fill("  A morning in Srinagar  ");
    expect((await record(page)).days[0].title).toBe("");
    await input.press("Enter");
    await expect(trigger).toBeFocused();
    await expect(
      day.getByRole("heading", { name: "A morning in Srinagar", exact: true }),
    ).toBeVisible();
    expect((await record(page)).days[0].title).toBe("A morning in Srinagar");
    await trigger.press("Enter");
    await input.fill("Discard this title");
    await input.press("Escape");
    await expect(trigger).toBeFocused();
    expect((await record(page)).days[0].title).toBe("A morning in Srinagar");
    await trigger.click();
    await input.fill("Local stories and quiet lanes");
    await input.press("Tab");
    await expect(input).toHaveCount(0);
    expect((await record(page)).days[0].title).toBe(
      "Local stories and quiet lanes",
    );
    await page.reload();
    await expect(
      day.getByRole("heading", {
        name: "Local stories and quiet lanes",
        exact: true,
      }),
    ).toBeVisible();
    const saved = await record(page);
    expect(saved.days).toEqual(
      initial.days.map((d: any, i: number) =>
        i === 0 ? { ...d, title: "Local stories and quiet lanes" } : d,
      ),
    );
    await trigger.click();
    await input.fill("   ");
    await input.press("Enter");
    await expect(
      day.getByRole("heading", { name: "Untitled day", exact: true }),
    ).toBeVisible();
    expect((await record(page)).days[0].title).toBe("");
  });
}

test("K inline title stays usable on a phone and agrees with the full day editor", async ({
  page,
}) => {
  await open(page, true);
  await page.setViewportSize({ width: 320, height: 700 });
  const day = page.locator(".pf-day").first();
  await day.getByRole("button", { name: /^Edit title for day 1:/ }).click();
  const input = day.getByRole("textbox", { name: "Day 1 title", exact: true });
  await input.fill(
    "A long day title through the streets and gardens of Srinagar",
  );
  expect(
    await day.evaluate((el) => el.scrollWidth - el.clientWidth),
  ).toBeLessThanOrEqual(2);
  await expect(input).toBeInViewport();
  await input.press("Enter");
  await day.getByRole("button", { name: "Edit day", exact: true }).click();
  const modal = page.getByRole("dialog", { name: "Edit day 1", exact: true });
  await expect(modal.getByLabel("Day title", { exact: true })).toHaveValue(
    "A long day title through the streets and gardens of Srinagar",
  );
});
