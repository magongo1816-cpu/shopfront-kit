// Registers the service worker so the site works offline and can be installed.
// Loaded on the public pages only; the product editor always reads fresh data.
export function registerServiceWorker(nav = globalThis.navigator) {
  if (!nav || !("serviceWorker" in nav)) return Promise.resolve(null);
  return nav.serviceWorker.register("sw.js").catch(() => null);
}

if (typeof window !== "undefined") {
  window.addEventListener("load", () => { registerServiceWorker(); });
}
