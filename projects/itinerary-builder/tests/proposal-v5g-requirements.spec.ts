import { expect, test } from "@playwright/test";

const url = "/proposal.html?version=ah&proposal=v5g-across-rajasthan&section=Overview&journeyLayout=editable-worksheet";

test("V5 G reopens the current requirements form with the proposal's two families", async ({ page }) => {
  await page.goto(url);
  const requirements = page.getByRole("region", { name: "Trip requirements", exact: true });
  const edit = requirements.getByRole("button", { name: "Edit requirements" });
  await expect(requirements).toContainText("2 families");
  await edit.click();

  const form = page.getByRole("form", { name: "Edit trip requirements" });
  await expect(form.getByLabel("Traveller name")).toHaveValue("Maya Mehta");
  await expect(form.getByLabel("Where you want to go")).toHaveValue("Rajasthan, India");
  await expect(form.getByLabel("Starting location")).toHaveValue("Jaipur");
  await expect(form.getByLabel("Family totals")).toContainText("10 travellers · 2 families · 4 rooms");
  const maya = form.getByRole("group", { name: "Family 1", exact: true });
  const arjun = form.getByRole("group", { name: "Family 2", exact: true });
  await expect(maya.getByLabel("Family name")).toHaveValue("Maya's family");
  await expect(arjun.getByLabel("Family name")).toHaveValue("Arjun's family");
  await expect(maya.getByRole("button", { name: "Bedding options" })).toHaveAccessibleDescription("1 child without a bed");
  await expect(arjun.getByRole("button", { name: "Bedding options" })).toHaveAccessibleDescription("1 child extra bed");

  await maya.getByLabel("Family name").fill("Mehta family");
  await form.getByRole("button", { name: "Cancel", exact: true }).click();
  await page.getByRole("dialog", { name: "Leave unsaved trip requirements?" }).getByRole("button", { name: "Keep editing" }).click();
  await expect(maya.getByLabel("Family name")).toHaveValue("Mehta family");
  await form.getByRole("button", { name: "Save requirements" }).click();
  await expect(edit).toBeFocused();
  await expect(page.getByRole("region", { name: "Families", exact: true })).toContainText("Mehta family");
  await expect(page.getByRole("region", { name: "Proposal price", exact: true })).toContainText("5,46,317");

  await page.locator(".jb-navrow").getByRole("button", { name: "Settings", exact: true }).click();
  await page.getByRole("button", { name: "Edit trip requirements", exact: true }).click();
  await expect(maya.getByLabel("Family name")).toHaveValue("Mehta family");
  await expect(arjun.getByLabel("Family name")).toHaveValue("Arjun's family");
});
