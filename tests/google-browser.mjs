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
    await page.goto("/#Account");
    await page.getByText("Continue with email", { exact: true }).click();
    await page.getByLabel("Password", { exact: true }).waitFor();
    await page.getByText("Sign-in options", { exact: true }).click();
    assert.equal(await page.locator("input[type=password]").count(), 0);
    await page.getByText("Continue with Google", { exact: true }).click();
    if (width === 390) {
      assert.equal(
        await page.getByLabel("Display name").inputValue(),
        "Test traveler",
      );
      assert.equal(await page.locator("form").count(), 1);
      assert.equal(await page.locator("input[type=password]").count(), 0);
      assert.equal(await page.getByText("Welcome back").count(), 0);
      assert.equal(
        await page.evaluate(() => document.documentElement.scrollWidth),
        width,
      );
      await page.locator("[name=adult]").check();
      await page.getByText("Finish sign-up", { exact: true }).click();
    }
    await page.waitForURL(baseURL + "/#Trips");
    assert.ok(
      (await page.context().cookies()).some(
        (c) => c.name === "ula" && c.httpOnly,
      ),
    );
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
