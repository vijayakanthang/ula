import { test, expect } from "@playwright/test";

test.use({ viewport: { width: 320, height: 640 }, timezoneId: "UTC" });

test("after the last stop, overview opens the next planned day", async ({
  page,
}) => {
  await page.clock.setFixedTime(new Date("2027-01-15T20:00:00Z"));
  await page.goto("/trips#Sample");
  const preview = page.locator(".itinerary");
  await expect(preview.locator(".day")).toContainText("Day 2");
  await preview.getByText("Botanical Gardens").click();
  await expect(
    page.getByRole("button", { name: "Edit Botanical Gardens" }),
  ).toBeVisible();
});

test("small-screen stop editor keeps submit reachable and saves a stop", async ({
  page,
}) => {
  await page.goto("/trips#Sample");
  await page.getByRole("button", { name: "Add stop", exact: true }).click();
  const editor = page.getByRole("dialog", { name: "Add stop" });
  await expect(editor).toBeVisible();
  const submit = editor.getByRole("button", { name: "Add stop" });
  await expect(submit).toBeInViewport({ ratio: 1 });
  await editor.getByLabel("Title").fill("Tea at the station");
  await submit.click();
  await expect(editor).toBeHidden();
  await expect(page.getByText("Tea at the station")).toBeVisible();
});

test("returning from chat keeps the active plan section", async ({ page }) => {
  await page.goto("/trips#Sample");
  const tools = page.locator(".tripTools");
  await tools.getByText("Plan").click();
  const notes = page.getByRole("button", { name: "Notes", exact: true });
  await notes.click();
  await tools.getByText("Chat").click();
  await page.getByRole("button", { name: "Back to trip" }).click();
  await expect(notes).toHaveAttribute("aria-pressed", "true");
});

test("Plan opens a single section and exports only bookings", async ({
  page,
}) => {
  await page.goto("/trips#Sample");
  await page.locator(".hero").waitFor();
  await page.locator(".tripTools").getByText("Plan").click();
  const section = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await section("Transport").click();
  await expect(page.getByText("Nilgiri Mountain Railway")).toBeVisible();
  await expect(page.getByText("Check in at Savoy")).toHaveCount(0);
  await section("Documents").click();
  await expect(section("Transport")).toHaveAttribute("aria-expanded", "false");
  await expect(page.getByText("Check in at Savoy")).toBeVisible();
  const downloading = page.waitForEvent("download");
  await section("Download details").click();
  const file = await downloading;
  const text = await (
    await import("node:fs/promises")
  ).readFile(await file.path(), "utf8");
  expect(text).toContain("Nilgiri Mountain Railway");
  expect(text).toContain("Check in at Savoy");
  expect(text).not.toContain("Botanical Gardens");
  await section("Documents").click();
  await expect(section("Documents")).toHaveAttribute("aria-expanded", "false");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(
    320,
  );
});
