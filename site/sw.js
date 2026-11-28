// Service worker: makes the site work offline and installable.
// - Pages and data/*.json: network first, so price and stock edits show up at once; cached copy when offline.
// - CSS, JS and icons: served from the cache straight away and refreshed in the background.
// Bump VERSION when the file list changes; old caches are deleted on activate.
const VERSION = "v1";
const CACHE = `shopfront-${VERSION}`;
const SHELL = [
  "./",
  "index.html",
  "catalogue.html",
  "contact.html",
  "offline.html",
  "assets/css/site.css",
  "assets/js/app.js",
  "assets/js/core.js",
  "assets/js/cart.js",
  "assets/js/pwa.js",
  "data/business.json",
  "data/catalogue.json",
  "favicon.svg",
  "manifest.webmanifest",
  "icons/icon-192.png",
  "icons/icon-512.png",
];

function strategyFor(request) {
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return "none";
  if (request.mode === "navigate" || url.pathname.endsWith(".html") || url.pathname.includes("/data/")) return "network-first";
  return "stale-while-revalidate";
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  try {
    const response = await fetch(request);
    if (response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    if (request.mode === "navigate") return cache.match("offline.html");
    return new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
  }
}

async function staleWhileRevalidate(request, event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  const refresh = fetch(request)
    .then(async (response) => {
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })
    .catch(() => null);
  if (cached) {
    event?.waitUntil?.(refresh);
    return cached;
  }
  return (await refresh) ?? new Response("Offline", { status: 503, headers: { "Content-Type": "text/plain" } });
}

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("shopfront-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const strategy = strategyFor(event.request);
  if (strategy === "network-first") event.respondWith(networkFirst(event.request));
  else if (strategy === "stale-while-revalidate") event.respondWith(staleWhileRevalidate(event.request, event));
});
