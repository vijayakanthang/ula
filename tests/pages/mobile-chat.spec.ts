import { expect, test } from "@playwright/test";
for (const width of [320, 390, 430]) {
  test(`Mobile Chat shares a stop and keeps the draft at ${width}px`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: width === 320 ? 640 : 844 });
    await page.goto("/trips#Sample");
    await page.locator(".hero").waitFor();
    const tabs = page.locator(".tripTools");
    const button = (name: string) =>
      page.getByRole("button", { name, exact: true });
    await tabs.getByText("Chat").click();
    await expect(tabs.getByText("Chat")).toBeVisible();
    const draft = page.getByLabel("Message", { exact: true });
    await draft.fill("Meet here");
    await button("Open itinerary").click();
    await button("Next day").click();
    await button("Add Botanical Gardens to message").click();
    await expect(draft).toHaveValue(
      /Meet here\nDay 2 · 09:00 · Botanical Gardens/,
    );
    await expect(button("Send message")).toBeInViewport({ ratio: 1 });
    await button("Send message").click();
    await expect(page.getByRole("log")).toContainText("Botanical Gardens");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(width);
    await button("Open itinerary").click();
    await button("View day in Plan").click();
    await expect(
      page.getByRole("button", { name: /Day 2/ }).first(),
    ).toHaveAttribute("aria-pressed", "true");
  });
}

test("One-time location requires review and sends only after confirmation", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "geolocation", {
      value: {
        getCurrentPosition: (ok: (data: unknown) => void) => {
          sessionStorage.setItem("test-location", "requested");
          ok({
            coords: { latitude: 12.345679, longitude: 80.123457, accuracy: 25 },
          });
        },
      },
    });
  });
  await page.goto("/trips#Sample");
  await page.locator(".tripTools").getByText("Chat").click();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true });
  const open = async () => {
    await button("Add attachment").click();
    await button("Location pin").click();
  };
  await open();
  expect(
    await page.evaluate(() => sessionStorage.getItem("test-location")),
  ).toBeNull();
  await button("Get location once").click();
  await expect(page.getByRole("dialog")).toContainText("12.34568");
  await button("Cancel").click();
  const pin = page
    .getByRole("log")
    .getByRole("link", { name: /OpenStreetMap/ });
  await expect(pin).toHaveCount(0);
  await open();
  await button("Get location once").click();
  await button("Share pin with group").click();
  await expect(pin).toHaveAttribute(
    "href",
    "https://www.openstreetmap.org/?mlat=12.34568&mlon=80.12346",
  );
});
