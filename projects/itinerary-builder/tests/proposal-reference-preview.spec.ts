import { test, expect, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";

test.skip(true, "Version I retired; maps to J since 5308be66");
const key = "parya.proposals.h.v1";
async function open(page: Page, section = "Preview") {
  await page.goto(`/proposal.html?version=i&section=${section}`);
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Proposal sections", exact: true })
    .getByRole("button", { name: section, exact: true })
    .click();
}
test("I gives the presentation full width with one scroll area and compact, keyboard-accessible preparation", async ({
  page,
}) => {
  await open(page);
  const header = page.locator(".pi-vendor-title-card");
  await expect(header.locator("img")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Preview proposal", exact: true }),
  ).toHaveCount(0);
  await header
    .getByRole("button", { name: "Edit proposal", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Edit trip details", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Close Edit trip details", exact: true })
    .click();
  const settings = page.locator(".pi-preview-page-settings");
  const disclosure = page.locator(".pi-preview-details > summary");
  const workspace = page.getByRole("region", {
    name: "Prepare client proposal",
    exact: true,
  });
  const paper = page.getByRole("region", {
    name: "Presentation draft",
    exact: true,
  });
  await expect(settings).toBeHidden();
  await expect(
    page.locator(".pi-preview-page-heading,.pi-preview-paper-label"),
  ).toHaveCount(0);
  const area = (await workspace.boundingBox())!;
  const document = (await paper.boundingBox())!;
  expect(document.width / area.width).toBeGreaterThan(0.9);
  expect(document.y - area.y).toBeLessThan(50);
  expect(area.height).toBeGreaterThan(600);
  await expect(
    page
      .locator(".pi-navigation")
      .getByRole("button", { name: "Open client preview", exact: true }),
  ).toBeVisible();
  await disclosure.focus();
  await page.keyboard.press("Enter");
  await expect(settings).toBeVisible();
  await page.keyboard.press("Enter");
  await expect(settings).toBeHidden();
  await expect(disclosure).toBeFocused();
  await workspace.focus();
  await page.keyboard.press("PageDown");
  await expect
    .poll(() => workspace.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(200);
  await expect.poll(() => paper.evaluate((el) => el.scrollTop)).toBe(0);
  await workspace.evaluate((el) => (el.scrollTop = 850));
  await expect
    .poll(() => workspace.evaluate((el) => el.scrollTop))
    .toBeGreaterThan(800);
  await expect(
    page.getByRole("navigation", { name: "Proposal sections", exact: true }),
  ).toBeInViewport();
  await workspace.evaluate((el) => (el.scrollTop = 0));
  await disclosure.click();
  await page.evaluate(() => {
    window.print = () => {};
  });
  await page
    .getByRole("button", { name: "Print / save PDF", exact: true })
    .click();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".fcp-document")).toBeVisible();
  await expect(settings).toBeHidden();
  expect(
    (await page.locator(".fcp-document").boundingBox())!.height,
  ).toBeGreaterThan(2000);
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await page.emulateMedia({ media: "screen" });
  await expect(settings).toBeVisible();
  const downloadPromise = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download itinerary", exact: true })
    .click();
  const download = await downloadPromise;
  const html = await readFile((await download.path())!, "utf8");
  expect(html).toContain("fcp-document");
  expect(html).toContain("data:image/");
  expect(html).not.toContain("operations.rates");
  expect(html).not.toContain("internalNote");
  expect(html).toContain("Read-only printed copy");
});
test("I presentation uses the available viewport without nested scroll panes on desktop, short screens and phones", async ({
  page,
}) => {
  await open(page);
  const workspace = page.getByRole("region", {
    name: "Prepare client proposal",
    exact: true,
  });
  for (const [width, height] of [
    [1440, 900],
    [1280, 720],
    [1024, 768],
    [768, 1024],
    [390, 844],
    [320, 720],
  ]) {
    await page.setViewportSize({ width, height });
    await workspace.evaluate((el) => (el.scrollTop = 0));
    const area = (await workspace.boundingBox())!;
    const paper = (await page
      .getByRole("region", { name: "Presentation draft", exact: true })
      .boundingBox())!;
    expect(paper.width / area.width).toBeGreaterThan(0.88);
    expect(paper.y - area.y).toBeLessThan(50);
    expect(area.height).toBeGreaterThan(height * 0.48);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
    expect(
      await workspace.evaluate((el) =>
        Array.from(el.querySelectorAll<HTMLElement>("*"))
          .filter(
            (node) =>
              node.tagName !== "TEXTAREA" &&
              node.clientHeight > 0 &&
              node.scrollHeight > node.clientHeight + 2 &&
              /auto|scroll/.test(getComputedStyle(node).overflowY),
          )
          .map((node) => node.className),
      ),
    ).toEqual([]);
    await expect(
      page.getByRole("button", { name: "Open client preview", exact: true }),
    ).toBeInViewport();
    if (width === 1440 || width === 1280 || width === 390) {
      await page.screenshot({
        path: `artifacts/proposal-i-preview-refined-${width}.png`,
      });
    }
  }
  await page.locator(".pi-preview-details > summary").click();
  await expect(
    page.getByRole("textbox", { name: "Client introduction", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Change cover image", exact: true }),
  ).toBeVisible();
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
});

test("I reference photos, film, section navigation, day list and private sharing work in the client preview", async ({
  page,
}) => {
  await open(page);
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    const p = rows[0];
    p.destination = "Shimla, Manali";
    p.cover = "";
    p.days.forEach((d: any, i: number) => {
      d.location = i < 3 ? "Shimla" : "Manali";
      d.image = "";
      d.services.forEach((s: any) => (s.image = ""));
    });
    localStorage.setItem(key, JSON.stringify(rows));
  }, key);
  await page.reload();
  await page
    .getByRole("button", { name: "Open client preview", exact: true })
    .click();
  const client = page.getByRole("dialog", {
    name: "Draft client preview",
    exact: true,
  });
  await client.getByRole("button", { name: /Feel the destination/ }).click();
  const film = page.getByRole("dialog", {
    name: "A little closer to Manali",
    exact: true,
  });
  await expect(film).toBeVisible();
  await expect(film.locator("video")).toHaveAttribute("src", /manali-film.mp4/);
  await film.getByRole("button", { name: "Close dialog", exact: true }).click();
  await client.getByRole("button", { name: /View destination photos/ }).click();
  const gallery = page.getByRole("dialog", {
    name: "A glimpse of your destination",
    exact: true,
  });
  await expect(
    gallery.getByRole("button", { name: "Previous photo", exact: true }),
  ).toBeDisabled();
  await gallery
    .getByRole("button", { name: "Next photo", exact: true })
    .click();
  await expect(gallery.locator("img")).toHaveAttribute(
    "src",
    /manali-valley.jpg/,
  );
  await gallery
    .getByRole("button", { name: "Close dialog", exact: true })
    .click();
  await client
    .getByRole("button", { name: "Read as a list", exact: true })
    .click();
  await expect(client.locator(".reference-day-stack")).toHaveClass(/is-list/);
  await client
    .getByRole("navigation", {
      name: "Customer proposal sections",
      exact: true,
    })
    .getByRole("button", { name: "Price & inclusions", exact: true })
    .click();
  await expect(client.locator('[data-section="pricing"]')).toBeFocused();
  await client
    .getByRole("button", { name: "Share proposal", exact: true })
    .click();
  const share = page.getByRole("dialog", {
    name: "Share proposal",
    exact: true,
  });
  await expect(share).toContainText("no published customer link");
  await share.getByRole("button", { name: "Close", exact: true }).click();
  await expect(
    client.getByRole("button", { name: "Approve proposal", exact: true }),
  ).toBeDisabled();
});
test("I saved customer version keeps its content and gates approval with agreement", async ({
  page,
}) => {
  await open(page, "Overview");
  await page
    .getByRole("button", { name: "Create version", exact: true })
    .click();
  const client = page.getByRole("dialog", {
    name: "Customer version 1",
    exact: true,
  });
  await expect(client).toBeVisible();
  await expect(
    client.getByRole("button", { name: "Approve proposal", exact: true }),
  ).toBeDisabled();
  await client
    .getByRole("checkbox", { name: /I agree to the itinerary/ })
    .check();
  await expect(
    client.getByRole("button", { name: "Approve proposal", exact: true }),
  ).toBeEnabled();
  await expect(client).not.toContainText("Supplier costs");
  await client
    .getByRole("button", { name: "Approve proposal", exact: true })
    .click();
  await expect(page.getByRole("dialog", { name: /Accept/ })).toBeVisible();
});
