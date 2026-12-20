import { expect, test } from "@playwright/test";

const rajasthan = "/proposal.html?version=ae&proposal=v4t-rajasthan&section=Overview&tier=comfort";

test("Back and Forward ask before discarding an unfinished cost across proposal versions", async ({ page }) => {
  await page.goto(rajasthan);
  const section = (name: string) => page.getByRole("tab", { name, exact: true });
  const chooseVersion = async (name: RegExp) => {
    await page.getByRole("button", { name: /^Proposal version/ }).click();
    await page.getByRole("menu", { name: "Proposal versions" }).getByRole("menuitemradio", { name }).click();
  };
  await section("Costing").click();
  await chooseVersion(/Version 2.*Changes requested/);
  const versionUrl = page.url();
  const editCost = () => page.getByRole("button", { name: "Edit cost for Private drive to Jodhpur", exact: true }).click();
  const kilometres = page.getByRole("spinbutton", { name: "Trip kilometres per vehicle", exact: true });
  const confirm = page.getByRole("dialog", { name: "Leave unsaved costing changes?", exact: true });
  await editCost();
  const savedKilometres = await kilometres.inputValue();
  await kilometres.fill("865");

  await page.goBack();
  await expect(confirm).toBeVisible();
  await expect(page).toHaveURL(versionUrl);
  await confirm.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(kilometres).toHaveValue("865");

  await page.goBack();
  await confirm.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(page).not.toHaveURL(/revision=/);
  await expect(section("Costing")).toHaveAttribute("aria-selected", "true");
  await editCost();
  await kilometres.fill("877");

  await page.goForward();
  await expect(confirm).toBeVisible();
  await expect(page).not.toHaveURL(/revision=/);
  await confirm.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(page).toHaveURL(versionUrl);
  await editCost();
  await expect(kilometres).toHaveValue(savedKilometres);
});

test("Back preserves route edits until the planner confirms leaving", async ({ page }) => {
  await page.goto(rajasthan);
  await page.getByRole("tab", { name: "Itinerary", exact: true }).click();
  const editRoute = async () => {
    await page.getByRole("button", { name: /^Route:/ }).click();
    await page.getByRole("button", { name: "Edit route", exact: true }).click();
  };
  await editRoute();
  const nights = page.getByRole("spinbutton", { name: "Stop 1 nights", exact: true });
  const savedNights = await nights.inputValue();
  const editedNights = String(Number(savedNights) + 1);
  await nights.fill(editedNights);

  const itineraryUrl = page.url();
  const confirm = page.getByRole("dialog", { name: "Leave unsaved trip requirements?", exact: true });
  await page.goBack();
  await expect(confirm).toBeVisible();
  await expect(page).toHaveURL(itineraryUrl);
  await confirm.getByRole("button", { name: "Keep editing", exact: true }).click();
  await expect(nights).toHaveValue(editedNights);

  await page.goBack();
  await confirm.getByRole("button", { name: "Discard changes", exact: true }).click();
  await expect(page.getByRole("tab", { name: "Overview", exact: true })).toHaveAttribute("aria-selected", "true");
  await expect(nights).toHaveCount(0);
  await page.goForward();
  await expect(page.getByRole("tab", { name: "Itinerary", exact: true })).toHaveAttribute("aria-selected", "true");
  await editRoute();
  await expect(nights).toHaveValue(savedNights);
});
