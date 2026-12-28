import { test, expect } from "@playwright/test";

for (const width of [390, 1366]) {
  test(`Trip tools, filters and chat return at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/trips#Sample");
    await expect(page.locator(".hero")).toBeVisible();
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const tools = page.locator(".tripTools");
    await expect(tools.locator("svg")).toHaveCount(0);
    await expect(page.locator(".bottom button")).toHaveText([
      "Explore",
      "My trips",
      "Account",
    ]);
    await tools.getByText("Money").click();
    await button("Filters").click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("combobox").first().selectOption({ index: 1 });
    await sheet.getByRole("button", { name: /Show / }).click();
    await button("Filters (1)").click();
    await sheet.getByText("Clear all").click();
    await button("Close filters").click();
    await expect(button("Filters")).toBeVisible();
    for (const name of ["Balances", "Budget", "Expenses"]) {
      await button(name).click();
      await expect(button(name)).toHaveAttribute("aria-pressed", "true");
    }
    await tools.getByText("Chat").click();
    await button("Add attachment").click();
    for (const name of ["Photo", "Expense card", "Poll"])
      await expect(button(name)).toBeVisible();
    await expect(page.locator(".bottom")).toHaveCount(0);
    await button("Poll").click();
    await expect(page.getByLabel("Question", { exact: true })).toBeVisible();
    await button("Cancel poll").click();
    await button("Back to trip").click();
    await expect(page).toHaveURL(/#Money$/);
    await expect(button("Filters")).toBeVisible();
    await expect(tools.getByText("Money")).toHaveAttribute(
      "aria-current",
      "page",
    );
  });
}
