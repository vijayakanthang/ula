import { test, expect } from "@playwright/test";
test("idea to private plan with a second traveller", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(!baseURL?.startsWith("http://localhost:"));
  await page.setViewportSize({ width: 390, height: 844 });
  const other = await browser.newContext({ baseURL });
  try {
    const api = "/api/ideas";
    expect(
      (await page.request.post(api, { data: { action: "post" } })).status(),
    ).toBe(401);
    for (const r of [page.request, other.request])
      expect(
        (
          await r.post("/api", {
            data: {
              action: "register",
              data: {
                username: "u" + crypto.randomUUID().slice(0, 14),
                password: crypto.randomUUID(),
                birth_date: "1990-01-01",
                name: "Nila",
              },
            },
          })
        ).ok(),
      ).toBeTruthy();
    const place = "Varkala " + crypto.randomUUID().slice(0, 5);
    await page.goto("/ideas");
    await page.getByLabel("Destination").fill(place);
    await page
      .getByLabel("Your idea")
      .fill("A relaxed weekend with sunrise walks?");
    await page.getByText("Post idea", { exact: true }).click();
    await expect(page.getByText(place, { exact: true })).toBeVisible();
    const listing = async () =>
      (await (await other.request.get(api)).json()).posts.find(
        (p: any) => p.place === place,
      );
    const entry = await listing();
    expect(entry.author).toBeUndefined();
    const act = (action: string) =>
      other.request.post(api + "?thread=" + entry.created + "-" + entry.id, {
        data: { action, id: entry.id, text: "Can we travel by train?" },
      });
    expect((await act("remove")).ok()).toBeFalsy();
    expect((await act("interest")).ok()).toBeTruthy();
    expect((await act("reply")).ok()).toBeTruthy();
    await page.reload();
    const card = page.getByRole("article").filter({ hasText: place });
    await expect(card).toContainText("1 interested");
    await expect(card).toContainText("Can we travel by train?");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth),
    ).toBe(390);
    await card.getByText("Create private trip").click();
    await expect(page.locator(".hero")).toContainText(place);
    await page.goto("/ideas");
    await card.getByText("Draft open trip").click();
    await expect(page.getByLabel("Listing title")).toHaveValue("");
    await expect(page.getByLabel("Public description")).toHaveValue("");
    await expect(
      page.getByRole("button", { name: "Publish listing" }),
    ).toBeVisible();
  } finally {
    await other.close();
  }
});
