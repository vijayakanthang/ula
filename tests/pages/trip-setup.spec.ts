import { test, expect } from "@playwright/test";

for (const width of [320, 1366]) {
  test(`create, resume and verify invitations at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 900 });
    const reg = await page.request.post("/api", {
      data: {
        action: "register",
        data: {
          username: "u" + crypto.randomUUID().slice(0, 16),
          password: crypto.randomUUID(),
          birth_date: "1990-01-01",
          name: "Sana",
        },
      },
    });
    expect(reg.ok()).toBeTruthy();
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    const fits = async () =>
      expect(
        await page.evaluate(() => document.documentElement.scrollWidth),
      ).toBe(width);
    await page.goto("/trips");
    await button("Create trip").click();
    await page.getByLabel("Trip name").fill("Weekend getaway");
    await page.getByLabel("Destination").fill("Kochi");
    const ticket = page.getByRole("region", { name: "Trip ticket preview" });
    await expect(ticket).toContainText("Kochi");
    await expect(ticket).toContainText("Dates flexible");
    await page.getByLabel("Start date").fill("2027-01-01");
    await page.getByLabel("End date").fill("2028-01-02");
    await expect(button("Continue")).toBeDisabled();
    await expect(page.locator("form").getByRole("alert")).toContainText(
      "366 days",
    );
    await fits();
    await page.getByLabel("End date").fill("2027-01-03");
    await button("Continue").click();
    await expect(
      page.getByRole("heading", { name: "Who’s coming?" }),
    ).toBeFocused();
    await expect(
      page.getByRole("progressbar", { name: "Trip setup" }),
    ).toHaveAttribute("aria-valuenow", "2");
    await button("Close").click();
    await button("Resume draft").click();
    await button("Skip").click();
    await expect(page.getByText("Weekend getaway")).toBeVisible();
    await fits();
    await button("Create trip").click();
    await expect(page.locator(".hero")).toBeVisible();
    await page.goto("/trips");
    await button("Join trip").click();
    const field = page.getByLabel("Invite code", { exact: true });
    await field.fill("abc");
    await expect(button("Join trip")).toBeDisabled();
    let attempts = 0;
    await page.route("**/api", async (route) => {
      if (route.request().postDataJSON().action !== "preview")
        return route.continue();
      if (!attempts++) return route.abort();
      return route.fulfill({
        json: {
          name: "Road trip",
          leader: "Maya",
          guest: "Sana",
          start: "",
          end: "",
        },
      });
    });
    await field.fill("https://suttrula.netlify.app/invite/ABCDEF123456");
    await button("Retry").click();
    await expect(page.getByText("Trip invitation")).toBeVisible();
    await expect(page.getByText(/claim Sana/)).toBeVisible();
    await expect(button("Join trip")).toBeEnabled();
    await fits();
  });
}
