import { expect, test } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

for (const width of [320, 1366]) {
  test.describe("Workspace at " + width, () => {
    test.use({ viewport: { width, height: width === 320 ? 640 : 900 } });
    test("a load failure keeps the invite available for retry", async ({
      page,
    }) => {
      let offline = true;
      await page.route("**/api", (r) => {
        if (offline) {
          return r.abort();
        }
        return r.fulfill({ json: { trips: [], listings: [] } });
      });
      await page.goto("/invite/KODAI26");
      const retry = page.getByRole("button", { name: "Try again" });
      await expect(retry).toBeVisible();
      await expect(page).toHaveURL(/\/invite\/KODAI26$/);
      offline = false;
      await retry.click();
      await expect(page).toHaveURL("/login?returnTo=%2Finvite%2FKODAI26");
    });
    test("legal pages cross-link and offer a direct route home", async ({
      page,
    }) => {
      await page.goto("/privacy");
      await page.getByRole("link", { name: "Terms of use" }).click();
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Terms of use",
      );
      await expect(
        page.getByRole("link", { name: "Privacy policy" }),
      ).toBeVisible();
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      const audit = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag22aa"])
        .analyze();
      expect(audit.violations.map((v) => v.id)).toEqual([]);
      await page.getByRole("link", { name: "Ula home" }).click();
      await expect(page).toHaveURL("/");
    });
    test("staff can cancel a moderation decision before submitting", async ({
      page,
    }) => {
      let actions = 0;
      await page.route("**/api", (r) => {
        if (r.request().postDataJSON().action === "moderate") actions++;
        return r.fulfill({
          json: {
            user: { id: "reviewer", staff: true, name: "Reviewer" },
            trips: [],
            listings: [],
            reviews: [
              {
                listing: {
                  id: "test",
                  place: "Ooty",
                  open: {
                    title: "Lake walk",
                    details: "Day trip",
                    seats: 2,
                    cost: 20000,
                  },
                },
                hidden: false,
                reasons: ["Incorrect details"],
              },
            ],
          },
        });
      });
      await page.goto("/trips#Moderation");
      await page.getByRole("button", { name: "Hide trip" }).click();
      const dialog = page.getByRole("dialog");
      await expect(dialog).toContainText("Ooty");
      await dialog.getByRole("button", { name: "Cancel" }).click();
      expect(actions).toBe(0);
      await page.getByRole("button", { name: "Hide trip" }).click();
      await dialog.getByRole("button", { name: "Hide trip" }).click();
      await expect.poll(() => actions).toBe(1);
    });
  });
}

test("private trip URLs enforce login and membership", async ({ page }) => {
  await page.goto("/trips/unavailable/chat");
  await expect(page).toHaveURL("/login?returnTo=%2Ftrips%2Funavailable%2Fchat");
  await page.route("**/api", (r) =>
    r.fulfill({
      json: {
        user: { id: "visitor", name: "Visitor" },
        trips: [],
        listings: [],
      },
    }),
  );
  await page.goto("/trips/unavailable/chat");
  await expect(page).toHaveURL("/trips");
  await expect(page.getByRole("log")).toHaveCount(0);
});
