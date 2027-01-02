// Uses three disposable accounts on the local server. No external services required.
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

  if (process.env.ULA_TRIP_EVENTS === "invalidate") {
    const signal = await b.context.request.get(url + "&events=1");
    assert.equal(
      await signal.text(),
      "retry: 800\n: ready\n\nevent: changed\ndata: {}\n\n",
    );
  }

  async function open(c) {
    const page = await c.context.newPage();
    const connected = page.waitForResponse(
      (r) => r.url().includes("/api/chat?") && r.status() === 200,
    );
    await Promise.all([page.goto("/trips/" + id + "/chat"), connected]);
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
  const actions = [];
  function recordAction(request) {
    if (request.method() === "POST" && new URL(request.url()).pathname === "/api")
      actions.push(request.postDataJSON().action);
  }
  desktop.on("request", recordAction);
  await send(desktop, mobile, "Meet at the bridge");
  await desktop.getByRole("log").getByText("Meet at the bridge").waitFor();
  desktop.off("request", recordAction);
  assert.ok(actions.includes("update"));
  assert.ok(!actions.includes("load"), "Sending a message reloaded all trips");
  const click = (page, name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click(mobile, "Message actions");
  await click(mobile, "Reply");
  await send(mobile, desktop, "On my way");
  await desktop
    .getByRole("button", { name: /You · Meet at the bridge/ })
    .waitFor();
  await click(desktop, "Add attachment");
  await click(desktop, "Poll");
  await desktop.getByLabel("Question").fill("What time?");
  await desktop.getByLabel("Option 1").fill("Morning");
  await desktop.getByLabel("Option 2").fill("Evening");
  await click(desktop, "Send poll");
  await mobile.getByText("What time?").waitFor();
  await click(mobile, "Add attachment");
  await click(mobile, "Photo");
  await mobile
    .getByLabel("Upload photo")
    .setInputFiles("public/assets/images/heroes/hills-mobile.webp");
  await mobile.getByLabel("Remove attachment").waitFor();
  await click(mobile, "Send message");
  await desktop.getByAltText("View trip photo").waitFor();
  const [photo] = (await trip(a)).photos;
  assert.equal(photo.consent, false);
  assert.equal(photo.author, me);
  assert.equal((await trip(a)).messages.at(-1).photo, photo.id);
  await click(desktop, "Add attachment");
  await click(desktop, "Expense card");
  assert.equal(await desktop.getByText("Private tea").count(), 0);
  await click(desktop, "Close");
  // Keep the host on Members while a third account applies. No manual
  // refresh or chat visit should be necessary for the request to appear.
  const visitor = await client("Visitor", 390);
  const subscribed = desktop.waitForResponse(
    (r) => r.url().includes("mode=workspace") && r.status() === 200,
  );
  await desktop.getByRole("button", { name: "Trip members" }).click();
  await subscribed;
  await a.api("update", {
    id,
    revision: (await trip(a)).revision,
    patch: {
      open: { title: "Open seats", seats: 1, details: "Day trip", cost: 200 },
    },
  });
  await visitor.api("request", { id, text: "Happy to join the hike" });
  await desktop
    .getByText("Happy to join the hike", { exact: true })
    .waitFor({ timeout: 6000 });
  assert.deepEqual((await trip(b)).requests, []);
  assert.equal((await visitor.context.request.get(url)).status(), 404);
  // The same screen reconciles membership even without EventSource.
  await desktop.addInitScript(() => {
    Object.defineProperty(window, "EventSource", { value: undefined });
  });
  await desktop.reload();
  const intro = desktop.getByText("Happy to join the hike", { exact: true });
  await intro.waitFor();
  const pending = await trip(a);
  await a.api("decide", {
    id,
    revision: pending.revision,
    request: pending.requests[0].id,
    accept: false,
  });
  await intro.waitFor({ state: "detached", timeout: 9500 });
  await a.api("remove", { id, revision: (await trip(a)).revision, member: me });
  await mobile
    .getByRole("log")
    .getByText("On my way")
    .waitFor({ state: "detached", timeout: 6000 });
  assert.equal((await b.context.request.get(url)).status(), 404);
  console.log(
    "Bidirectional mobile and desktop chat, live applications, polling fallback, private data filtering, and membership revocation passed",
  );
} finally {
  await browser.close();
}
