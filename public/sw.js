// Cache the public shell only. Never store account responses or invite URLs.
const version = "ula-shell-v1";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches
      .open(version)
      .then((c) => c.addAll(["/", "/hills.webp", "/icon.svg"])),
  ),
);
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  if (e.request.mode === "navigate" && u.pathname === "/") {
    e.respondWith(fetch(e.request).catch(() => caches.match("/")));
  } else if (
    u.pathname.startsWith("/_next/static/") ||
    u.pathname.endsWith(".webp")
  ) {
    e.respondWith(
      caches.open(version).then(async (c) => {
        const hit = await c.match(e.request);
        if (hit) return hit;
        const res = await fetch(e.request);
        if (res.ok) await c.put(e.request, res.clone());
        return res;
      }),
    );
  }
});
