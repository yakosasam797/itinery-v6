import { readFile } from "node:fs/promises";
import { expect, test, type Page } from "@playwright/test";

const itinerary = "/proposal.html?version=ag&proposal=v4t-rajasthan&section=Itinerary";
const legacyKey = "parya.proposals.route-first.unified.v1";
const sampleTitle = "Across Rajasthan, from forts to lakes";

test.describe.configure({ timeout: 60_000 });

async function openFixturePage(page: Page) {
  await page.route("**/draft-storage-fixture?*", (route) => route.fulfill({ contentType: "text/html", body: "<!doctype html>" }));
  await page.goto("/draft-storage-fixture?version=ag");
}

async function openProposal(page: Page) {
  await page.clock.setFixedTime(new Date("2026-12-05T12:00:00Z"));
  await page.goto(itinerary);
  await expect(page.getByRole("heading", { name: sampleTitle, exact: true })).toBeVisible({ timeout: 30_000 });
}

async function editDayTitle(page: Page, title: string) {
  await page.getByRole("button", { name: "Edit day 1", exact: true }).click();
  await page.getByRole("textbox", { name: "Day title" }).fill(title);
  await page.getByRole("button", { name: "Save day", exact: true }).click();
  await expect(page.getByText(title, { exact: true })).toBeVisible();
}

async function saveProposal(page: Page) {
  const saved = page.getByText("Proposal saved", { exact: true });
  await expect(saved).toHaveCount(0, { timeout: 10_000 });
  await page.getByRole("button", { name: "Save proposal", exact: true }).click();
  await expect(saved).toBeVisible();
}

test("saves and reloads an itinerary when this site's legacy storage is nearly full", async ({ page }) => {
  await openFixturePage(page);
  const quotaError = await page.evaluate(() => {
    const filler = "v5-test-quota-filler";
    let minimum = 0;
    let maximum = 8 * 1024 * 1024;
    while (maximum - minimum > 1024) {
      const size = Math.floor((minimum + maximum) / 2);
      try {
        localStorage.setItem(filler, "a".repeat(size));
        minimum = size;
      } catch {
        maximum = size;
      }
    }
    localStorage.setItem(filler, "a".repeat(Math.max(0, minimum - 4096)));
    try {
      localStorage.setItem("v5-test-quota-probe", "a".repeat(16 * 1024));
      localStorage.removeItem("v5-test-quota-probe");
    } catch (error) {
      return (error as DOMException).name;
    }
  });
  expect(quotaError).toBe("QuotaExceededError");

  await openProposal(page);
  await expect(page.getByRole("button", { name: "Edit day 1", exact: true })).toBeEnabled();
  const title = "Jaipur morning saved with full legacy storage";
  await editDayTitle(page, title);
  await saveProposal(page);
  await page.reload();
  await expect(page.getByText(title, { exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("button", { name: "Retry save", exact: true })).toHaveCount(0);
});

test("preserves a legacy draft and saves newer edits separately", async ({ page }) => {
  await page.goto("/proposal.html?version=ag&customerPreview=1&examplePreview=heritage-atlas");
  const legacyTitle = "Jaipur itinerary from the previous preview";
  const original = await page.evaluate(async ({ key, title }) => {
    const modelFile = "/src/proposal/l-model.ts";
    const supplyFile = "/src/supply/index.ts";
    const { loadOperations }: typeof import("../site/src/proposal/l-model") = await import(modelFile);
    const { seedSupply }: typeof import("../site/src/supply") = await import(supplyFile);
    const { records } = loadOperations(seedSupply());
    const proposal = records.find(({ id }) => id === "v4t-rajasthan");
    if (!proposal?.days[0]) throw new Error("Rajasthan fixture has no first day.");
    proposal.days[0] = { ...proposal.days[0], title };
    const raw = JSON.stringify(records);
    localStorage.setItem(key, raw);
    return raw;
  }, { key: legacyKey, title: legacyTitle });

  await openProposal(page);
  await expect(page.getByText(legacyTitle, { exact: true })).toBeVisible();
  const title = "Jaipur itinerary after migration";
  await editDayTitle(page, title);
  await saveProposal(page);
  await page.reload();
  await expect(page.getByText(title, { exact: true })).toBeVisible({ timeout: 30_000 });
  const legacyCopyPreserved = await page.evaluate(({ key, raw }) => localStorage.getItem(key) === raw, { key: legacyKey, raw: original });
  expect(legacyCopyPreserved, "The original localStorage copy should be preserved").toBe(true);
});

test("a second tab cannot overwrite a newer saved itinerary", async ({ page, context }) => {
  await openProposal(page);
  await saveProposal(page);
  const second = await context.newPage();
  try {
    await openProposal(second);
    const title = "Jaipur itinerary saved in the first tab";
    await editDayTitle(page, title);
    await saveProposal(page);

    const conflict = second.getByRole("alert").filter({ hasText: /another tab changed/i });
    await expect(conflict).toBeVisible();
    await expect(second.getByRole("button", { name: "Save proposal", exact: true })).toBeDisabled();
    await expect(second.getByText(title, { exact: true })).toHaveCount(0);
    await conflict.getByRole("button", { name: "Load saved copy", exact: true }).click();
    await expect(conflict).toHaveCount(0);
    await expect(second.getByText(title, { exact: true })).toBeVisible();
    await second.reload();
    await expect(second.getByText(title, { exact: true })).toBeVisible({ timeout: 30_000 });
  } finally {
    await second.close();
  }
});

test("reports a rejected write accurately and preserves the edit for backup and retry", async ({ page }) => {
  await openProposal(page);
  await saveProposal(page);
  await page.evaluate(() => {
    const originalTransaction = IDBDatabase.prototype.transaction;
    IDBDatabase.prototype.transaction = function (stores, mode, options) {
      if (this.name === "parya.proposal-drafts" && mode === "readwrite") {
        throw new DOMException("Draft writes are blocked for this test", "SecurityError");
      }
      return originalTransaction.call(this, stores, mode, options);
    };
    window.addEventListener("v5-test-allow-draft-writes", () => {
      IDBDatabase.prototype.transaction = originalTransaction;
    }, { once: true });
  });

  const title = "Jaipur itinerary pending an available save";
  await editDayTitle(page, title);
  const warning = page.getByRole("alert").filter({ hasText: /your latest changes are still in this tab/i });
  await expect(warning).toContainText(/this browser couldn.t save the proposal/i);
  const downloadEvent = page.waitForEvent("download");
  await warning.getByRole("button", { name: "Download internal backup", exact: true }).click();
  const download = await downloadEvent;
  expect(await readFile(await download.path(), "utf8")).toContain(title);

  await page.evaluate(() => window.dispatchEvent(new Event("v5-test-allow-draft-writes")));
  await warning.getByRole("button", { name: "Retry save", exact: true }).click();
  await expect(warning).toHaveCount(0);
  await page.reload();
  await expect(page.getByText(title, { exact: true })).toBeVisible({ timeout: 30_000 });
});
