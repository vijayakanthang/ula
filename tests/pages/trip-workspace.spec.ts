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
    await expect(page.locator(".bottom :is(button,a)")).toHaveText([
      "Home",
      "Explore",
      "Create",
      "My Trips",
      "Profile",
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

test("Desktop Chat keeps trip tabs and adds a planned stop to an unsent reply", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1366, height: 768 });
  await page.goto("/trips#Sample");
  await page.locator(".hero").waitFor();
  const tabs = page.locator(".tripTools");
  await tabs.getByText("Chat").click();
  await expect(tabs.getByText("Chat")).toHaveAttribute("aria-current", "page");
  const log = page.getByRole("log");
  await log
    .getByRole("button", { name: /Reply to/ })
    .first()
    .click();
  const draft = page.getByLabel("Message", { exact: true });
  await draft.fill("Meet here");
  await page.getByRole("button", { name: "Next day" }).click();
  await page
    .getByRole("button", { name: "Add Botanical Gardens to message" })
    .click();
  await expect(draft).toHaveValue(
    /Meet here\nDay 2 · 09:00 · Botanical Gardens/,
  );
  await expect(log).not.toContainText("Botanical Gardens");
  await page.getByRole("button", { name: "Send message" }).click();
  await expect(log).toContainText("Botanical Gardens");
  await log.getByRole("button", { name: "Message actions" }).last().click();
  await page.getByRole("button", { name: "Pin", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Pinned.*Botanical Gardens/ }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Search messages" }).click();
  await page.getByRole("searchbox").fill("Botanical");
  await page
    .getByRole("dialog")
    .getByText(/Botanical Gardens/)
    .click();
  await expect(log.getByRole("article").last()).toBeFocused();
  await page.getByRole("button", { name: "View day in Plan" }).click();
  await expect(
    page.getByRole("button", { name: /Day 2/ }).first(),
  ).toHaveAttribute("aria-pressed", "true");
  await expect(tabs.getByText("Plan")).toHaveAttribute("aria-current", "page");
});
