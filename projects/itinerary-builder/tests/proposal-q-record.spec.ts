import { expect as baseExpect, test } from "@playwright/test";

const proposal = "/proposal.html?version=ab&proposal=v4q-rajasthan";
const originalName = "Across Rajasthan, from forts to lakes";

test.use({ actionTimeout: 15_000 });
const expect = baseExpect.configure({ timeout: 15_000 });

test("assigning multiple proposal staff preserves the primary across reload and Settings", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(`${proposal}&section=Overview`);
  const trigger = page.getByRole("button", { name: /^Assigned to/ });
  await trigger.click();
  const people = page.getByRole("dialog", { name: "Assigned to" });

  const assigned = people.getByRole("checkbox", { checked: true }).first();
  const primary = await assigned.getAttribute("id");
  const primaryName = await people.locator(`label[for="${primary}"]`).textContent();
  const coAssignee = people.getByRole("checkbox", { name: "Rahul Menon" });
  await coAssignee.check();
  await people.getByRole("button", { name: "Save assignees" }).click();
  await expect(trigger).toBeFocused();
  await expect(trigger).toContainText("+1");
  await expect(trigger).toHaveAccessibleName(`Assigned to ${primaryName} +1`);
  await expect(trigger).toHaveAccessibleDescription("Also assigned: Rahul Menon");

  await page.reload();
  await expect(trigger).toHaveAccessibleName(`Assigned to ${primaryName} +1`);
  await expect(trigger).toHaveAccessibleDescription("Also assigned: Rahul Menon");
  await page.getByRole("button", { name: /^More sections: .*Settings/ }).click();
  await page.getByRole("menuitem", { name: "Settings", exact: true }).click();
  const settings = page.getByRole("region", { name: "Proposal settings" });
  const assignees = settings.getByRole("combobox", { name: "Assigned to" });
  await expect(assignees).toHaveAccessibleDescription(`2 selected: ${primaryName}, Rahul Menon`);
  await settings.getByRole("button", { name: "Remove Rahul Menon" }).click();
  await settings.getByRole("button", { name: "Save proposal details" }).click();
  await expect(trigger).toHaveAccessibleName(`Assigned to ${primaryName}`);
  await expect(trigger).not.toContainText("+1");
});

test("the version control opens saved snapshots and returns to the editable draft", async ({ page }) => {
  await page.goto(`${proposal}&section=Overview`);
  const switcher = page.getByRole("button", { name: /^Proposal version/ });
  const createVersion = async (title: string) => {
    await page.getByRole("button", { name: `More actions for ${title}`, exact: true }).click();
    await page.getByRole("menuitem", { name: /Create customer version/ }).click();
  };
  await expect(switcher).toHaveAccessibleName("Proposal version, working draft");
  await createVersion(originalName);
  await page.getByRole("tab", { name: "Settings", exact: true }).click();
  const changedName = "Across Rajasthan, revised itinerary";
  await page.getByRole("textbox", { name: "Proposal name", exact: true }).fill(changedName);
  await page.getByRole("button", { name: "Save proposal details" }).click();
  await createVersion(changedName);

  await switcher.click();
  const versions = page.getByRole("menu", { name: "Proposal versions" });
  await versions.getByRole("menuitemradio", { name: /Version 1.*Superseded/ }).click();
  const preview = page.getByRole("region", { name: "Customer preview" });
  await expect(preview.getByRole("heading", { name: originalName, exact: true }).first()).toBeVisible();
  await expect(preview.getByRole("button", { name: /^Proposal version/ })).toHaveAccessibleName("Proposal version V1, Superseded");
  await preview.getByRole("button", { name: /^Proposal version/ }).click();
  await versions.getByRole("menuitemradio", { name: /Version 2.*Saved/ }).click();
  await expect(preview.getByRole("heading", { name: changedName, exact: true }).first()).toBeVisible();
  await expect(preview.getByRole("button", { name: /^Proposal version/ })).toHaveAccessibleName("Proposal version V2, Saved");
  await preview.getByRole("button", { name: "Request changes", exact: true }).click();
  const response = page.getByRole("dialog", { name: "Request changes" });
  await response.getByRole("textbox", { name: /Your full name/ }).fill("Maya");
  await response.getByRole("textbox", { name: /What would you like to change/ }).fill("Please review the first hotel.");
  await response.getByRole("button", { name: "Save change request" }).click();
  await expect(preview.getByRole("button", { name: /^Proposal version/ })).toHaveAccessibleName("Proposal version V2, Changes requested");
  await preview.getByRole("button", { name: /^Proposal version/ }).click();
  await versions.getByRole("menuitemradio", { name: /Working draft/ }).click();
  await expect(preview).toHaveCount(0);
  await expect(switcher).toHaveAccessibleName("Proposal version, working draft");
  await expect(switcher).toBeFocused();
});
