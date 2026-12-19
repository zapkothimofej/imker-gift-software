// Only the public, data-free local shell can be replayed offline. In particular,
// never cache a Clerk callback, the cloud page, API requests or RSC payloads.
const CACHE_NAME = "imker-pwa-v18";
const PUBLIC = [
  "/apiary.svg", "/bee.svg", "/offline.html",
  "/manifest.webmanifest", "/manifest.ru.webmanifest",
  "/icon.svg", "/icon-192.png", "/icon-512.png", "/apple-touch-icon.png"
];

async function cacheLocalShell(cache, response, path = "/app") {
  if (!response.ok || response.redirected || !response.headers.get("content-type")?.includes("text/html")) return;
  const html = await response.clone().text();
  const urls = new Set();
  for (const match of html.matchAll(/(?:src|href)="(\/_next\/static\/[^"]+)"/g)) {
    const url = new URL(match[1].replace(/&amp;/g, "&"), self.location.origin);
    if (url.origin === self.location.origin && /\.(js|css|woff2)$/.test(url.pathname)) urls.add(url.href);
  }
  if (!urls.size) return;
  // Commit the HTML last so an interrupted update leaves the last working shell.
  await Promise.all([...urls].map(async url => {
    if (!await cache.match(url)) await cache.add(url);
  }));
  await cache.put(path, response);
}

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.all([
      cache.addAll(PUBLIC),
      fetch("/app/offline", { cache: "reload" }).then(response => cacheLocalShell(cache, response, "/app/offline")),
      fetch("/app", { cache: "reload" }).then(response => cacheLocalShell(cache, response)),
    ]);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    if (self.registration.navigationPreload) {
      await self.registration.navigationPreload.enable().catch(() => undefined);
    }
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith("imker-pwa-") && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  const path = url.pathname;
  if (request.mode === "navigate" && path === "/app/offline") {
    event.respondWith(caches.open(CACHE_NAME).then(async cache => await cache.match(path) || fetch(request)));
    return;
  }
  if (request.mode === "navigate" && ["/", "/ru", "/medova", "/app", "/app/cloud"].includes(path)) {
    const local = path === "/app";
    const network = (async () => {
      const preloaded = await event.preloadResponse;
      if (preloaded) return preloaded;
      return fetch(request);
    })();
    if (local && (!url.search || url.search === "?local=1")) {
      event.waitUntil(network.then(response => {
        const copy = response.clone();
        return caches.open(CACHE_NAME).then(cache => cacheLocalShell(cache, copy));
      }).catch(() => undefined));
    }
    event.respondWith(network.catch(async () => {
      const cache = await caches.open(CACHE_NAME);
      const shell = local && await cache.match("/app");
      return shell || await cache.match("/offline.html") || Response.error();
    }));
    return;
  }
  if (path.startsWith("/_next/static/") || PUBLIC.includes(path)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(request);
      if (hit) return hit;
      const response = await fetch(request);
      if (response.ok && !response.redirected && path.startsWith("/_next/static/")) {
        const copy = response.clone();
        void cache.put(request, copy).catch(() => undefined);
      }
      return response;
    })());
  }
});
