import { expect as baseExpect, test } from "@playwright/test";

const expect = baseExpect.configure({ timeout: 15_000 });

test("Share shows the customer offer even when every option is ready", async ({ page }) => {
  await page.goto("/proposal.html?version=ae&proposal=v4t-rajasthan&section=Preview");
  const share = page.getByRole("tabpanel", { name: "Preview", exact: true }).getByRole("button", { name: "Share", exact: true });
  await share.click();
  const dialog = page.getByRole("dialog", { name: "Share proposal" });
  await expect(dialog.getByText("Customer offer", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Comfort and Premium", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Draft only", { exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("button", { name: "Back", exact: true })).toHaveCount(0);
  await dialog.getByRole("button", { name: "Close", exact: true }).click();
  await expect(share).toBeFocused();
});

test("Share publishes and exports the same priced offer when the preview shows an unfinished option", async ({ page, context }) => {
  test.setTimeout(60_000);
  await page.goto("/proposal.html?version=ae&proposal=v4t-rajasthan&section=Itinerary");
  await page.getByRole("button", { name: "Manage options", exact: true }).click();
  const manager = page.getByRole("dialog", { name: "Manage options" });
  await manager.getByRole("button", { name: "Add option", exact: true }).click();
  const add = page.getByRole("dialog", { name: "Add option", exact: true });
  await add.getByRole("textbox", { name: "New option name" }).fill("Family Plus");
  await add.getByRole("button", { name: "Add option", exact: true }).click();
  await manager.getByRole("button", { name: "Done", exact: true }).click();

  const previewUrl = new URL(page.url());
  previewUrl.searchParams.set("section", "Preview");
  await page.goto(previewUrl.href);
  const preview = page.getByRole("tabpanel", { name: "Preview", exact: true });
  const live = preview.locator("[data-staff-document] article.cx-itinerary");
  await expect(live).toHaveAttribute("data-option-name", "Family Plus");
  await expect(preview.getByRole("button", { name: "Download draft PDF", exact: true })).toBeVisible();

  await page.route("**/api/proposal-l/publish", (route) => route.fulfill({ json: {
    token: "sample-t-link", variantB: true, published: "2026-12-02T12:00:00.000Z",
  } }));
  await page.route("**/api/pdf", (route) => route.fulfill({ contentType: "application/pdf", body: "%PDF-1.4" }));
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const share = preview.getByRole("button", { name: "Share", exact: true });
  await share.click();
  const dialog = page.getByRole("dialog", { name: "Share proposal" });
  const footer = dialog.locator(".pt-overlay-foot").getByRole("button");
  await expect(footer).toHaveText(["Download PDF", "Print", "Publish customer link"]);
  await expect(dialog.getByText("Customer offer", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Comfort and Premium", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Draft only", { exact: true })).toBeVisible();
  await expect(dialog.getByText("Family Plus", { exact: true })).toBeVisible();
  const [publish] = await Promise.all([
    page.waitForRequest("**/api/proposal-l/publish"),
    dialog.getByRole("button", { name: "Publish customer link" }).click(),
  ]);
  await expect(footer).toHaveText(["Download PDF", "Print", "Copy link"]);
  const copy = dialog.getByRole("button", { name: "Copy link", exact: true });
  await expect(copy).toBeFocused();
  const link = await dialog.getByRole("textbox", { name: "Customer link" }).inputValue();
  await copy.press("Enter");
  await expect(dialog.getByRole("status")).toHaveText("Link copied.");
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  const [pdf] = await Promise.all([
    page.waitForRequest("**/api/pdf"),
    page.waitForEvent("download"),
    dialog.getByRole("button", { name: "Download PDF" }).click(),
  ]);
  const offer = publish.postDataJSON().document;
  const exported = pdf.postDataJSON();
  expect(offer.tiers.map(({ name }: { name: string }) => name)).toEqual(["Comfort", "Premium"]);
  expect(exported.document).toEqual(offer);
  expect(exported.optionId).toBe("comfort");

  await page.evaluate(() => {
    const descriptor = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, "contentWindow")!;
    Object.defineProperty(HTMLIFrameElement.prototype, "contentWindow", {
      ...descriptor,
      get(this: HTMLIFrameElement) {
        const frameWindow = descriptor.get!.call(this) as Window | null;
        if (frameWindow && this.classList.contains("customer-itinerary-print-frame")) {
          frameWindow.print = () => {
            document.documentElement.dataset.printedOption = frameWindow.document.querySelector("article")?.dataset.optionName;
            frameWindow.dispatchEvent(new Event("afterprint"));
          };
        }
        return frameWindow;
      },
    });
  });
  await dialog.getByRole("button", { name: "Print", exact: true }).click();
  await expect(page.locator("html")).toHaveAttribute("data-printed-option", "Comfort", { timeout: 10_000 });
  await expect(live).toHaveAttribute("data-option-name", "Family Plus");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(share).toBeFocused();
  await share.click();
  await expect(footer).toHaveText(["Download PDF", "Print", "Copy link"]);
  await expect(dialog.getByRole("textbox", { name: "Customer link" })).toHaveValue(link);
});
