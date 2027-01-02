// Cache the public shell only. Never store account responses or invite URLs.
const version = "ula-shell-v5";
self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open(version).then(async (c) => {
      const page = await fetch("/");
      if (!page.ok) throw Error("Shell unavailable");
      const html = await page.clone().text();
      const paths = new Set(
        Array.from(
          html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g),
          (match) => match[1],
        ),
      );
      await c.addAll([...paths, "/icon.svg", "/assets/images/heroes/hills-mobile.webp"]);
      await c.put("/", page);
    }),
  ),
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys())
        if (name.startsWith("ula-shell-") && name !== version)
          await caches.delete(name);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin) return;
  if (e.request.mode === "navigate" && u.pathname === "/") {
    e.respondWith(fetch(e.request).catch(() => caches.match("/")));
  } else if (
    u.pathname.startsWith("/_next/static/") ||
    u.pathname.endsWith(".webp") ||
    u.pathname === "/icon.svg"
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

// No names, trip identifiers or message content on a locked screen.
self.addEventListener("push", (event) => {
  if (event.data?.text() !== "chat") return;
  event.waitUntil(
    self.registration.showNotification("Ula", {
      body: "New trip chat activity.",
      tag: "ula-activity",
      icon: "/icon.svg",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/#Notifications"));
});
