import { expect, test } from "@playwright/test";

test("V5 L collapses the sidebar when leaving Overview and allows manual expansion", async ({ page }) => {
  await page.goto("/proposal.html?version=al&proposal=v5g-across-rajasthan&section=Overview");

  const shell = page.locator(".pt-shell");
  const tab = (name: string) => page.getByRole("tab", { name, exact: true });
  const expandSidebar = page.getByRole("button", { name: "Expand sidebar", exact: true });
  await expect(shell).toHaveAttribute("data-sidebar", "expanded");

  for (const destination of ["Itinerary", "Proposal content", "Costing", "Preview", "Activity"]) {
    await expect(tab("Overview")).toHaveAttribute("aria-selected", "true");
    await tab(destination).click();
    await expect(tab(destination)).toHaveAttribute("aria-selected", "true");
    await expect(shell).toHaveAttribute("data-sidebar", "collapsed");

    await expandSidebar.click();
    await expect(shell).toHaveAttribute("data-sidebar", "expanded");
    await tab("Overview").click();
  }

  await tab("Itinerary").click();
  await expandSidebar.click();
  await tab("Costing").click();
  await expect(shell).toHaveAttribute("data-sidebar", "expanded");
});
