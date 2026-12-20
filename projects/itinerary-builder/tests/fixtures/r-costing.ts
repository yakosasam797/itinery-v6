import type { Page } from "@playwright/test";

export async function preparePricedRajasthan(page: Page) {
  await page.waitForFunction(() => localStorage.getItem("parya.proposals.l.v1")?.includes("v4r-rajasthan"));
  await page.evaluate(async () => {
    const fixture = "/src/proposal/v4r/quote-test-fixture.ts";
    const { priceDraftForTest } = await import(fixture);
    const storageKey = "parya.proposals.l.v1";
    const drafts = JSON.parse(localStorage.getItem(storageKey)!);
    localStorage.setItem(storageKey, JSON.stringify(drafts.map((draft: { id: string }) =>
      draft.id === "v4r-rajasthan" ? priceDraftForTest(draft) : draft)));
  });
  await page.reload();
}
