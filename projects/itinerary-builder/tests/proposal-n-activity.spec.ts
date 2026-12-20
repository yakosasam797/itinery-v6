import { expect, test } from "@playwright/test";

test("proposal attachments persist with their file data and activity after reload", async ({ page }) => {
  await page.goto("/proposal.html?version=y&proposal=v4n-rajasthan&section=Activity", { waitUntil: "domcontentloaded" });
  const attachments = page.getByRole("region", { name: "Attachments" });
  const history = page.getByRole("region", { name: "Activity history" });
  const files = page.getByRole("region", { name: "Proposal files" });
  const attach = page.getByRole("dialog", { name: "Attach a file" });
  const picker = attach.getByLabel("Choose an attachment");

  await expect(history.getByText("Recorded the Jaipur stay confirmation")).toBeVisible();
  await expect(history.getByText("Added a driver note for Day 3")).toBeVisible();
  await expect(history.getByText("Added a sunset boat ride on Lake Pichola")).toBeVisible();
  await expect(attachments).toHaveCount(0);
  await expect(picker).toHaveCount(0);
  const search = history.getByRole("searchbox", { name: "Search activity" });
  await search.fill("Lake Pichola");
  await expect(history.getByText("Added a sunset boat ride on Lake Pichola")).toBeVisible();
  await expect(history.getByText("Recorded the Jaipur stay confirmation")).toHaveCount(0);
  await search.fill("No matching event");
  await expect(history.getByText("No matching activity", { exact: true })).toBeVisible();
  await history.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(search).toBeFocused();
  await search.press("Escape");

  await history.getByRole("button", { name: "Files", exact: true }).click();

  for (const file of [
    { name: "Supplier confirmation.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.7\n") },
    { name: "Traveller notes.docx", mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", buffer: Buffer.from("notes") },
    { name: "Room allocation.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: Buffer.from("allocation") },
  ]) {
    await files.getByRole("button", { name: "Attach file", exact: true }).click();
    await picker.setInputFiles(file);
    await attach.getByRole("button", { name: "Attach file", exact: true }).click();
    await expect(attachments.getByRole("button", { name: `Download ${file.name}` })).toBeVisible();
  }
  const back = files.getByRole("button", { name: "Back to activity" });
  await back.click();
  await expect(history.getByRole("button", { name: "Files", exact: true })).toBeFocused();
  await expect(history.getByText("Attached a file", { exact: true })).toHaveCount(3);

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(history.getByText("Attached a file", { exact: true })).toHaveCount(3);
  await history.getByRole("button", { name: "Files", exact: true }).click();
  await expect(attachments.getByText("3 files")).toBeVisible();
  for (const type of ["PDF", "Word", "Excel"]) {
    await expect(attachments.getByText(new RegExp(`^${type} ·`))).toBeVisible();
  }
  const fileSearch = files.getByRole("searchbox", { name: "Search files" });
  await fileSearch.fill("allocation");
  await expect(attachments.getByText("1 of 3 files")).toBeVisible();
  await expect(attachments.getByRole("button", { name: "Download Room allocation.xlsx" })).toBeVisible();
  await expect(attachments.getByRole("button", { name: "Download Traveller notes.docx" })).toHaveCount(0);
  await fileSearch.fill("WORD");
  await expect(attachments.getByRole("button", { name: "Download Traveller notes.docx" })).toBeVisible();
  await expect(attachments.getByRole("button", { name: "Download Room allocation.xlsx" })).toHaveCount(0);
  await fileSearch.fill("no match");
  await expect(attachments.getByText("No matching files", { exact: true })).toBeVisible();
  await attachments.getByRole("button", { name: "Clear search", exact: true }).click();
  await expect(fileSearch).toBeFocused();
  await expect(attachments.getByText("3 files")).toBeVisible();

  const downloadPromise = page.waitForEvent("download");
  await attachments.getByRole("button", { name: "Download Supplier confirmation.pdf" }).click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const bytes = await stream.toArray();
  expect(download.suggestedFilename()).toBe("Supplier confirmation.pdf");
  expect(Buffer.concat(bytes).toString()).toBe("%PDF-1.7\n");

  const remove = attachments.getByRole("button", { name: "Remove Supplier confirmation.pdf" });
  await remove.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Cancel" }).click();
  await expect(remove).toBeFocused();
  await remove.click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove attachment" }).click();
  await expect(attachments.getByText("2 files")).toBeVisible();

  await page.reload({ waitUntil: "domcontentloaded" });
  await expect(history.getByText("Removed an attachment", { exact: true })).toBeVisible();
  await history.getByRole("button", { name: "Files", exact: true }).click();
  await expect(attachments.getByText("2 files")).toBeVisible();
  await expect(attachments.getByText("Supplier confirmation.pdf")).toHaveCount(0);
});
