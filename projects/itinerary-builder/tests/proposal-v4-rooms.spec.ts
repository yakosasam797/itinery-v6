import { expect, test } from "@playwright/test";

const capture = process.env.PARYA_FIX_PASS_SHOTS;

test("a fresh V4 Bali proposal prices all services in one click", async ({ page }) => {
  await page.goto("/proposal.html?version=m");
  await page.getByRole("searchbox", { name: "Search queries or customers" }).fill("Rahul Sharma");
  await page.locator(".pt-kanban-card").filter({ hasText: "QRY-L-BALI" }).click();
  await page.getByRole("dialog", { name: "Create a proposal" }).getByRole("button", { name: /Create from scratch/ }).click();
  await page.getByRole("form", { name: "Trip requirements" }).getByRole("button", { name: "Create proposal", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true");
  await page.getByRole("button", { name: "Apply Bali service plan from inventory" }).click();
  await expect(page.getByRole("region", { name: "Client quote" })).toContainText("₹2,92,004");
  await expect(page.getByRole("button", { name: "Open costing" })).toHaveCount(1);
  await page.getByRole("tab", { name: "Costing" }).click();
  const rates = page.getByRole("table", { name: "Service rates" });
  await expect(rates.getByRole("button", { name: "Edit costing" })).toHaveCount(15);
  await expect(rates.getByText("Indonesia tourist e-VOA", { exact: true })).toBeVisible();
  await expect(rates.getByText("Rate needed", { exact: true })).toHaveCount(0);
});

test("room review fixes the picker price and keeps Edit service, Test price and Costing in sync", async ({ page }) => {
  const messages: string[] = [];
  page.on("pageerror", (error) => messages.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "warning" || message.type() === "error") messages.push(message.text());
  });
  await page.goto("/proposal.html?version=m");
  const id = await page.evaluate(async () => {
    const modelPath = "/src/proposal/l-model.ts";
    const { applyBaliPlan, details, initialOperationalProposal, operationsStorageKey, partyPatch } = await import(modelPath);
    const sample = applyBaliPlan(initialOperationalProposal());
    const { travellers, rooms } = details(sample);
    const crowded = { ...rooms[0], travellerIds: travellers.map(({ id }: { id: string }) => id) };
    const draft = { ...sample, ...partyPatch(sample, travellers, [crowded]) };
    localStorage.setItem(operationsStorageKey, JSON.stringify([draft]));
    return String(draft.id);
  });
  await page.goto(`/proposal.html?version=m&section=Itinerary&proposal=${id}`);
  await page.getByRole("button", { name: "Add to day 1" }).click();
  let picker = page.getByRole("dialog", { name: "Add a service" });
  await picker.getByRole("button", { name: /^Accommodation/ }).click();
  const seminyak = picker.getByRole("row").filter({ hasText: "Seminyak Family Resort" });
  await expect(seminyak).toContainText("Price pending");
  await expect(seminyak.getByRole("button", { name: /Review rooms/ })).toHaveClass(/pt-button--secondary/);
  await expect(picker.getByRole("row").locator(".pt-button--primary")).toHaveCount(0);
  if (capture) await page.screenshot({ path: `${capture}/picker-pending-1440-light.png` });
  await seminyak.getByRole("button", { name: /Review rooms/ }).click();
  const rooms = page.getByRole("dialog", { name: "Rooms", exact: true });
  await expect(rooms.getByRole("spinbutton", { name: "Number of rooms" })).toHaveValue("1");
  await expect(rooms).toHaveAccessibleDescription(/room|occupancy/i);
  await expect(rooms.getByRole("button", { name: "Save changes" })).toBeDisabled();
  await expect(rooms.getByRole("combobox")).toHaveCount(4);
  await expect(rooms.locator("select:not([aria-hidden='true'])")).toHaveCount(0);
  if (capture) {
    await page.screenshot({ path: `${capture}/rooms-1440-light.png` });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({ path: `${capture}/rooms-390-light.png` });
    expect(await rooms.locator(".pt-overlay-body").evaluate((body) => body.scrollHeight <= body.clientHeight + 1)).toBe(true);
    await page.setViewportSize({ width: 1440, height: 1000 });
  }
  await rooms.getByRole("button", { name: "More rooms" }).click();
  await expect(rooms.getByRole("button", { name: "Save changes" })).toBeDisabled();
  await rooms.getByRole("combobox", { name: "Rahul's mother" }).click();
  await page.getByRole("option", { name: /Room 2/ }).click();
  await rooms.getByRole("button", { name: "Save changes" }).click();
  picker = page.getByRole("dialog", { name: "Add a service" });
  await expect(picker).toBeVisible();
  await expect(seminyak).toContainText("3 nights · 2 rooms");
  await expect(seminyak).toContainText("Already on day 1");
  await expect(seminyak).not.toContainText("Price pending");
  await expect(seminyak.getByRole("button", { name: /^Add again: Seminyak Family Resort/ })).toBeVisible();
  const photos = await picker.getByRole("row").locator("img").evaluateAll((images) =>
    images.map((img) => img.getAttribute("src")));
  expect(photos.length).toBe(3);
  expect(new Set(photos).size).toBe(photos.length);
  if (capture) await page.screenshot({ path: `${capture}/picker-priced-1440-light.png` });
  await page.keyboard.press("Escape");

  await page.getByRole("radio", { name: /^Stays/ }).click();
  await page.getByRole("button", { name: "Edit Seminyak Family Resort" }).click();
  const edit = page.getByRole("dialog", { name: "Edit service" });
  await edit.getByRole("tab", { name: "Rate card" }).click();
  const selling = (await edit.locator(".vendors-quote-compact-total dd").innerText()).trim();
  const supplier = (await edit.locator(".vendors-quote-compact > div").filter({ hasText: "Supplier price" }).locator("dd").innerText()).trim();
  if (capture) await page.screenshot({ path: `${capture}/edit-service-rate-card-1440-light.png` });
  await edit.getByRole("button", { name: "Test price" }).click();
  await expect(page.getByText("Using the proposal’s saved room assignments", { exact: false })).toBeVisible();
  await expect(page.locator(".vendors-receipt-total")).toContainText(selling);
  await expect(page.getByText("Supplier price", { exact: true }).locator("xpath=ancestor::li")).toContainText(supplier);
  if (capture) await page.screenshot({ path: `${capture}/test-price-1440-light.png` });
  await page.getByRole("link", { name: "Back to proposal" }).click();
  await page.getByRole("tab", { name: "Costing", exact: true }).click();
  const costingLine = page.getByRole("row").filter({ hasText: "Seminyak Family Resort" });
  await expect(costingLine).toContainText(selling);
  await expect(costingLine).toContainText(supplier);
  if (capture) await page.screenshot({ path: `${capture}/costing-1440-light.png` });
  expect(messages).toEqual([]);
});
