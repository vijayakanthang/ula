import { test, expect } from "@playwright/test";
for (const width of [320, 390, 1366]) {
  test(
    "colour preference persists and follows system at " + width,
    async ({ page }) => {
      await page.setViewportSize({ width, height: 844 });
      await page.emulateMedia({ colorScheme: "dark" });
      await page.goto("/");
      const picker = page.getByRole("combobox", { name: "Colour theme" });
      const html = page.locator("html");
      await expect(html).toHaveCSS("background-color", "rgb(16, 24, 22)");
      await picker.selectOption("light");
      await expect(html).toHaveCSS("background-color", "rgb(255, 251, 245)");
      await page.goto("/explore");
      await expect(picker).toHaveValue("light");
      await picker.selectOption("dark");
      await page.emulateMedia({ colorScheme: "light" });
      await page.reload();
      await expect(picker).toHaveValue("dark");
      await expect(html).toHaveCSS("background-color", "rgb(16, 24, 22)");
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
      await picker.selectOption("system");
      await expect(html).toHaveCSS("background-color", "rgb(255, 251, 245)");
    },
  );
}
