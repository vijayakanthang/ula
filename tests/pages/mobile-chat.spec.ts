import { expect, test } from "@playwright/test";
for (const width of [320, 390, 430]) {
  test(`Mobile Chat shares a stop and keeps the draft at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
    await page.goto("/trips#Sample");
    await page.locator(".hero").waitFor();
    const tabs = page.locator(".tripTools");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await tabs.getByText("Chat").click();
    await expect(tabs.getByText("Chat")).toBeVisible();
    const draft = page.getByLabel("Message", { exact: true });
    await draft.fill("Meet here");
    await button("Open itinerary").click();
    await button("Next day").click();
    await button("Add Botanical Gardens to message").click();
    await expect(draft).toHaveValue(
      /Meet here\nDay 2 · 09:00 · Botanical Gardens/,
    );
    await expect(button("Send message")).toBeInViewport({ ratio: 1 });
    await button("Send message").click();
    await expect(page.getByRole("log")).toContainText("Botanical Gardens");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await button("Open itinerary").click();
    await button("View day in Plan").click();
    await expect(
      page.getByRole("button", { name: /Day 2/ }).first(),
    ).toHaveAttribute("aria-pressed", "true");
  });
}
