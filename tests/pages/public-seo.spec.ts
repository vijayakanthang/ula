import { test, expect } from "@playwright/test";
import { mkdir, unlink, writeFile } from "node:fs/promises";

test("public guides, robots and private pages have distinct indexing rules", async ({
  page,
  request,
}) => {
  await page.goto("/#about");
  await expect(page).toHaveURL(/\/about$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://suttrula.netlify.app/about",
  );
  await page.getByRole("link", { name: "Pondicherry guide" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(
    "Pondicherry",
  );
  expect(await (await request.get("/robots.txt")).text()).toContain(
    "https://suttrula.netlify.app/sitemap.xml",
  );
  for (const path of [
    "/login",
    "/trips",
    "/trips/new",
    "/trips/join",
    "/invite/EXAMPLE",
  ]) {
    expect(await (await request.get(path)).text()).toMatch(
      /name="robots" content="noindex/,
    );
  }
});
test("anonymous HTML and social previews use only visible story snapshots", async ({
  baseURL,
  request,
}) => {
  test.skip(
    !baseURL?.startsWith("http://localhost:"),
    "Local filesystem fixture only",
  );
  const id = crypto.randomUUID(),
    file = ".data/trip-" + id,
    url = "/trips/public/" + id;
  const story = {
    title: "Sunday on the coast",
    text: "Sunrise and coffee",
    cost: 100000,
    days: 2,
    plan: [{ title: "Beach", day: 1 }],
    photos: [],
    names: [],
  };
  const data = {
    trip: {
      id,
      name: "NEVER_PRIVATE",
      place: "NEVER_PRIVATE",
      members: [],
      photos: [],
      story: { ...story, text: "NEVER_PRIVATE", photoIds: [] },
    },
    published_trips: { id, place: "Chennai", story },
    pending: {},
    safety: { hidden: false },
  };
  const write = (flag: string) =>
    writeFile(file, JSON.stringify({ etag: crypto.randomUUID(), data }), {
      flag,
    });
  await mkdir(".data", { recursive: true });
  await write("wx");
  try {
    const html = async () => (await request.get(url + "?intent=clone")).text();
    const initial = await html();
    expect(initial).toContain("<h1>Sunday on the coast</h1>");
    expect(initial).toContain("Sunrise and coffee");
    expect(initial).not.toContain("NEVER_PRIVATE");
    expect(initial).toContain(
      'rel="canonical" href="https://suttrula.netlify.app' + url + '"',
    );
    expect(initial).toContain(
      'property="og:image" content="https://suttrula.netlify.app/share/' +
        id +
        '"',
    );
    const sitemap = async () => (await request.get("/sitemap.xml")).text();
    expect(await sitemap()).toContain(url);
    const preview = await request.get("/share/" + id);
    expect(preview.headers()["content-type"]).toContain("image/png");
    data.safety.hidden = true;
    await write("w");
    expect(await html()).not.toContain(story.title);
    expect((await request.get("/share/" + id)).status()).toBe(404);
    expect(await sitemap()).not.toContain(url);
  } finally {
    await unlink(file);
  }
});
