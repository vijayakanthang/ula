import { expect, test } from "@playwright/test";

for (const width of [320, 390]) {
  test(
    "Mobile album navigation and consent at " + width + "px",
    async ({ browser, baseURL }) => {
      const page = await browser.newPage({
        baseURL,
        viewport: { width, height: width === 320 ? 640 : 844 },
        isMobile: true,
        hasTouch: true,
      });
      const button = (name: string) =>
        page.getByRole("button", { name, exact: true });
      const fits = async () =>
        expect(
          await page.evaluate(() => document.documentElement.scrollWidth),
        ).toBe(width);
      await page.goto("/trips#Sample");
      await page.locator(".hero").waitFor();
      await page.locator(".tripTools").getByText("Memories").click();
      await expect(button("View full photo")).toHaveCount(4);
      await page.getByRole("button", { name: /Trip replay/ }).click();
      await button("Next slide").click();
      await fits();
      await button("Close replay").click();
      await button("Add photos").click();
      await page
        .locator("input[type=file]")
        .setInputFiles(["public/assets/images/heroes/hills.webp", "public/assets/images/heroes/hills-mobile.webp"]);
      await page
        .getByRole("combobox", { name: "Day", exact: true })
        .selectOption("4");
      await page.getByLabel("Caption").fill("Hill station");
      await expect(page.getByLabel(/Allow the leader/)).not.toBeChecked();
      await fits();
      await button("Save to album").click();
      await button("Day 4").click();
      await expect(button("View full photo")).toHaveCount(3);
      await button("View full photo").first().click();
      const viewer = page.getByRole("dialog");
      await expect(viewer).toContainText("1 of 3");
      const photo = viewer.getByRole("img");
      const touch = async (type: string, x: number) =>
        photo.evaluate(
          (img, [type, x]: [string, number]) => {
            const point = new Touch({
              identifier: 1,
              target: img,
              clientX: x,
              clientY: 160,
            });
            img.dispatchEvent(
              new TouchEvent(type, {
                bubbles: true,
                touches: type === "touchend" ? [] : [point],
                changedTouches: [point],
              }),
            );
          },
          [type, x] as [string, number],
        );
      await touch("touchstart", 225);
      await touch("touchend", 45);
      await expect(viewer).toContainText("2 of 3");
      await viewer.getByLabel("Allow in public story").check();
      await button("Zoom in").click();
      await expect(button("Zoom out")).toBeVisible();
      await button("Zoom out").click();
      await button("Add to favourites").click();
      await expect(button("Remove from favourites")).toBeVisible();
      await button("Previous photo").click();
      await expect(
        viewer.getByLabel("Allow in public story"),
      ).not.toBeChecked();
      await button("Next photo").click();
      await expect(viewer.getByLabel("Allow in public story")).toBeChecked();
      await button("Like").click();
      await button("Comments (0)").click();
      await page.getByLabel("Comment", { exact: true }).fill("Nice view");
      await button("Post comment").click();
      await expect(viewer).toContainText("Nice view");
      expect(
        await viewer.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
      await button("Close photo").click();
      await button("Favourites").click();
      await expect(button("View full photo")).toHaveCount(1);
      await button("Day 2").click();
      await expect(page.getByText("No favourites for day 2 yet")).toBeVisible();
      await button("Favourites").click();
      await button("Add photos").click();
      await expect(
        page.getByRole("combobox", { name: "Day", exact: true }),
      ).toHaveValue("2");
      await button("Cancel upload").click();
      await button("All days").click();
      await expect(button("View full photo")).toHaveCount(6);
      await fits();
      await page.close();
    },
  );
}
