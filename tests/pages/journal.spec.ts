import { test, expect } from "@playwright/test";
test("public highlights and comparison", async ({ page, baseURL }) => {
  await page
    .context()
    .addCookies([{ name: "ula", value: "expired", url: baseURL! }]);
  const listings = ["Lake", "Coast", "Forest", "River"].map((place, i) => ({
    place,
    id: "sample" + i,
    story: {
      title: place + " tour",
      text: "Trail",
      days: 2,
      cost: 200000,
      photos: [],
      plan: [],
    },
  }));
  await page.route("**/api/discovery*", (r) =>
    r.fulfill({ json: { listings, trips: [] } }),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Preview Lake tour" }).click();
  await page.getByLabel("Next highlight").click();
  await expect(page.getByRole("dialog")).toContainText("Coast");
  await page.goto("/explore");
  await page.getByRole("button", { name: "Compare trips" }).click();
  const box = page.getByRole("dialog");
  for (const i of [0, 1, 2]) await box.getByRole("checkbox").nth(i).check();
  await expect(box.getByRole("checkbox").last()).toBeDisabled();
  await box.getByText("Compare selected (3)").click();
  await expect(box).toContainText("Forest");
});
