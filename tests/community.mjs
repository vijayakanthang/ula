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
    const email = crypto.randomUUID() + "@example.org";
    const password = crypto.randomUUID();
    await page.getByLabel("Username or email").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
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
    await button("Completed").click();
    await page
      .locator('button[aria-pressed="true"]')
      .filter({ hasText: "Completed" })
      .waitFor();
    await nav("Memories");
    await button("Add photos").click();
    await page.locator('input[type="file"]').setInputFiles("public/hills.webp");
    await page.getByLabel("Caption").fill("Tea fields");
    assert.equal(await page.getByLabel(/Allow the leader/).isChecked(), false);
    await button("Save to album").click();
    await check(button("View full photo"), "Private album");
    await button("Day 1").click();
    await button("View full photo").waitFor();
    await button("All days").click();
    await content.getByText("Sharing & privacy", { exact: true }).click();
    await button("Create story").click();
    await page.getByText(/Nobody has approved/).waitFor();
    assert.equal(await button("Select Tea fields").count(), 0);
    await button("Close story editor").click();
    const names = page.getByLabel(/Show my display name/);
    assert.equal(await names.isChecked(), false);
    await names.click();
    await page.locator("input:checked").waitFor();
    await button("View full photo").click();
    await page.getByLabel("Allow in public story").click();
    await page.getByRole("dialog").locator("input:checked").waitFor();
    await button("Close photo").click();
    await button("Create story").click();
    const title = "Munnar " + crypto.randomUUID().slice(0, 8);
    await page.getByLabel("Story title").fill(title);
    await page.getByLabel("Story", { exact: true }).fill("Visit before noon.");
    await button("Select Tea fields").click();
    await button("Preview story").click();
    await check(page.getByAltText("Selected trip photo"), "Public preview");
    await page.getByText("Travelled with Nila", { exact: true }).waitFor();
    await button("Publish to Explore").click();
    await check(button("Unpublish"), "Published story");

    const visitor = await browser.newPage({ viewport });
    visitor.on("pageerror", (error) => errors.push(error.message));
    async function explore() {
      await visitor.goto("http://localhost:3000/#Explore", { waitUntil: "networkidle" });
      const menu = button("Menu", visitor);
      if (await menu.isVisible()) await menu.click();
      await button("Explore", visitor.locator(".side")).click();
      await button("Stories", visitor).waitFor();
    }
    try {
      await explore();
      const card = visitor.getByRole("article").filter({ hasText: title });
      await card
        .getByRole("button", { name: "Read story", exact: true })
        .click();
      await card.getByText("Shared by Nila", { exact: true }).waitFor();
      await card.getByAltText("Munnar · Trip photo 1").waitFor();
      assert.equal(
        await visitor.evaluate(() => document.documentElement.scrollWidth),
        viewport.width,
      );
      await button("Save story", card).click();
      await button("Create account", visitor).waitFor();
      await visitor.goBack();
      await button("Back to stories", visitor).waitFor();
      await visitor.goBack();
      await button("Read story", card).waitFor();
      await visitor.goForward();
      await button("Back to stories", visitor).waitFor();
      await button("Account", visitor).click();
      await visitor.getByLabel("Username or email").fill(email);
      await visitor.getByLabel("Password", { exact: true }).fill(password);
      await visitor.locator('form button[type="submit"]').click();
      await button("Back to stories", visitor).waitFor();
      await card.getByAltText("Munnar · Trip photo 1").waitFor();
      await button("Back to stories", visitor).click();
      await button("Read story", card).waitFor();
      console.log(viewport.width, "Story history and header login return");
      await visitor.goto("http://localhost:3000/", {waitUntil:"networkidle"});
      const publicTitle = visitor.getByText(title,{exact:true}).first();
      await publicTitle.click();
      await visitor.waitForURL("**/trips/public/*");
      await visitor.getByRole("heading",{name:title,exact:true}).waitFor();
      const publicURL = visitor.url();
      page.once("dialog", (dialog) => dialog.accept());
      await button("Unpublish").click();
      await check(button("Create story"), "Unpublished story");
      await button("View full photo").waitFor();
      await visitor.reload({waitUntil:"networkidle"});
      await visitor.getByText(/no longer available/).waitFor();
      assert.equal(visitor.url(),publicURL);
      await visitor.goto("http://localhost:3000/",{waitUntil:"networkidle"});
      assert.equal(await publicTitle.count(),0);
      assert.deepEqual(errors, []);
    } finally {
      await visitor.close();
    }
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
