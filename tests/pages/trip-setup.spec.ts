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
    await page.getByLabel("Budget per person").fill("1200.50");
    await page.getByLabel("Transport", { exact: true }).fill("Train");
    await button("Continue").click();
    await expect(ticket).toContainText("Transport: Train");
    await expect(page.getByText("Weekend getaway")).toBeVisible();
    await fits();
    await button("Create trip").click();
    await expect(page.locator(".hero")).toBeVisible();
    await expect(page).toHaveURL(/\/trips\/[a-z0-9_-]+$/i);
    const tripUrl = page.url();
    await page.locator(".tripTools").getByText("Plan").click();
    await expect(page).toHaveURL(tripUrl + "/plan");
    await page.reload();
    await expect(page.locator(".tripTools [aria-current]")).toHaveText("Plan");
    await page.locator(".tripTools").getByText("Overview").click();
    await expect(page).toHaveURL(tripUrl);
    await page.goBack();
    await expect(page.locator(".tripTools [aria-current]")).toHaveText("Plan");
    await page.goto("/trips");
    await button("Hosting").click();
    await button("Archive Weekend getaway on this device").click();
    await button("Archived").click();
    await button("Restore Weekend getaway on this device").click();
    await button("All").click();
    await fits();
    const data = await (
      await page.request.post("/api", { data: { action: "load" } })
    ).json();
    expect(data.trips[0].budget.amount).toBe(120050);
    expect(data.trips[0].notes[0].text).toContain("Transport: Train");
    await button("Create").click();
    await page
      .getByRole("dialog")
      .getByRole("link", { name: /Join with a code/ })
      .click();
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

test("host intent opens the listing editor but does not publish automatically", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const reg = await page.request.post("/api", {
    data: {
      action: "register",
      data: {
        username: "u" + crypto.randomUUID().slice(0, 16),
        password: crypto.randomUUID(),
        birth_date: "1990-01-01",
        name: "Vani",
      },
    },
  });
  expect(reg.ok()).toBeTruthy();
  await page.goto("/trips/new?mode=open");
  await page.getByLabel("Trip name").fill("Kayak weekend");
  await page.getByLabel("Destination").fill("Alleppey");
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  await button("Continue").click();
  await button("Skip").click();
  await button("Continue").click();
  await button("Create trip & review listing").click();
  await expect(button("Publish listing")).toBeVisible();
  const data = await (
    await page.request.post("/api", { data: { action: "load" } })
  ).json();
  expect(data.trips[0].open).toBeFalsy();
});

test("chat text follows a trip across section changes", async ({ page }) => {
  await page.goto("/trips#Sample");
  await page.locator(".tripTools").getByText("Chat").click();
  const input = page.getByRole("textbox", { name: "Message", exact: true });
  await input.fill("Let's catch the sunrise");
  await page.getByRole("button", { name: "Back to trip" }).click();
  await page.locator(".tripTools").getByText("Chat").click();
  await expect(input).toHaveValue("Let's catch the sunrise");
});
