import { test, expect } from "@playwright/test";
test("search includes later pages, manual pagination retains saved trips", async ({
  page,
}) => {
  // The client fixture must not mix with server-rendered listings from another test.
  await page
    .context()
    .addCookies([
      {
        name: "ula",
        value: "expired-test-session",
        url: process.env.TEST_URL || "http://localhost:3000",
      },
    ]);
  await page.route("**/api/discovery*", (route) => {
    const second = new URL(route.request().url()).searchParams.has("cursor");
    const place = second ? "Kochi" : "Ooty";
    return route.fulfill({
      json: {
        user: { id: "u", name: "Anu" },
        trips: [],
        nextCursor: second ? null : "ooty",
        listings: [
          {
            id: place.toLowerCase(),
            place,
            story: {
              title: place + " weekend",
              photos: [],
              plan: [],
              cost: 20000,
            },
          },
        ],
      },
    });
  });
  await page.route("**/api", (route) => route.fulfill({ json: {} }));
  await page.goto("/");
  const more = page.getByRole("button", { name: "Load more trips" });
  await expect(more).toBeVisible();
  await page.getByRole("button", { name: /Save trip · Ooty/ }).click();
  await more.click();
  await expect(page.getByText("Kochi weekend", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /Save trip · Ooty/ }),
  ).toHaveAttribute("aria-pressed", "true");
  await page.reload();
  await expect(more).toBeVisible();
  await page.getByRole("searchbox").fill("Kochi");
  await expect(page.getByText("Kochi weekend", { exact: true })).toBeVisible();
  await expect(page.getByText("Ooty weekend", { exact: true })).toHaveCount(0);
});
