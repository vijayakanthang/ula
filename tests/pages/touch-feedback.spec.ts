import { expect, test } from "@playwright/test";

test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });
test("touch feedback follows the control and Create opens quickly", async ({
  page,
  browserName,
}) => {
  const res = await page.request.post("/api", {
    data: {
      action: "register",
      data: {
        name: "Tester",
        username: "u" + crypto.randomUUID().slice(0, 14),
        password: crypto.randomUUID(),
        birth_date: "1990-01-01",
      },
    },
  });
  expect(res.ok()).toBeTruthy();
  await page.goto("/trips");
  const dock = page.getByRole("navigation", { name: "Main navigation" });
  const create = page.getByRole("button", { name: "Create", exact: true });
  await expect(create).toBeVisible();
  if (browserName !== "firefox") {
    for (const target of [
      create,
      dock.locator("a").first(),
      create.locator("svg"),
      dock.getByRole("link", { name: "Chat" }),
    ]) {
      await expect(target).toHaveCSS(
        "-webkit-tap-highlight-color",
        "rgba(0, 0, 0, 0)",
      );
    }
  }
  await expect(create).toHaveCSS("touch-action", "manipulation");
  const explore = dock.getByRole("link", { name: "Explore" });
  const pointer = { pointerType: "touch", isPrimary: true };
  await explore.dispatchEvent("pointerdown", pointer);
  await expect(explore).toHaveAttribute("data-pressed", "true");
  await expect(explore).toHaveCSS("border-radius", "30px");
  await explore.dispatchEvent("pointercancel", pointer);
  await expect(explore).not.toHaveAttribute("data-pressed", "true");
  await create.tap();
  const sheet = page.getByRole("dialog", { name: "What are we planning?" });
  await expect(sheet).toBeVisible();
  expect(
    await sheet.evaluate((el) =>
      parseFloat(getComputedStyle(el).animationDuration),
    ),
  ).toBeLessThanOrEqual(0.16);
  await page.keyboard.press("Escape");
  await expect(create).toBeFocused();
  await page.keyboard.press("Tab");
  await page.keyboard.press("Shift+Tab");
  await expect(create).toBeFocused();
  await expect(create).toHaveCSS("outline-style", "solid");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await create.tap();
  await expect(sheet).toHaveCSS("animation-name", "none");
});
