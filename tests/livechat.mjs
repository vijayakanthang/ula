// Uses two disposable accounts on the local server. No external services required.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const baseURL = "http://localhost:" + Number(process.env.ULA_CHAT_PORT || 3000);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || "/usr/bin/chromium",
});
try {
  async function client(name, width) {
    const context = await browser.newContext({
      baseURL,
      viewport: { width, height: 844 },
    });
    const api = async (action, data = {}) => {
      const res = await context.request.post("/api", {
        data: { action, data },
      });
      assert.equal(
        res.status(),
        200,
        action + " " + (await res.text()).slice(0, 150),
      );
      return res.json();
    };
    await api("register", {
      name,
      email: crypto.randomUUID() + "@example.org",
      password: crypto.randomUUID(),
      birth_date: "1990-01-01",
    });
    return { api, context };
  }
  const a = await client("Leader", 1366);
  const b = await client("Traveler", 390);
  const { id } = await a.api("create", {
    name: "Chat test",
    place: "Ooty",
    start: "",
    end: "",
    guests: [],
  });
  const trip = async (c) =>
    (await c.api("load")).trips.find((t) => t.id === id);
  const url = "/api/chat?trip=" + id + "&since=0";
  assert.equal((await fetch(baseURL + url)).status, 404);
  assert.equal((await b.context.request.get(url)).status(), 404);
  await b.api("join", { code: (await trip(a)).code });
  const leader = await trip(a);
  const me = (await trip(b)).self;
  const by = leader.self;
  await a.api("update", {
    id,
    revision: leader.revision,
    patch: {
      personal: [
        {
          id: "tea",
          by,
          title: "Private tea",
          date: "2027-01-15",
          category: "Food",
          amount: 100,
          paid: { [by]: 100 },
          split: { [by]: 100 },
          mode: "Equal",
          weights: { [by]: 1 },
        },
      ],
    },
  });
  const event = await b.context.request.get(url);
  assert.match(event.headers()["content-type"], /text\/event-stream/);
  assert.match(event.headers()["cache-control"], /no-store/);
  const snapshot = JSON.parse((await event.text()).match(/^data: (.+)$/m)[1]);
  assert.deepEqual(snapshot.personal, []);
  assert.equal(snapshot.code, undefined);
  assert.equal(snapshot.self, me);

  async function open(c) {
    const page = await c.context.newPage();
    await page.addInitScript((t) => localStorage.setItem("ula-last", t), id);
    const connected = page.waitForResponse(
      (r) => r.url().includes("/api/chat?") && r.status() === 200,
    );
    await page.goto("/#Chat");
    await connected;
    await page.getByRole("log").waitFor();
    return page;
  }
  const desktop = await open(a);
  const mobile = await open(b);
  async function send(from, to, text) {
    await from.getByLabel("Message", { exact: true }).fill(text);
    await from.getByRole("button", { name: "Send message" }).click();
    await to
      .getByRole("log")
      .getByText(text, { exact: true })
      .waitFor({ timeout: 6000 });
  }
  await send(desktop, mobile, "Meet at the bridge");
  await send(mobile, desktop, "On my way");
  await a.api("remove", { id, revision: (await trip(a)).revision, member: me });
  await mobile
    .getByRole("log")
    .getByText("On my way")
    .waitFor({ state: "detached", timeout: 6000 });
  assert.equal((await b.context.request.get(url)).status(), 404);
  console.log(
    "Bidirectional mobile and desktop chat, private data filtering, and membership revocation passed",
  );
} finally {
  await browser.close();
}
