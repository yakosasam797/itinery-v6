import { test, expect } from "@playwright/test";

test("L trip details keep padded fields, scrollable content and visible actions", async ({
  page,
}) => {
  await page.goto("/proposal.html?version=l&section=Overview");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole("button", { name: "Overview", exact: true })
    .click();
  await page.getByRole("button", { name: "Edit trip", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(
    dialog.getByRole("heading", { name: "Edit trip details", exact: true }),
  ).toBeVisible();
  for (const size of [
    { width: 1440, height: 1000 },
    { width: 1280, height: 640 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(size);
    await expect(dialog).toBeVisible();
    const layout = await dialog.evaluate((el) => {
      const bounds = el.getBoundingClientRect();
      const fields = el.querySelector<HTMLElement>(".pl-setup-fields")!;
      const title = el
        .querySelector<HTMLInputElement>("input")!
        .getBoundingClientRect();
      const footer = el.querySelector("form > footer")!.getBoundingClientRect();
      return {
        inset: title.left - bounds.left,
        footerBottom: footer.bottom,
        dialogBottom: bounds.bottom,
        overflow: fields.scrollHeight > fields.clientHeight,
        scrollable: getComputedStyle(fields).overflowY,
        horizontalOverflow: el.scrollWidth > el.clientWidth,
      };
    });
    expect(layout.inset).toBeGreaterThanOrEqual(16);
    expect(layout.footerBottom).toBeLessThanOrEqual(size.height);
    expect(layout.footerBottom).toBeLessThanOrEqual(layout.dialogBottom);
    expect(layout.overflow).toBe(true);
    expect(layout.scrollable).toBe("auto");
    expect(layout.horizontalOverflow).toBe(false);
    await dialog
      .getByRole("textbox", { name: "Trip preferences", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      dialog.getByRole("button", { name: "Save trip details", exact: true }),
    ).toBeInViewport();
    await expect(
      dialog.getByRole("button", { name: "Cancel", exact: true }),
    ).toBeInViewport();
  }
});
