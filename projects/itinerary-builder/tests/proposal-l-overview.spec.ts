import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

async function open(page: Page, version: "k" | "l") {
  await page.goto(`/proposal.html?version=${version}&section=Overview`);
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Proposal overview", exact: true }),
  ).toBeVisible();
}

test("L restores K overview styling and keeps named room assignments and working actions", async ({
  page,
}) => {
  const styles = () =>
    page.locator(".pi-trip-panel").evaluate((panel) => {
      const css = getComputedStyle(panel);
      const header = getComputedStyle(panel.querySelector("header")!);
      const facts = getComputedStyle(panel.querySelector(".pi-facts")!);
      return {
        border: css.border,
        radius: css.borderRadius,
        background: css.backgroundColor,
        headerPadding: header.padding,
        factsGap: facts.gap,
        factsPadding: facts.padding,
      };
    });
  await open(page, "k");
  const kStyles = await styles();
  await open(page, "l");
  expect(await styles()).toEqual(kStyles);
  const overview = page.getByRole("region", {
    name: "Proposal overview",
    exact: true,
  });
  await expect(overview.getByRole("heading", { level: 3 })).toHaveText([
    "Trip requirements",
    "Travellers and rooms",
    "Vehicles & transfers",
    "Customer versions",
    "Your client quote",
    "Customer engagement",
  ]);
  const room = overview
    .locator(".pi-traveler-facts .pi-fact")
    .filter({ has: page.locator("dt", { hasText: /^Room 1$/ }) });
  await expect(room).toContainText("Rahul Sharma");
  await expect(overview.locator(".pi-traveler-facts")).toContainText(
    "age 8, with bed",
  );
  await expect(
    overview.getByRole("button", { name: "Create version", exact: true }),
  ).toBeDisabled();
  const quote = overview.getByRole("complementary", {
    name: "Client quote",
    exact: true,
  });
  const [tripBox, quoteBox] = await Promise.all([
    overview.locator(".pi-trip-panel").boundingBox(),
    quote.boundingBox(),
  ]);
  expect(quoteBox!.x).toBeGreaterThan(tripBox!.x + tripBox!.width);
  expect(quoteBox!.y).toBe(tripBox!.y);
  await page.screenshot({ path: "design/qa/l-overview-k-layout-desktop.png" });
  await overview
    .getByRole("button", { name: "Edit travellers and rooms", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "Travellers and room assignments",
      exact: true,
    }),
  ).toBeVisible();
  await page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", { name: "Overview", exact: true })
    .click();
  await quote
    .getByRole("button", { name: "Open costing", exact: true })
    .click();
  await expect(
    page.getByRole("region", { name: "Proposal costing", exact: true }),
  ).toBeVisible();
});

for (const width of [390, 768]) {
  test(`L overview remains readable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 });
    await open(page, "l");
    const overview = page.getByRole("region", {
      name: "Proposal overview",
      exact: true,
    });
    for (const panel of await overview.locator(".pi-panel, .pi-quote").all()) {
      const box = await panel.boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width + 1);
    }
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBeLessThanOrEqual(width + 1);
    await page.screenshot({
      path: `design/qa/l-overview-k-layout-${width}.png`,
    });
    expect(
      (
        await new AxeBuilder({ page })
          .include('[aria-label="Proposal overview"]')
          .analyze()
      ).violations,
    ).toEqual([]);
  });
}
