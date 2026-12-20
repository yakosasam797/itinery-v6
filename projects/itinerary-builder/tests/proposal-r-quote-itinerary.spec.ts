import { expect as baseExpect, test } from "@playwright/test";

const expect = baseExpect.configure({ timeout: 20_000 });
test.setTimeout(60_000);
const proposal = "/proposal.html?version=ac&proposal=v4r-rajasthan&section=Itinerary";

test("draft stays show room requirements and costing without booking or rate-card controls", async ({ page }) => {
  await page.goto(proposal);
  const firstDay = page.getByRole("article", { name: /^Day 1,/ });
  const stay = firstDay.getByRole("button", { name: "Samode Haveli. View details", exact: true });
  await expect(stay).toBeVisible();
  await expect(page.getByText(/\d+ of \d+ booked/i)).toHaveCount(0);
  await expect(firstDay.getByText(/^(Not booked|Booked)$/)).toHaveCount(0);

  await firstDay.getByRole("button", { name: "More for Samode Haveli", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /mark as.*booked/i })).toHaveCount(0);
  await expect(page.getByRole("menuitem", { name: "Open in Costing", exact: true })).toBeVisible();
  await page.getByRole("menuitem", { name: "Edit stay", exact: true }).click();

  const editor = page.locator(".lb-panel");
  await expect(editor.getByRole("button", { name: "Rooms at this hotel", exact: true })).toBeVisible();
  await expect(editor.getByText(/rate card|booking status|confirmation number/i)).toHaveCount(0);
  await expect(editor.getByRole("button", { name: "Save and open Costing", exact: true })).toBeVisible();
});

test("adding and editing flights leaves the draft booking data unchanged", async ({ page }) => {
  const saved = () => page.evaluate(() => {
    const records = JSON.parse(localStorage.getItem("parya.proposals.l.v1") ?? "[]");
    const draft = records.find(({ id }: { id: string }) => id === "v4r-rajasthan");
    return {
      bookings: draft?.lBookings ?? {},
      flights: draft?.days.flatMap(({ services }: { services: { type: string; title: string }[] }) =>
        services.filter(({ type }) => type === "Flight").map(({ title }) => title)) ?? [],
    };
  });
  await page.goto(`${proposal}&tab=flights`);
  const add = page.getByRole("button", { name: "Add a flight", exact: true }).first();
  await expect(add).toBeVisible();
  const initial = await saved();
  await add.click();
  await expect(page.getByText("Booked?", { exact: true })).toHaveCount(0);
  await expect(page.getByLabel("PNR or confirmation")).toHaveCount(0);
  await page.getByRole("textbox", { name: "From", exact: true }).fill("Bengaluru");
  await page.getByRole("button", { name: "Add to itinerary", exact: true }).click();
  await expect.poll(saved).toMatchObject({ bookings: initial.bookings, flights: expect.arrayContaining(["Bengaluru → Jaipur"]) });

  await page.getByRole("button", { name: "More for Bengaluru → Jaipur", exact: true }).click();
  await expect(page.getByRole("menuitem", { name: /mark as.*booked/i })).toHaveCount(0);
  await page.getByRole("menuitem", { name: "Edit flight", exact: true }).click();
  await page.getByRole("textbox", { name: "From", exact: true }).fill("Mumbai");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect.poll(saved).toMatchObject({ bookings: initial.bookings, flights: expect.arrayContaining(["Mumbai → Jaipur"]) });
});
