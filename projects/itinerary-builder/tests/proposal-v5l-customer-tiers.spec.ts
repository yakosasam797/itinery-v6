import { expect, test } from "@playwright/test";

const documentUrl = "/proposal.html?version=al&proposal=v5g-across-rajasthan&customerPreview=1&previewLayout=journey-rajasthan";

for (const width of [1440, 390]) {
  test(`V5 L switches only accommodation, transport and package price at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 960 });
    await page.goto(documentUrl);

    const choices = page.getByRole("radiogroup", { name: "Accommodation and transport options" });
    const standard = choices.getByRole("radio", { name: /^Standard/ });
    const premium = choices.getByRole("radio", { name: /^Premium/ });
    const stays = page.locator("#stays");
    const transport = page.locator("#transport");
    const price = page.locator("#trip-price .cx-price-total");
    const itinerary = page.locator("#itinerary");
    await expect(standard).toBeChecked();
    await expect(choices).toHaveCount(1);
    await expect(page.locator(".cx-cover .cx-option-picker, #trip-price .cx-option-picker")).toHaveCount(0);
    await expect(price).toHaveText("₹5,46,317");
    const standardStays = await stays.innerText();
    const standardTransport = await transport.innerText();
    const story = await itinerary.innerText();
    const firstVehicle = transport.locator(".cx-c-move img").first();
    await firstVehicle.scrollIntoViewIfNeeded();
    await expect(firstVehicle).toHaveAttribute("src", /\/proposal-media\/transport\/mpv\.jpg$/);
    await expect.poll(() => firstVehicle.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);

    await premium.locator("..").click();
    await expect(premium).toBeChecked();
    await expect(price).toHaveText("₹16,81,307");
    expect(await stays.innerText()).not.toBe(standardStays);
    expect(await transport.innerText()).not.toBe(standardTransport);
    const tempo = transport.locator(".cx-c-move").filter({ hasText: "Force Traveller" }).first().locator("img");
    await tempo.scrollIntoViewIfNeeded();
    await expect(tempo).toHaveAttribute("src", /\/proposal-media\/transport\/tempo-traveller\.jpg$/);
    await expect.poll(() => tempo.evaluate((image: HTMLImageElement) => image.complete && image.naturalWidth > 0)).toBe(true);
    expect(await itinerary.innerText()).toBe(story);
    await expect(page.locator("#trip-price")).not.toContainText(/supplier|margin/i);

    await page.locator(".cx-logistics-options").getByRole("link", { name: "Compare options" }).click();
    const comparison = page.locator("#compare-options");
    await expect(comparison).toBeVisible();
    await expect(comparison.getByText(/^Transport · Day/).first()).toBeVisible();
    await expect(comparison).not.toContainText(/Trip details|First payment/);

    await standard.press("Space");
    await expect(stays).toHaveText(standardStays, { useInnerText: true });
    await expect(transport).toHaveText(standardTransport, { useInnerText: true });
    await expect(price).toHaveText("₹5,46,317");
  });
}
