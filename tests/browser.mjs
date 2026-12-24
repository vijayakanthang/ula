import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
});
try {
  const page = await browser.newPage({
    viewport: { width: 1366, height: 940 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(0, 160));
  });
  await page.goto("http://localhost:3000/#Explore", { waitUntil: "networkidle" });
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  await button("Try Ooty").click();
  await button("Add expense").click();
  await page.getByLabel("Description").fill("Lake picnic");
  await page.getByPlaceholder("0.00").first().fill("240");
  await button("Save expense").click();
  await page.getByText("Lake picnic", { exact: false }).first().waitFor();
  await page.goBack();
  await page.locator(".hero").waitFor();
  await page.reload({ waitUntil: "networkidle" });
  await page.getByText("₹49,000", { exact: false }).first().waitFor();
  for (const name of [
    "Overview",
    "Money",
    "Chat",
    "Plan",
    "Memories",
    "Members",
    "My trips",
    "Explore",
    "Sign in",
  ]) {
    await page.setViewportSize({ width: 1366, height: 940 });
    if (name === "Plan") await button("Back to trip").click();
    await page
      .locator(["My trips","Explore","Sign in"].includes(name) ? ".side" : ".tripTools")
      .getByRole("button", { name, exact: true })
      .click();
    await page.waitForFunction(
      () => document.querySelector(".content")?.innerText.trim().length > 0,
    );
    await page.setViewportSize({ width: 375, height: 812 });
    await page.waitForTimeout(200);
    assert.equal(
      await page.evaluate(() => document.body.scrollWidth),
      375,
      name + " overflows",
    );
    console.log(
      name,
      (await page.locator(".content").innerText())
        .slice(0, 28)
        .replaceAll("\n", " "),
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
