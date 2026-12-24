import assert from "node:assert/strict";
const base = new URL(process.argv[2] || "https://suttrula.netlify.app/");
const page = await fetch(base);
assert.equal(page.status, 200, "Homepage unavailable at " + base);
const html = await page.text();
assert.match(html, /Where to|Explore/);
assert.doesNotMatch(html, /ula-preview/);
for (const path of ["/hills-mobile.webp", "/manifest.webmanifest"]) {
  const asset = await fetch(new URL(path, base));
  assert.equal(asset.status, 200, path);
  await asset.arrayBuffer();
}
const response = await fetch(new URL("/api", base), {
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify({ action: "load" }),
});
assert.equal(response.status, 200, "Shared trip service unavailable");
const session = await response.json();
assert.equal(session.user, null);
assert.deepEqual(session.trips, []);
assert(Array.isArray(session.listings));
console.log(
  "Verified homepage, mobile artwork, manifest and anonymous trip isolation at",
  base.origin,
);
