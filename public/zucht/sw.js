const version = "imker-zucht-shell-30";
const files = [
  "index.html",
  "app.js",
  "workspace.js",
  "art.js",
  "records.js",
  "flows.js",
  "season.js",
  "team.js",
  "business.js",
  "selection.js",
  "replan.js",
  "language.js",
  "calendar.js",
  "model.js",
  "stations.js",
  "pedigree.js",
  "orders.js",
  "tools.js",
  "field.js",
  "qr.js",
  "ics.js",
  "quantity.js",
  "storage.js",
  "style.css",
  "bee.svg",
  "allo-variable.woff2",
  "manifest.webmanifest",
  "icon-192.png",
  "icon-512.png",
];
const urls = files.map((file) => new URL(file, self.registration.scope).href);
self.addEventListener("install", (event) =>
  event.waitUntil(
    caches
      .open(version)
      .then((cache) =>
        cache.addAll(urls.map((url) => new Request(url, { cache: "reload" }))),
      )
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys())
        if (key.startsWith("imker-zucht-shell-") && key !== version)
          await caches.delete(key);
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  if (url.search === "?beispiel=1" && url.pathname.endsWith("/index.html"))
    url.search = "";
  if (event.request.method !== "GET" || !urls.includes(url.href)) return;
  event.respondWith(
    caches
      .open(version)
      .then(
        async (cache) => (await cache.match(url.href)) || fetch(event.request),
      ),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.openWindow(
      new URL("index.html", self.registration.scope).href,
    ),
  );
});

self.addEventListener("push", (event) => {
  let msg;
  try {
    msg = event.data?.json();
  } catch {}
  event.waitUntil(
    self.registration.showNotification(msg?.title || "Imker Zucht", {
      body: msg?.body || "",
      icon: "./icon-192.png",
      tag: "zucht-tag",
    }),
  );
});
