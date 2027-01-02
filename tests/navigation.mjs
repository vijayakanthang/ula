// Use only on a disposable local server. Two users exercise a real invite.
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});
const baseURL = "http://localhost:3000";
const button = (page, name) => page.getByRole("button", { name, exact: true });
async function client(width) {
  const p = await browser.newPage({
    baseURL,
    viewport: { width, height: 840 },
  });
  p.setDefaultTimeout(8000);
  return p;
}
async function register(page) {
  await button(page, "Create account").click();

  await page
    .getByLabel("Username")
    .fill("u" + crypto.randomUUID().slice(0, 18));
  await page.getByLabel("Password", { exact: true }).fill(crypto.randomUUID());
  await button(page, "Create account").click();
  await page.getByLabel("Display name").fill("Traveler");
  await page.getByLabel("Birth date").fill("1990-01-01");
  await button(page, "Continue").click();
}
try {
  const host = await client(1366);
  await host.goto("/");

  assert.equal(await host.locator(".side [data-page=Money]").count(), 0);
  await host.getByRole("link", { name: "Plan a trip" }).click();
  await register(host);
  await host.getByLabel("Trip name").fill("Friends in Coorg");
  await host.getByLabel("Destination").fill("Coorg");
  await button(host, "Continue").click();
  await button(host, "Skip").click();
  await button(host, "Continue").click();
  await button(host, "Create trip").click();
  await host.locator(".hero").waitFor();
  const snapshot = await host.request.post("/api", {
    data: { action: "load" },
  });
  const { trips } = await snapshot.json();
  const guest = await client(390);
  await guest.goto("/invite/" + trips[0].code);
  await register(guest);
  assert.equal(
    await guest.getByRole("textbox", { name: "Invite code" }).inputValue(),
    trips[0].code,
  );
  await guest.getByText(/Led by Traveler/).waitFor();
  await button(guest, "Join trip").click();
  await guest.locator(".hero").waitFor();
  assert.deepEqual(await guest.locator(".bottom a").allTextContents(), [
    "Home",
    "Explore",
    "Chat",
    "My Trips",
    "Account",
  ]);
  assert.equal(
    await guest.locator(".bottom [aria-current]").innerText(),
    "My Trips",
  );
  await button(guest.locator(".tripTools"), "Chat").click();
  await guest.getByRole("log").waitFor();
  assert.equal(await guest.locator(".bottom").count(), 0);
  await button(guest, "Back to trip").click();
  await guest.locator(".hero").waitFor();
  await button(guest.locator(".tripTools"), "Money").click();
  await guest.waitForURL("**/money");
  await guest.goBack();
  await guest.locator(".hero").waitFor();
  console.log(
    "Public feed, username sign-up, create and invite return, trip island and chat navigation passed",
  );
} finally {
  await browser.close();
}
