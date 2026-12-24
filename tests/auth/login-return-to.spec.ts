import { test, expect } from "@playwright/test";

test("login offers only username, password and Google", async ({ page }) => {
  await page.goto("/login");
  await expect(page.locator("input")).toHaveCount(2);
  await expect(page.getByLabel("Username", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Continue with Google" }),
  ).toBeVisible();
  await expect(page.locator(".side,.bottom")).toHaveCount(0);
});
for (const target of [
  "/invite/KODAI26",
  "https://evil.com",
  "//evil.com",
  "/\\evil.com",
  "/%2Fevil.com",
]) {
  test("return destination " + target, async ({ page, request }) => {
    const username = "u" + crypto.randomUUID().slice(0, 16),
      password = crypto.randomUUID();
    const setup = await request.post("/api", {
      data: {
        action: "register",
        data: {
          username,
          password,
          birth_date: "1990-01-01",
          name: "Traveler",
        },
      },
    });
    expect(setup.ok()).toBeTruthy();
    await page.goto("/login?returnTo=" + encodeURIComponent(target));
    await page.getByLabel("Username", { exact: true }).fill(username);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign in", exact: true }).click();
    await expect(page).toHaveURL(
      target.startsWith("/invite") ? target : "/trips",
      { timeout: 20000 },
    );
  });
}
test("signup checks age without persisting a minor account", async ({
  page,
}) => {
  await page.goto("/login");
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page
    .getByLabel("Username", { exact: true })
    .fill("u" + crypto.randomUUID().slice(0, 20));
  await page.getByLabel("Password", { exact: true }).fill(crypto.randomUUID());
  await page
    .getByRole("button", { name: "Create account", exact: true })
    .click();
  await page.getByLabel("Display name").fill("Traveler");
  await page.getByLabel("Birth date").fill("2020-01-01");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page.getByText(/at least 18/i)).toBeVisible();
  await page.getByLabel("Birth date").fill("1990-01-01");
  await page.getByRole("button", { name: "Continue", exact: true }).click();
  await expect(page).toHaveURL("/trips", { timeout: 20000 });
});
test("Google starts PKCE with a sanitized callback", async ({ page }) => {
  test.skip(
    !process.env.NEXT_PUBLIC_SUPABASE_URL,
    "Requires a configured Supabase URL",
  );
  await page.goto(
    "/login?returnTo=" +
      encodeURIComponent("/trips/public/kodaikanal-5d?intent=clone"),
  );
  const callback = new URL("/auth/callback", page.url());
  callback.searchParams.set("next", "/trips/public/kodaikanal-5d?intent=clone");
  await page.route("**/auth/v1/authorize**", (r) => r.abort());
  const req = page.waitForRequest("**/auth/v1/authorize**");
  await page.getByRole("button", { name: "Continue with Google" }).click();
  const params = new URL((await req).url()).searchParams;
  expect(params.get("redirect_to")).toBe(callback.href);
  expect(params.get("provider")).toBe("google");
  expect(params.get("code_challenge")).toBeTruthy();
});
