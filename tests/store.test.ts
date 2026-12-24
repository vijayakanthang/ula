import test from "node:test";
import assert from "node:assert/strict";
import { blobFetch } from "../app/api/store";

test(
  "Blob misses and conflicts drain cloned responses without blocking the SDK",
  { timeout: 2000 },
  async (t) => {
    for (const status of [404, 412, 200]) {
      const original = new Response("fixture", {
        status,
        headers: { etag: "value" },
      });
      const copy = original.clone();
      const mock = t.mock.method(globalThis, "fetch", async () => copy);
      const res = await blobFetch("https://example.org");
      assert.equal(res.status, status);
      assert.equal(res.headers.get("etag"), "value");
      if (status === 200) assert.equal(await res.text(), "fixture");
      else {
        assert.equal(res.body, null);
        assert.ok(copy.bodyUsed);
      }
      assert.equal(await original.text(), "fixture");
      mock.mock.restore();
    }
  },
);
