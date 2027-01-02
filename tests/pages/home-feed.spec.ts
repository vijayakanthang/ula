import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
test.beforeEach(async ({ page }) => {
  // The client fixture must not mix with server-rendered listings from another test.
  await page.context().addCookies([
    {
      name: "ula",
      value: "expired-test-session",
      url: process.env.TEST_URL || "http://localhost:3000",
    },
  ]);
  await page.route("**/api/discovery*", (r) =>
    r.fulfill({
      json: {
        user: null,
        trips: [],
        listings: [
          {
            id: "kodaikanal-5d",
            place: "Kodaikanal",
            story: {
              title: "Five days by the lake",
              photos: ["/assets/images/heroes/hills.webp"],
              text: "Mountain walks",
              cost: 500000,
              plan: [{ day: 5, title: "Lake" }],
            },
          },
        ],
      },
    }),
  );
  await page.goto("/");
});
test("anonymous feed", async ({ page }) => {
  await expect(page.getByText("Five days by the lake").first()).toBeVisible();
  await expect(page).toHaveURL("/");
});
test("read a public card", async ({ page }) => {
  await page.getByText("Five days by the lake").first().click();
  await expect(page).toHaveURL("/trips/public/kodaikanal-5d");
});
test("resume planning", async ({ page }) => {
  await page
    .getByText(/Plan a trip/i)
    .first()
    .click();
  await expect(page).toHaveURL("/login?returnTo=%2Ftrips%2Fnew");
});
test("mobile island", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator(".bottom :is(button,a)")).toHaveText([
    "Home",
    "Explore",
    "Create",
    "My Trips",
    "Profile",
  ]);
  await expect(page.locator(".tripTools")).toHaveCount(0);
});
test("accessible contrast and targets", async ({ page }) => {
  await expect(page.getByText("Five days by the lake").first()).toBeVisible();
  for (const [width, colorScheme] of [
    [390, "light"],
    [1280, "light"],
    [390, "dark"],
    [1280, "dark"],
  ] as const) {
    await page.emulateMedia({ colorScheme });
    await page.setViewportSize({ width, height: 844 });
    await page.waitForTimeout(350);
    const report = await new AxeBuilder({ page })
      .withRules(["color-contrast", "target-size"])
      .analyze();
    expect(
      report.violations.flatMap((v) =>
        v.nodes.map((n) => [n.target, n.failureSummary]),
      ),
    ).toEqual([]);
  }
});
test("device bookmarks survive reload and support filtering", async ({
  page,
}) => {
  const mark = page.getByRole("button", { name: /Save trip ·/ });
  await mark.click();
  await page.reload();
  await page.getByText("Saved on this device", { exact: true }).click();
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await mark.click();
  await expect(
    page.getByText("No trips saved on this device yet"),
  ).toBeVisible();
});
test("layout preference and public link sharing", async ({ page, context }) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await page.evaluate(() =>
    Object.defineProperty(navigator, "share", { value: undefined }),
  );
  await page.getByRole("button", { name: "Feed view" }).click();
  await page.getByRole("button", { name: /Share trip ·/ }).click();
  await expect(page.getByText("Link copied")).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(
    new URL("/trips/public/kodaikanal-5d", page.url()).href,
  );
  await page.reload();
  await expect(page.getByRole("button", { name: "Feed view" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await page.getByRole("button", { name: "Grid view" }).click();
  await expect(page.getByRole("button", { name: "Grid view" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
});
test("compact grid keeps all three card actions reachable on narrow phones", async ({
  page,
}) => {
  await page.setViewportSize({ width: 320, height: 740 });
  await page.getByRole("button", { name: "Grid view" }).click();
  const card = page.getByRole("article").first();
  const actions = card
    .getByRole("button")
    .or(card.getByRole("link", { name: /Clone this plan/ }));
  await expect(actions).toHaveCount(3);
  const boxes = await actions.evaluateAll((nodes) =>
    nodes
      .map((n) => n.getBoundingClientRect().toJSON())
      .sort((a, b) => a.x - b.x),
  );
  for (const [i, box] of boxes.entries()) {
    expect(box.width).toBeGreaterThanOrEqual(44);
    expect(box.height).toBeGreaterThanOrEqual(44);
    expect(box.x).toBeGreaterThanOrEqual(i ? boxes[i - 1].right : 0);
    expect(box.right).toBeLessThanOrEqual(320);
  }
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toEqual(320);
});

for (const width of [320, 768, 1024, 1366]) {
  test(
    "Create menu restores focus and keeps host intent at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 760 });
      const create = page.getByRole("button", { name: "Create", exact: true });
      await create.click();
      const sheet = page.getByRole("dialog", { name: "What are we planning?" });
      await expect(sheet.getByRole("link")).toHaveCount(4);
      await page.keyboard.press("Escape");
      await expect(create).toBeFocused();
      await create.click();
      await sheet.getByRole("link", { name: /Host an open trip/ }).click();
      await expect(page).toHaveURL(
        "/login?returnTo=%2Ftrips%2Fnew%3Fmode%3Dopen",
      );
    },
  );
}
