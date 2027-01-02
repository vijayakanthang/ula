import { test, expect } from "@playwright/test";
test("a host publishes, a visitor asks and applies, membership stays private", async ({
  page,
  browser,
  baseURL,
}) => {
  test.skip(!baseURL?.startsWith("http://localhost:"));
  const second = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
  });
  const visitor = await second.newPage();
  try {
    for (const [p, name] of [
      [page, "Anu"],
      [visitor, "Priya"],
    ] as const) {
      const r = await p.request.post("/api", {
        data: {
          action: "register",
          data: {
            username: "u" + crypto.randomUUID().slice(0, 14),
            password: crypto.randomUUID(),
            birth_date: "1990-01-01",
            name,
          },
        },
      });
      expect(r.ok()).toBeTruthy();
    }
    const create = await page.request.post("/api", {
      data: {
        action: "create",
        data: {
          name: "Private weekend",
          place: "Varkala",
          start: "",
          end: "",
          guests: [],
        },
      },
    });
    const { id } = await create.json();
    await page.goto("/trips");
    await page.getByText("Private weekend", { exact: true }).first().click();
    await page.getByText("Open trip", { exact: true }).first().click();
    await page.getByLabel("Listing title").fill("Sunrise walks in Varkala");
    await page.getByLabel("Cost per person").fill("4000");
    await page.getByLabel("Month").fill("February");
    await page.getByLabel("Duration").fill("3 days");
    await page.getByLabel("Pace").fill("Slow mornings");
    await page.getByLabel("Shared costs").fill("Split local transport");
    await page
      .getByLabel("Public description")
      .fill("Beach walks and a beginner surf lesson.");
    await page.getByRole("button", { name: "Publish listing" }).click();
    await expect(page.getByText("Edit listing")).toBeVisible();
    const link = "/trips/open/" + id;
    const bookmark = (p: typeof page) =>
      p
        .locator("article")
        .filter({ has: p.locator('a[href="' + link + '"]') })
        .getByRole("button", { name: /Save trip/ });
    await visitor.goto("/explore?mode=open");
    await bookmark(visitor).click();
    await expect(bookmark(visitor)).toHaveAttribute("aria-pressed", "true");
    const fresh = await browser.newContext({
      baseURL,
      storageState: { cookies: await second.cookies(), origins: [] },
    });
    try {
      const desktop = await fresh.newPage();
      await desktop.goto("/explore");
      await desktop.getByRole("button", { name: "Saved to account" }).click();
      await expect(bookmark(desktop)).toHaveAttribute("aria-pressed", "true");
      await desktop.goto("/explore?mode=open");
      await bookmark(desktop).click();
      await expect(bookmark(desktop)).toHaveAttribute("aria-pressed", "false");
    } finally {
      await fresh.close();
    }
    await visitor.reload();
    await expect(bookmark(visitor)).toHaveAttribute("aria-pressed", "false");
    await visitor.goto(link);
    await expect(visitor.locator("body")).not.toContainText("Private weekend");
    await visitor
      .getByLabel("Public question or reply")
      .fill("Is the surf lesson included?");
    await visitor.getByText("Post reply").click();
    await expect(
      visitor.getByText("Is the surf lesson included?", { exact: true }),
    ).toBeVisible();
    await visitor.getByRole("button", { name: "Request to join" }).click();
    await visitor
      .getByLabel("Message to the host")
      .fill("I’m a beginner surfer. Happy to split transport.");
    await visitor.getByText("Send request").click();
    await expect(visitor.getByText(/Request sent/).first()).toBeVisible();
    expect(
      (
        await (
          await visitor.request.post("/api", { data: { action: "load" } })
        ).json()
      ).trips,
    ).toHaveLength(0);
  } finally {
    await second.close();
  }
});
