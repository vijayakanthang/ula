// Only run with a disposable local server and the test Google provider stub.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const baseURL = "http://localhost:3025";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});
try {
  for (const width of [390, 1366]) {
    const page = await browser.newPage({
      baseURL,
      viewport: { width, height: 844 },
    });
    page.setDefaultTimeout(8000);
    await page.route("https://accounts.google.com/**", async (r) => {
      const u = new URL(r.request().url());
      const callback = new URL("/api/identity", baseURL);
      callback.searchParams.set("code", "4/test");
      callback.searchParams.set("state", u.searchParams.get("state"));
      await r.fulfill({ status: 302, headers: { location: callback.href } });
    });
    await page.goto(width === 390 ? "/#Account" : "/#Explore");
    if (width === 1366)
      await page
        .getByRole("button", { name: "Join trip", exact: true })
        .first()
        .click();
    await page.getByLabel("Username or email", { exact: true }).waitFor();
    await page.getByLabel("Password", { exact: true }).waitFor();
    assert.equal(await page.locator("input[type=password]").count(), 1);
    await page.getByText("Continue with Google", { exact: true }).click();
    if (width === 390) {
      assert.equal(
        await page.getByLabel("Display name").inputValue(),
        "Test traveler",
      );
      assert.equal(await page.locator("form").count(), 1);
      assert.equal(await page.locator("input[type=password]").count(), 0);
      assert.equal(await page.getByText("Sign in to Ula").count(), 0);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      await page.getByLabel("Birth date").fill("1990-01-01");
      await page.getByText("Finish sign-up", { exact: true }).click();
    }
    await page.waitForURL(baseURL + (width === 390 ? "/#Trips" : "/#Join"));
    if (width === 1366)
      await page.getByRole("textbox", { name: "Invite code" }).waitFor();
    assert.ok(
      (await page.context().cookies()).some(
        (c) => c.name === "ula" && c.httpOnly,
      ),
    );
    if (width === 390)
      await page
        .getByRole("button", { name: "Create trip", exact: true })
        .first()
        .waitFor();
    await page.getByRole("button", { name: "Account", exact: true }).click();
    await page.getByText("Change name", { exact: true }).click();
    assert.equal(await page.locator("input[type=password]").count(), 0);
    await page.goto("/api/identity?state=direct-invalid&code=invalid");
    await page.getByText(/Google sign-in could not finish/).waitFor();
    assert.equal(page.url(), baseURL + "/api/identity");
    console.log(width, "Google callback and failure recovery passed");
  }
} finally {
  await browser.close();
}
