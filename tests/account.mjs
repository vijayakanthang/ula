// Run against an isolated local server. Each viewport creates and deletes its own account.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});

async function exercise(viewport) {
  const context = await browser.newContext({
    viewport,
    hasTouch: viewport.width === 390,
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const fill = (label, value) =>
    page.getByLabel(label, { exact: true }).fill(value);
  const check = async (locator, step) => {
    await locator.waitFor();
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      viewport.width,
      step + " overflows",
    );
    assert.deepEqual(errors, []);
    console.log(viewport.width, step);
  };
  const email = crypto.randomUUID() + "@example.org";
  const password = crypto.randomUUID();
  const replacement = crypto.randomUUID();
  const signedIn = page.getByRole("button", { name: "Sign out", exact: true });
  try {
    await page.goto("http://localhost:3000/#Explore", {
      waitUntil: "networkidle",
      timeout: 60000,
    });
    await click("Account");
    await click("Create account");
    await fill("Name", "Nila");
    await fill("Username or email", email);
    await fill("Password", password);
    await page.getByLabel("Birth date").fill("1990-01-01");
    await page.locator('button[type="submit"]').click();
    await page
      .getByRole("button", { name: "Create trip", exact: true })
      .waitFor();
    await click("Account");
    await check(signedIn, "Registration");

    await click("Notifications");
    await check(page.getByText(/You’re all caught up/), "Empty notifications");
    assert.equal(await page.getByText(/Ooty getaway/).count(), 0);
    assert.equal(
      await page.getByRole("button", { name: "Mark all as read" }).isDisabled(),
      true,
    );
    await click("Account");
    await click("Generate recovery key");
    await fill("Current password", password);
    await click("Generate recovery key");
    const code = page.getByRole("status").locator("code");
    await check(code, "Recovery key");
    const key = await code.innerText();
    assert.ok(key);
    await click("I’ve saved my key");
    await code.waitFor({ state: "detached" });
    await click("Sign out");
    await signedIn.waitFor({ state: "detached" });
    await click("Account");
    await page.route("**/api/reset", (route) =>
      route.fulfill({ json: { enabled: true } }),
    );
    await click("Use a recovery key");
    await click("Reset by email");
    await check(page.getByLabel("Verified email address"), "Email recovery");
    assert.equal(await page.locator('input[name="code"]').count(), 0);
    await fill("Verified email address", email);
    await click("Send reset code");
    await check(page.getByLabel("Email reset code"), "Email reset code");
    await click("Start over");
    await click("Use a recovery key");
    await fill("Username or email", email);
    await page.getByLabel(/^Recovery key/).fill(key);
    await fill("New password", replacement);
    await click("Reset password");
    await page
      .getByRole("button", { name: "Create trip", exact: true })
      .waitFor();
    await click("Account");
    await check(signedIn, "Password reset");

    await click("Change name");
    await fill("Name", "Meera");
    await fill("Current password", replacement);
    await click("Change name");
    await check(page.getByRole("heading", { name: "Meera" }), "Profile update");

    const pending = page.waitForEvent("download");
    await click("Download my data");
    const download = await pending;
    assert.equal(download.suggestedFilename(), "ula-personal-data.json");
    const data = JSON.parse(await readFile(await download.path(), "utf8"));
    assert.equal(data.profile.name, "Meera");
    assert.deepEqual(data.trips, []);
    assert.deepEqual(data.pendingRequests, []);

    await click("Delete account");
    await fill("Current password", replacement);
    await page.getByLabel("I understand this is permanent").check();
    await click("Delete account");
    await signedIn.waitFor({ state: "detached" });
    await click("Account");
    await check(page.getByText("Sign in to Ula"), "Account deletion");
  } finally {
    await context.close();
  }
}

try {
  await exercise({ width: 390, height: 844 });
  await exercise({ width: 1366, height: 940 });
} finally {
  await browser.close();
}
