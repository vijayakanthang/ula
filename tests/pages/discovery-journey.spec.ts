import { test, expect } from "@playwright/test";

for (const width of [390, 1366]) {
  test(`Explore keeps searches and open-trip context at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    const place = "Kodaikanal";
    const story = {
      id: "lake",
      place,
      story: {
        title: "Lake walk",
        photos: [],
        text: "Hills",
        cost: 90000,
        days: 1,
        plan: [],
      },
    };
    const open = {
      id: "hike",
      place,
      open: {
        title: "Weekend hike",
        details: "Easy hike",
        cost: 110000,
        seats: 2,
      },
    };
    // The client fixture must not mix with server-rendered listings from another test.
    await page.context().addCookies([
      {
        name: "ula",
        value: "expired-test-session",
        url: process.env.TEST_URL || "http://localhost:3000",
      },
    ]);
    await page.route("**/api/discovery*", (r) =>
      r.fulfill({ json: { listings: [story, open], user: null, trips: [] } }),
    );
    await page.goto("/explore");
    const search = page.getByRole("searchbox");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    // Explore should load neither the home hero preload nor the hidden filter form.
    await expect(
      page.locator('link[rel="preload"][media][href^="/assets/images/heroes/hills"]'),
    ).toHaveCount(0);
    await expect(page.locator('dialog input[type="range"]')).toHaveCount(0);
    await search.fill("Kodai");
    await button("Filters").focus();
    await button("Filters").press("Enter");
    await expect(button("1–2 days")).toBeVisible();
    const filters = page.getByRole("dialog", { name: "Filters" });
    expect(
      await filters.evaluate((el) => el.scrollWidth <= el.clientWidth),
    ).toBe(true);
    await page.keyboard.press("Escape");
    await expect(button("Filters")).toBeFocused();
    await button("Filters").click();
    await button("1–2 days").click();
    await button("Show trips (1)").click();
    await expect(button("Filters (1)")).toBeVisible();
    await page.getByText("Lake walk", { exact: true }).first().click();
    await expect(button("Use this plan")).toBeVisible();
    await page.goBack();
    await expect(search).toHaveValue("Kodai");
    await expect(button("Filters (1)")).toBeVisible();
    await button("Open Trips").click();
    await expect(search).toHaveValue("Kodai");
    await page.getByText("Weekend hike", { exact: true }).first().click();
    await expect(button("Request to join")).toBeVisible();
    await page.getByRole("link", { name: "Explore trips" }).click();
    await expect(button("Open Trips")).toHaveAttribute("aria-pressed", "true");
    await expect(
      page.getByText("Weekend hike", { exact: true }).first(),
    ).toBeVisible();
    await search.fill("Missing");
    await button("Clear filters").click();
    await expect(search).toHaveValue("");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
  });
}
