import test from "node:test";
import assert from "node:assert/strict";
import { stagePhotos } from "@/lib/client/upload";

function batch() {
  return {
    op: crypto.randomUUID(),
    patch: {
      photos: ["a", "b", "c", "d"].map((id) => ({
        id,
        src: "data:image/jpeg;base64,/9j/2Q==",
      })),
    },
  };
}
test("Photo transfer uses two workers, reports progress and preserves selection order", async (t) => {
  let active = 0,
    max = 0;
  t.mock.method(globalThis, "fetch", async (_: unknown, init: RequestInit) => {
    const { data } = JSON.parse(String(init.body));
    max = Math.max(max, ++active);
    await new Promise((resolve) =>
      setTimeout(resolve, data.photo === "a" ? 25 : 1),
    );
    active--;
    return Response.json({ src: data.photo });
  });
  const progress: number[] = [];
  const result = await stagePhotos(batch(), {
    signal: new AbortController().signal,
    report: (n) => progress.push(n),
  });
  assert.equal(max, 2);
  assert.deepEqual(progress, [0, 1, 2, 3, 4]);
  assert.deepEqual(
    result.patch.photos.map((p: { src: string }) => p.src),
    ["a", "b", "c", "d"],
  );
});
test("Cancelling a photo batch aborts both transfers before committing the album", async (t) => {
  const c = new AbortController();
  let count = 0;
  t.mock.method(globalThis, "fetch", async (_: unknown, init: RequestInit) => {
    count++;
    if (count === 2) c.abort();
    await Promise.resolve();
    init.signal!.throwIfAborted();
  });
  await assert.rejects(
    stagePhotos(batch(), { signal: c.signal, report: () => {} }),
    { name: "AbortError" },
  );
  assert.equal(count, 2);
});
