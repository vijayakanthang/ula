import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";
for (const width of [390, 1366]) {
  test(
    "profile, settings search and activity at " + width,
    async ({ page, baseURL }) => {
      test.skip(!baseURL?.startsWith("http://localhost:"));
      await page.setViewportSize({ width, height: 844 });
      const response = await page.request.post("/api", {
        data: {
          action: "register",
          data: {
            username: "u" + crypto.randomUUID().slice(0, 14),
            password: crypto.randomUUID(),
            name: "Nila Raman",
            birth_date: "1990-01-01",
          },
        },
      });
      expect(response.ok()).toBeTruthy();
      await page.route("**/api/community?summary=1", (r) =>
        r.fulfill({ json: { unread: 3 } }),
      );
      await page.goto("/");
      await expect(
        page.getByRole("link", { name: "Activity, 3 unread" }),
      ).toHaveAttribute("href", "/community");
      await page.getByRole("link", { name: "Account", exact: true }).click();
      const search = page.getByRole("searchbox", { name: "Search settings" });
      await expect(search).toBeVisible();
      await expect(
        page.getByRole("region", { name: "My profile" }),
      ).toContainText("Nila Raman");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await page.evaluate(() => document.fonts.ready);
      await page.screenshot({
        path: test.info().outputPath("account-" + width + ".jpg"),
        fullPage: true,
      });
      const violations = (
        await new AxeBuilder({ page })
          .withRules(["color-contrast", "target-size"])
          .analyze()
      ).violations;
      expect(
        violations.flatMap((v) =>
          v.nodes.map((n) => [n.target, n.failureSummary]),
        ),
      ).toEqual([]);
      await search.fill("password");
      await expect(
        page.getByRole("button", { name: "Change password" }),
      ).toBeVisible();
      await expect(
        page.getByRole("button", { name: "Delete account" }),
      ).toBeHidden();
      await search.fill("nonexistent");
      await page.getByRole("button", { name: "Clear search" }).click();
      await expect(search).toHaveValue("");
      await page.getByRole("link", { name: "Profile & activity" }).click();
      await expect(
        page.getByRole("heading", { name: "Community activity" }),
      ).toBeVisible();
    },
  );
}
