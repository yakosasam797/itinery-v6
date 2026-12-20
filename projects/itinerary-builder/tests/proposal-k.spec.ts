import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
const key = "parya.proposals.h.v1";
async function open(page: Page, image = "/proposal-media/temple.jpg") {
  await page.goto("/proposal.html?version=k&section=Itinerary");
  await page
    .getByRole("button", { name: "Continue latest draft", exact: true })
    .click();
  await page.evaluate(
    ({ key, image }) => {
      const rows = JSON.parse(localStorage.getItem(key)!);
      const p = rows[0],
        base = p.days[0].services[0];
      p.start = "2027-01-10";
      Object.assign(p.days[0], {
        image,
        title: "bengalore",
        location: "Srinagar",
        services: [
          {
            ...base,
            id: "k-stay",
            title: "A friendly Ubud guesthouse",
            type: "Stay",
            price: 4200,
          },
          {
            ...base,
            id: "k-meal",
            title: "A taste of the local warung",
            type: "Meal",
            price: 1800,
          },
          {
            ...base,
            id: "k-walk",
            title: "Ubud village walking tour",
            type: "Experience",
            price: 1800,
          },
          {
            ...base,
            id: "k-temple",
            title: "Rice terraces & temple discovery",
            type: "Experience",
            price: 3600,
          },
        ],
      });
      p.days[0].services.forEach((s: any) => {
        p.operations.rates[s.id] = "Priced";
      });
      p.days[1].image = "";
      localStorage.setItem(key, JSON.stringify(rows));
    },
    { key, image },
  );
  await page.reload();
}
const nav = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Proposal sections" })
    .getByRole(
      "button",
      name === "Itinerary" ? { name: /^Itinerary/ } : { name, exact: true },
    )
    .click();

