import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { POST } from "../app/api/route";
import { GET } from "../app/api/discovery/route";

test("Open trips require host approval with SMS disabled and enforce verification when configured", async (t) => {
  assert.notEqual(process.env.ULA_STORE, "netlify");
  assert.notEqual(process.env.NETLIFY, "true");
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-open-"));
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  const url = "https://test.example.org/api";
  function client() {
    let cookie = "";
    return async (action: string, data: object = {}, status = 200) => {
      const response = await POST(
        new NextRequest(url, {
          method: "POST",
          headers: { "content-type": "application/json", cookie },
          body: JSON.stringify({ action, data }),
        }),
      );
      cookie = response.headers.get("set-cookie")?.split(";")[0] ?? cookie;
      const body = await response.json();
      assert.equal(
        response.status,
        status,
        action + " " + (body.message ?? ""),
      );
      return body;
    };
  }
  const host = client(),
    guest = client();
  for (const [client, name] of [
    [host, "Host"],
    [guest, "Visitor"],
  ] as const)
    await client("register", {
      name,
      email: crypto.randomUUID() + "@example.org",
      password: crypto.randomUUID(),
      birth_date: "1990-01-01",
    });
  const { id } = await host("create", {
    name: "Weekend",
    place: "Ooty",
    start: "",
    end: "",
    guests: [],
  });
  await host("update", {
    id,
    revision: (await host("load")).trips[0].revision,
    patch: {
      open: { title: "Weekend", seats: 1, details: "Day trip", cost: 200 },
    },
  });
  const discover = async () =>
    (await GET(new NextRequest(url + "/discovery?kind=open&id=" + id))).json();
  Object.assign(process.env, {
    ULA_ORIGIN: "https://test.example.org",
    TWILIO_ACCOUNT_SID: "test",
    TWILIO_AUTH_TOKEN: "test",
    TWILIO_VERIFY_SERVICE_SID: "test",
  });
  await guest(
    "request",
    { id, text: "Hi", phoneVerified: true, phoneRequired: false },
    403,
  );
  assert.equal((await discover()).phoneRequired, true);
  delete process.env.TWILIO_VERIFY_SERVICE_SID;
  assert.equal((await discover()).phoneRequired, false);
  await guest("request", { id, text: "Interested" });
  assert.equal((await guest("load")).trips.length, 0);
  const trip = (await host("load")).trips[0];
  assert.equal(trip.requests[0].text, "Interested");
  await host("decide", {
    id,
    revision: trip.revision,
    request: trip.requests[0].id,
    accept: true,
  });
  assert.equal((await guest("load")).trips[0].id, id);
  assert.deepEqual((await discover()).listings, []);
});
