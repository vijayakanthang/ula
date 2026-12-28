import { test, expect } from "@playwright/test";

for (const width of [320, 390]) {
  test(`Mobile expenses and settlement at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
    await page.goto("/trips#Sample");
    await page.locator(".hero").waitFor();
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const add = button("Add expense");
    await page.locator(".tripTools").getByText("Money").click();
    await expect(add).toBeVisible();
    const fits = async () =>
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    await fits();
    await expect(add).toHaveCSS("position", "static");
    await page.getByLabel("Search expenses").fill("No matches");
    await expect(add.locator("..")).not.toHaveCSS("position", "sticky");
    await add.click();
    const title = page.getByLabel("Description");
    await expect(title).toHaveCSS("font-size", "16px");
    await title.fill("Breakfast");
    await page.getByPlaceholder("0.00").first().fill("240");
    await button("Shares").click();
    await fits();
    await button("Save expense").click();
    await expect(
      page.locator("summary").filter({ hasText: "Breakfast" }),
    ).toBeVisible();
    await button("Settle up").click();
    await button("Mark paid").first().click();
    await expect(
      page.getByText("Pending confirmation", { exact: true }),
    ).toBeVisible();
    await fits();
    await button("Confirm received").first().click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("₹");
    await sheet.getByText("Cancel", { exact: true }).click();
    await expect(
      page.getByText("Pending confirmation", { exact: true }),
    ).toBeVisible();
    await button("Confirm received").first().click();
    await sheet.getByText("Confirm received", { exact: true }).click();
    await expect(page.getByText("Confirmed", { exact: true })).toBeVisible();
    await button("Budget").click();
    await expect(page.getByLabel("Trip budget (₹)")).toHaveCSS(
      "font-size",
      "16px",
    );
    await fits();
  });
}
