// Run against an isolated local server. Each viewport creates a disposable account and trip.
import assert from "node:assert/strict";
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
  const button = (name, root = page) =>
    root.getByRole("button", { name, exact: true });
  const content = page.locator(".content");
  const nav = async (name) => {
    if (name === "Members" && viewport.width <= 730)
      return button("Trip members").click();
    await button(name, page.locator(".tripTools")).click();
  };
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
  try {
    await page.goto("http://localhost:3000/#Explore", {
      waitUntil: "networkidle",
      timeout: 60000,
    });
    await button("Account").click();
    await button("Create account").click();
    await page.getByLabel("Name", { exact: true }).fill("Nila");
    await page.getByLabel("Username or email").fill(crypto.randomUUID() + "@example.org");
    await page
      .getByLabel("Password", { exact: true })
      .fill(crypto.randomUUID());
    await page.getByLabel("Birth date").fill("1990-01-01");
    await page.locator('button[type="submit"]').click();
    await check(button("Create trip"), "Registration");

    await button("Create trip").click();
    await page.getByLabel("Trip name").fill("Hill weekend");
    await page.getByLabel("Destination").fill("Munnar");
    await button("Continue").click();
    await page.getByLabel("Guest names").fill("Arun");
    await button("Continue").click();
    await button("Continue").click();
    await content.getByText("Dates flexible").waitFor();
    await button("Create trip").click();
    await check(content.getByText("Dates flexible"), "Flexible trip");

    await nav("Chat");
    const input = page.getByLabel("Message", { exact: true });
    await input.waitFor();
    const updates = [];
    page.on("request", (req) => {
      if (req.url().endsWith("/api") && req.method() === "POST") {
        const body = req.postDataJSON();
        if (body.action === "update") updates.push(body.data);
      }
    });
    const message = "Meet at the lake";
    const sent = page.getByRole("log").getByText(message, { exact: true });
    const pending = page.getByText(/1 unsynced edit/);
    await context.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await input.fill(message);
    await button("Send message").click();
    await check(pending, "Queued offline");
    await check(sent, "Local chat");
    assert.equal(updates.length, 0);

    await context.setOffline(false);
    await pending.waitFor({ state: "detached" });
    await page.reload({ waitUntil: "networkidle" });
    await check(sent, "Synced chat after reload");
    assert.equal(updates.length, 1);
    const response = await context.request.post("http://localhost:3000/api", {
      data: { action: "load" },
      headers: { Origin: "http://localhost:3000" },
    });
    assert.ok(response.ok(), await response.text());
    const { trips } = await response.json();
    assert.equal(trips[0].messages.filter((m) => m.text === message).length, 1);
    console.log(viewport.width, "Saved once on server");
  } catch (error) {
    console.error(
      await page
        .locator("main")
        .innerText({ timeout: 1500 })
        .catch(() => ""),
      errors,
    );
    throw error;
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
