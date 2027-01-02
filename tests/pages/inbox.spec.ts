import { test, expect } from "@playwright/test";
test("direct conversations require reciprocal follows and respect blocks", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(!baseURL?.startsWith("http://localhost:"));
  const a = page.request,
    b = (await browser.newContext({ baseURL })).request;
  const one = "u" + crypto.randomUUID().slice(0, 8),
    two = "u" + crypto.randomUUID().slice(0, 8);
  const endpoint = "/api/direct?handle=" + two;
  expect((await a.get(endpoint)).status()).toBe(401);
  for (const [client, name] of [
    [a, one],
    [b, two],
  ] as const) {
    expect(
      (
        await client.post("/api", {
          data: {
            action: "register",
            data: {
              username: name,
              name,
              password: crypto.randomUUID(),
              birth_date: "1990-01-01",
            },
          },
        })
      ).ok(),
    ).toBeTruthy();
    expect(
      (
        await client.post("/api/community", {
          data: { action: "publish", handle: name, name, bio: "" },
        })
      ).ok(),
    ).toBeTruthy();
  }
  await a.post("/api/community", { data: { action: "follow", handle: two } });
  const data = {
    id: crypto.randomUUID(),
    handle: two,
    text: "Ready for the trail?",
  };
  expect((await a.post("/api/direct", { data })).status()).toBe(404);
  await b.post("/api/community", { data: { action: "follow", handle: one } });
  for (let j = 0; j < 2; j++)
    expect((await a.post("/api/direct", { data })).ok()).toBeTruthy();
  const messages = await b.get("/api/direct?handle=" + one);
  expect(messages.headers()["cache-control"]).toContain("no-store");
  expect((await messages.json()).messages).toEqual([
    { id: data.id, time: expect.any(Number), text: data.text, mine: false },
  ]);
  await page.goto("/chat");
  await page.getByRole("button", { name: new RegExp(two) }).click();
  await expect(page.getByRole("log")).toContainText(data.text);
  await b.post("/api/community", { data: { action: "block", handle: one } });
  expect((await a.get(endpoint)).status()).toBe(404);
  expect((await a.post("/api/direct", { data })).status()).toBe(404);
});
test("mobile calculator and swipe between tools", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/trips#Sample");
  await page.locator(".tripTools").getByText("Money").click();
  await page.getByRole("button", { name: "Quick calculator" }).click();
  const calc = page.getByRole("dialog", { name: "Quick calculator" });
  for (const name of ["1", "7", "5", "0", "÷", "5", "="])
    await calc.getByRole("button", { name, exact: true }).click();
  await expect(calc.locator("output")).toHaveText("350");
  await page.keyboard.press("Escape");
  await page.locator("main").evaluate((el) => {
    for (const [type, x] of [
      ["touchstart", 310],
      ["touchend", 100],
    ] as const) {
      const t = new Touch({
        identifier: 1,
        target: el,
        clientX: x,
        clientY: 310,
      });
      el.dispatchEvent(
        new TouchEvent(type, {
          bubbles: true,
          touches: type === "touchstart" ? [t] : [],
          changedTouches: [t],
        }),
      );
    }
  });
  await expect(page.locator(".tripTools [aria-current]")).toHaveText(
    "Memories",
  );
});
