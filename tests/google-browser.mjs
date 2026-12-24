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
    await page.getByText("Continue with Google", { exact: true }).click();
    if (width === 390) {
      await page.getByLabel("Display name").fill("Test traveler");
      await page.getByLabel(/Choose a Ula password/).fill("test-user-fixture");
      await page.locator("[name=adult]").check();
      await page.getByText("Finish sign-up", { exact: true }).click();
    }
    await page.waitForURL(baseURL + "/#Trips");
    assert.ok(
      (await page.context().cookies()).some(
        (c) => c.name === "ula" && c.httpOnly,
      ),
    );
    await page.goto("/api/identity?state=direct-invalid&code=invalid");
    await page.getByText(/Google sign-in could not finish/).waitFor();
    assert.equal(page.url(), baseURL + "/api/identity");
    console.log(width, "Google callback and failure recovery passed");
  }
} finally {
  await browser.close();
}
