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
    await page
      .getByLabel("Username or email")
      .fill(crypto.randomUUID() + "@example.org");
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

    await nav("Members");
    await button("Invite friends").click();
    await check(page.getByLabel("Trip invitation link"), "General invitation");
    await button("Close invitation").click();
    await button("Invite Arun").click();
    const claim = page.getByLabel("Private claim link for Arun");
    await check(claim, "Guest invitation");
    assert.equal(
      new URL(await claim.inputValue()).pathname.split("/invite/")[1]?.length,
      12,
    );
    await button(
      "Revoke link",
      content.locator("section").filter({ has: claim }),
    ).click();
    await claim.waitFor({ state: "detached" });
    await page.getByLabel("Guest name").fill("Sara");
    await button("Add guest").click();
    await button("Manage Sara").click();
    page.once("dialog", (dialog) => dialog.accept());
    await button("Remove").click();
    await check(content.getByText("Former members (1)"), "Guest removal");

    await nav("Chat");
    await page.getByLabel("Message", { exact: true }).fill("Meet at the lake");
    await button("Send message").click();
    await check(page.getByRole("log").getByText("Meet at the lake"), "Chat");
    await button("Message actions").click();
    await button("Draft expense").click();
    assert.equal(
      await page.getByLabel("Description").inputValue(),
      "Meet at the lake",
    );
    await page.goBack();
    await button("Back to trip").click();
    await button("Notifications").click();
    await check(
      page.getByRole("heading", { name: "Notifications", exact: true }),
      "Notifications",
    );

    await page.goBack();
    await nav("Money");
    await button("Personal").click();
    await button("Add expense", content).click();
    await page.getByLabel("Description").fill("Private snack");
    await page.getByPlaceholder("0.00").first().fill("125");
    await button("Save expense").click();
    const snack = content
      .locator("summary")
      .filter({ hasText: "Private snack" });
    await check(snack, "Personal expense");
    assert.match(await snack.innerText(), /₹125/);
    await button("Shared").click();
    assert.equal(await snack.count(), 0);

    await nav("Plan");
    const itineraryFirst = button("Itinerary");
    if ((await itineraryFirst.getAttribute("aria-expanded")) === "false")
      await itineraryFirst.click();
    await button("Add stop").first().click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill("Lake walk");
    await button("Add stop", dialog).click();
    await check(button("Edit Lake walk"), "Itinerary");
    await page.reload({ waitUntil: "networkidle" });
    await nav("Plan");
    const itinerarySecond = button("Itinerary");
    if ((await itinerarySecond.getAttribute("aria-expanded")) === "false")
      await itinerarySecond.click();
    await check(
      page.getByText("Lake walk", { exact: true }),
      "Saved itinerary",
    );
    await nav("Money");
    await button("Personal").click();
    await check(snack, "Saved personal spending");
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