test("K places day context, services, add and subtotal inside the cover", async ({
  page,
}) => {
  await open(page);
  const banner = page.getByRole("region", {
    name: "Day 1 banner overview",
    exact: true,
  });
  await expect(page.locator("[data-ui-version=k]")).toBeVisible();
  await expect(banner).toBeVisible();
  await expect(
    banner.getByRole("heading", { name: "bengalore", exact: true }),
  ).toBeVisible();
  await expect(banner).toContainText("10 Jan");
  await expect(banner).toContainText("Srinagar");
  await expect(banner.locator(".pi-service-tile-wrap")).toHaveCount(4);
  await expect(banner.locator(".pf-day-subtotal")).toContainText("11,400");
  await expect(
    banner.getByRole("button", { name: "Add service to day 1", exact: true }),
  ).toBeVisible();
  const frame = (await banner.locator(".pk-banner-image").boundingBox())!;
  for (const selector of [
    ".pg-day-info",
    ".pf-service-strip",
    ".pf-day-heading-actions",
  ]) {
    const box = (await banner.locator(selector).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(frame.x);
    expect(box.y).toBeGreaterThanOrEqual(frame.y);
    expect(box.x + box.width).toBeLessThanOrEqual(frame.x + frame.width + 1);
    expect(box.y + box.height).toBeLessThanOrEqual(frame.y + frame.height + 1);
  }
  await banner.screenshot({ path: "artifacts/proposal-k-banner-desktop.png" });
  await expect(
    page.locator(".pf-day").nth(1).locator(".pk-day-banner"),
  ).toHaveCount(0);
  const saved = await page.evaluate((key) => localStorage.getItem(key), key);
  const versionK = page.url();
  const versionJ = new URL(versionK);
  versionJ.searchParams.set("version", "j");
  await page.goto(versionJ.href);
  await expect(page.locator("[data-ui-version=j] .pj-day").first()).toBeVisible();
  await expect(page.locator(".pk-day-banner")).toHaveCount(0);
  expect(await page.evaluate((key) => localStorage.getItem(key), key)).toBe(
    saved,
  );
  await page.goto(versionK);
  await page.reload();
  await expect(banner).toBeVisible();
  await banner
    .getByRole("button", { name: "Add service to day 1", exact: true })
    .click();
  await expect(
    page.getByRole("dialog", { name: "Add a service", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Close service picker", exact: true })
    .click();
  await banner.getByRole("button", { name: "Edit day 1", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Edit day 1", exact: true });
  await editor
    .getByLabel("Day title", { exact: true })
    .fill("Arriving in Srinagar");
  await editor.getByRole("button", { name: "Save day", exact: true }).click();
  await expect(
    banner.getByRole("heading", { name: "Arriving in Srinagar", exact: true }),
  ).toBeVisible();
  await nav(page, "Costing");
  await expect(
    page.getByRole("region", { name: "Proposal costing", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("searchbox", {
      name: "Search service costing",
      exact: true,
    }),
  ).toBeVisible();
  await nav(page, "Preview");
  await expect(
    page.getByRole("region", { name: "Prepare client proposal", exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("K banners wrap dense services on phones, stay readable in both themes, and preserve removal", async ({
  page,
}) => {
  await open(page);
  await page.evaluate((key) => {
    const rows = JSON.parse(localStorage.getItem(key)!);
    const day = rows[0].days[0];
    day.services.push(
      ...Array.from({ length: 12 }, (_, i) => ({
        ...day.services[0],
        id: `k-extra-${i}`,
      })),
    );
    localStorage.setItem(key, JSON.stringify(rows));
  }, key);
  await page.reload();
  const banner = page.getByRole("region", {
    name: "Day 1 banner overview",
    exact: true,
  });
  for (const width of [1617, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 });
    await banner.scrollIntoViewIfNeeded();
    await expect(banner).toBeInViewport();
    expect(
      await banner.evaluate((el) => el.scrollWidth - el.clientWidth),
    ).toBeLessThanOrEqual(2);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    ).toBeLessThanOrEqual(2);
    const frame = (await banner.boundingBox())!,
      services = (await banner.locator(".pf-service-strip").boundingBox())!;
    expect(services.y + services.height).toBeLessThanOrEqual(
      frame.y + frame.height + 1,
    );
  }
  await page.screenshot({ path: "artifacts/proposal-k-banner-phone.png" });
  for (const theme of ["light", "dark"]) {
    await page.evaluate(
      (theme) =>
        document.querySelector(".pk-shell")?.setAttribute("data-theme", theme),
      theme,
    );
    const scan = await new AxeBuilder({ page })
      .include(".pk-day-banner")
      .analyze();
    expect(
      scan.violations.filter((v) =>
        ["serious", "critical"].includes(v.impact || ""),
      ),
    ).toEqual([]);
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await banner
    .getByRole("button", {
      name: "Remove service: A taste of the local warung",
      exact: true,
    })
    .click();
  const confirm = page.getByRole("dialog", {
    name: "Remove A taste of the local warung?",
    exact: true,
  });
  await confirm
    .getByRole("button", { name: "Remove service", exact: true })
    .click();
  await expect(
    banner.getByRole("button", {
      name: /Edit service: A taste of the local warung/,
    }),
  ).toHaveCount(0);
  await expect(
    banner.getByRole("button", { name: "Add service to day 1", exact: true }),
  ).toBeFocused();
});

test("K keeps day controls available when a cover cannot load and restores the banner after replacement", async ({
  page,
}) => {
  await page.route("**/missing-k-cover.jpg", (route) =>
    route.fulfill({ status: 404, body: "missing" }),
  );
  await open(page, "/missing-k-cover.jpg");
  const banner = page.getByRole("region", {
    name: "Day 1 banner overview",
    exact: true,
  });
  await expect(banner).toContainText("Cover photo unavailable");
  await expect(
    banner.getByRole("button", { name: "Add service to day 1", exact: true }),
  ).toBeVisible();
  await banner.getByRole("button", { name: "Edit day 1", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Edit day 1", exact: true });
  await editor.locator(".pc-cover summary").click();
  await editor
    .getByRole("button", { name: "Use Coastal sunset", exact: true })
    .click();
  await editor.getByRole("button", { name: "Save day", exact: true }).click();
  await expect(
    banner.getByRole("img", { name: "Cover photo for day 1", exact: true }),
  ).toHaveAttribute("src", /coast.jpg$/);
  await expect(banner).not.toContainText("Cover photo unavailable");
});
