import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const mode of ["Simple", "Advanced"] as const) {
  test(`L creates and restores a ${mode} itinerary using K's structure choices`, async ({
    page,
  }) => {
    await page.goto("/proposal.html?version=l");
    await page
      .getByRole("button", {
        name: "Create proposal for Aarav & Meera Shah",
        exact: true,
      })
      .click();
    await page.getByRole("button", { name: /Create from scratch/ }).click();
    const setup = page.getByRole("dialog", {
      name: "Trip requirements",
      exact: true,
    });
    const choices = setup.getByRole("group", { name: "Itinerary structure" });
    const simple = choices.getByRole("button", { name: /^Simple itinerary/ });
    const advanced = choices.getByRole("button", {
      name: /^Advanced itinerary/,
    });
    await expect(simple).toHaveAttribute("aria-pressed", "true");
    await advanced.focus();
    await page.keyboard.press("Space");
    await expect(advanced).toHaveAttribute("aria-pressed", "true");
    if (mode === "Simple") await simple.click();
    for (const width of [1440, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await choices.scrollIntoViewIfNeeded();
      await expect(simple).toBeInViewport();
      await expect(advanced).toBeInViewport();
      expect(
        await setup.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await expect(
        setup.getByRole("button", { name: "Create proposal", exact: true }),
      ).toBeInViewport();
    }
    const accessibility = await new AxeBuilder({ page })
      .include(".pd-itinerary-detail")
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(accessibility.violations).toEqual([]);
    await page.setViewportSize({ width: 1440, height: 1000 });
    const names = setup.getByRole("textbox", { name: /^Traveller \d+ name$/ });
    for (let i = 0; i < (await names.count()); i++)
      await names.nth(i).fill(`Guest ${i + 1}`);
    await setup
      .getByRole("button", { name: "Create proposal", exact: true })
      .click();
    await expect(setup).toHaveCount(0);
    const id = new URL(page.url()).searchParams.get("proposal");
    expect(id).toBeTruthy();
    expect(
      await page.evaluate(
        (id) =>
          JSON.parse(localStorage.getItem("parya.proposals.l.v1")!).find(
            (p: { id: string }) => p.id === id,
          ).editMode,
        id,
      ),
    ).toBe(mode);
    for (const reload of [false, true]) {
      if (reload) await page.reload();
      await expect(page.locator(".pl-simple-days .pf-day")).toHaveCount(
        mode === "Simple" ? 5 : 0,
      );
      await expect(
        page.getByRole("button", { name: "Add service to day 1", exact: true }),
      ).toHaveCount(mode === "Advanced" ? 1 : 0);
      await expect(
        page.getByRole("region", { name: "Simple itinerary arrangements" }),
      ).toHaveCount(mode === "Simple" ? 1 : 0);
    }
    await page
      .getByRole("navigation", { name: "Proposal sections" })
      .getByRole("button", { name: "Overview", exact: true })
      .click();
    await page.getByRole("button", { name: "Edit trip", exact: true }).click();
    const edit = page.getByRole("dialog", {
      name: "Edit trip details",
      exact: true,
    });
    await expect(
      edit.getByRole("button", { name: new RegExp(`^${mode} itinerary`) }),
    ).toHaveAttribute("aria-pressed", "true");
    await expect(
      edit.getByRole("button", {
        name: new RegExp(
          `^${mode === "Simple" ? "Advanced" : "Simple"} itinerary`,
        ),
      }),
    ).toBeDisabled();
    await edit
      .getByRole("button", { name: "Save trip details", exact: true })
      .click();
    await expect(edit).toHaveCount(0);
    expect(
      await page.evaluate(
        (id) =>
          JSON.parse(localStorage.getItem("parya.proposals.l.v1")!).find(
            (p: { id: string }) => p.id === id,
          ).editMode,
        id,
      ),
    ).toBe(mode);
  });
}

test("K keeps the same itinerary choices", async ({ page }) => {
  await page.goto("/proposal.html?version=k");
  await page
    .getByRole("button", {
      name: "Create proposal for Aarav & Meera Shah",
      exact: true,
    })
    .click();
  await page.getByRole("button", { name: /Create from scratch/ }).click();
  const choices = page.getByRole("group", { name: "Itinerary structure" });
  await expect(
    choices.getByRole("button", { name: /^Simple itinerary/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await choices.getByRole("button", { name: /^Advanced itinerary/ }).click();
  await expect(
    choices.getByRole("button", { name: /^Advanced itinerary/ }),
  ).toHaveAttribute("aria-pressed", "true");
});
