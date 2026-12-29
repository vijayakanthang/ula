import { test, expect, type Page } from "@playwright/test";
import { writeFile, unlink, mkdir } from "node:fs/promises";

const path = "/trips/public/kodaikanal-5d";
const target = path + "?intent=clone";
async function story(page: Page) {
  await page.route("**/api/discovery?**", async (route) => {
    const signedIn = (await page.context().cookies()).some(
      (c) => c.name === "ula",
    );
    await route.fulfill({
      json: {
        user: signedIn ? { name: "Anu", id: "anu" } : null,
        trips: [],
        listings: [
          {
            id: "kodaikanal-5d",
            place: "Kodaikanal",
            story: {
              title: "Five days in the hills",
              plan: [{ day: 1, title: "Lake walk" }],
              photos: [],
              cost: 180000,
              text: "Start early.",
            },
          },
        ],
      },
    });
  });
}
test("Guest clone keeps exact public path and intent", async ({ page }) => {
  await story(page);
  await page.goto(path);
  await page.getByRole("button", { name: "Use this plan" }).click();
  await expect(page).toHaveURL("/login?returnTo=" + encodeURIComponent(target));
});
test("Password login returns to automatic clone dialog", async ({
  page,
  request,
}) => {
  const username = "anu" + crypto.randomUUID().slice(0, 12);
  const password = crypto.randomUUID();
  const registered = await request.post("/api", {
    data: {
      action: "register",
      data: { name: "Anu", username, password, birth_date: "1997-02-11" },
    },
  });
  expect(registered.ok()).toBeTruthy();
  await story(page);
  await page.goto("/login?returnTo=" + encodeURIComponent(target));
  await page.getByLabel("Username", { exact: true }).fill(username);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(target);
  await expect(page.getByRole("dialog", { name: "Clone trip" })).toBeVisible();
});
test("Open preview excludes private fields in DOM and on the wire", async ({
  page,
  baseURL,
}) => {
  test.skip(
    !baseURL?.startsWith("http://localhost:"),
    "Disposable local store only",
  );
  const id = crypto.randomUUID();
  const file = ".data/trip-" + id;
  const open = {
    title: "Coastal trip",
    details: "Shared costs",
    cost: 170000,
    seats: 2,
  };
  await mkdir(".data", { recursive: true });
  await writeFile(
    file,
    JSON.stringify({
      etag: crypto.randomUUID(),
      data: {
        trip: {
          id,
          place: "Chennai",
          open: { ...open, internal: "PRIVATE" },
          start: "2028-06-02",
          members: [{ id: crypto.randomUUID(), name: "PRIVATE" }],
          stops: [{ place: "PRIVATE" }],
          messages: [{ text: "PRIVATE" }],
        },
        published_trips: { open, place: "Chennai" },
        pending: {},
        users: {},
      },
    }),
    { flag: "wx" },
  );
  try {
    const bodies: Promise<string>[] = [];
    page.on("response", (r) => {
      if (
        ["fetch", "xhr"].includes(r.request().resourceType()) &&
        r.url().includes("/api")
      )
        bodies.push(r.text());
    });
    // Host and Q&A load after the title. Include both in the privacy assertion.
    const panels = Promise.all([
      page.waitForResponse("**/api/community?id=" + id + "&kind=open"),
      page.waitForResponse("**/api/ideas?trip=" + id),
    ]);
    await page.goto("/trips/open/" + id);
    await expect(page.getByText("Coastal trip", { exact: true })).toBeVisible();
    await expect(
      page.getByText("Exact stays & meeting points unlock after host approval"),
    ).toBeVisible();
    for (const panel of await panels) expect(panel.ok()).toBeTruthy();
    expect(bodies.length).toBeGreaterThanOrEqual(3);
    expect(
      [await page.content(), ...(await Promise.all(bodies))].join(""),
    ).not.toMatch(/PRIVATE|2028-06-02/);
  } finally {
    await unlink(file);
  }
});
