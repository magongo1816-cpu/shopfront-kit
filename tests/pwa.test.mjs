import assert from "node:assert/strict";
import { readFile, stat } from "node:fs/promises";
import { test } from "node:test";
import vm from "node:vm";
import { registerServiceWorker } from "../site/assets/js/pwa.js";

const site = (p) => new URL(`../site/${p}`, import.meta.url);
const text = (p) => readFile(site(p), "utf8");
const ORIGIN = "https://shop.example";

/** PNG width and height from the IHDR chunk. */
async function pngSize(p) {
  const buf = await readFile(site(p));
  assert.equal(buf.toString("hex", 0, 8), "89504e470d0a1a0a", `${p} is a PNG`);
  return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
}

test("manifest has what browsers need to offer Install", async () => {
  const m = JSON.parse(await text("manifest.webmanifest"));
  for (const key of ["name", "short_name", "start_url", "scope", "display", "theme_color", "background_color", "icons"]) {
    assert.ok(m[key], `manifest.${key}`);
  }
  assert.ok(["standalone", "fullscreen", "minimal-ui"].includes(m.display));
  assert.ok(m.short_name.length <= 12, "short name fits under an icon");
  assert.ok(!m.start_url.startsWith("/") && !m.scope.startsWith("/"), "relative URLs so it works under /<repo>/ on GitHub Pages");
  const sizes = new Set();
  for (const icon of m.icons) {
    assert.equal(await pngSize(icon.src), icon.sizes, `${icon.src} is really ${icon.sizes}`);
    sizes.add(`${icon.sizes}:${icon.purpose}`);
  }
  assert.ok(sizes.has("192x192:any") && sizes.has("512x512:any") && sizes.has("512x512:maskable"));
  assert.equal(await pngSize("icons/apple-touch-icon.png"), "180x180");
});

test("every public page links the manifest, theme colour and service worker", async () => {
  for (const page of ["index.html", "catalogue.html", "contact.html"]) {
    const html = await text(page);
    assert.match(html, /<link rel="manifest" href="manifest.webmanifest">/, page);
    assert.match(html, /<meta name="theme-color"/, page);
    assert.match(html, /<meta name="description" content="[^"]{30,}">/, page);
    assert.match(html, /src="assets\/js\/pwa.js"/, page);
  }
});

/** Load sw.js into a sandbox with fake caches and fetch, and return its event handlers. */
async function loadWorker({ online = true, responses = {} } = {}) {
  const stores = new Map();
  const net = { online, calls: [] };
  const key = (req) => (typeof req === "string" ? new URL(req, `${ORIGIN}/`).href : req.url);
  const cacheFor = (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const map = stores.get(name);
    return {
      addAll: async (list) => { for (const p of list) map.set(key(p), new Response(`cached ${p}`)); },
      put: async (req, res) => { map.set(key(req), res); },
      match: async (req, opts = {}) => {
        const k = key(req);
        if (map.has(k)) return map.get(k).clone();
        if (opts.ignoreSearch) {
          const bare = k.split("?")[0];
          for (const [mk, v] of map) if (mk.split("?")[0] === bare) return v.clone();
        }
        return undefined;
      },
    };
  };
  const handlers = {};
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener: (type, fn) => { handlers[type] = fn; },
    skipWaiting: async () => {},
    clients: { claim: async () => {} },
  };
  const caches = {
    open: async (n) => cacheFor(n),
    keys: async () => [...stores.keys()],
    delete: async (n) => stores.delete(n),
  };
  const fetch = async (req) => {
    net.calls.push(req.url);
    if (!net.online) throw new TypeError("Failed to fetch");
    return new Response(responses[new URL(req.url).pathname] ?? "fresh", { status: 200 });
  };
  vm.runInNewContext(await text("sw.js"), { self, caches, fetch, Response, URL, Promise, console });
  const run = async (type, extra = {}) => {
    const waits = [];
    let responded;
    handlers[type]({ ...extra, waitUntil: (p) => waits.push(p), respondWith: (p) => { responded = p; } });
    await Promise.all(waits);
    return responded ? await responded : undefined;
  };
  const request = (path, mode = "cors", method = "GET") => ({ url: new URL(path, `${ORIGIN}/`).href, mode, method });
  return { stores, net, run, request };
}

test("install caches every shell file, and each one exists in site/", async () => {
  const sw = await loadWorker();
  await sw.run("install");
  const [name] = sw.stores.keys();
  assert.match(name, /^shopfront-v\d+$/);
  const cached = [...sw.stores.get(name).keys()].map((u) => new URL(u).pathname.slice(1));
  for (const p of ["index.html", "catalogue.html", "contact.html", "offline.html", "data/catalogue.json", "assets/js/app.js"]) {
    assert.ok(cached.includes(p), `${p} is precached`);
  }
  for (const p of cached.filter(Boolean)) assert.ok((await stat(site(p))).isFile(), `${p} exists`);
});

test("activate deletes old shopfront caches but leaves others alone", async () => {
  const sw = await loadWorker();
  sw.stores.set("shopfront-v0", new Map());
  sw.stores.set("something-else", new Map());
  await sw.run("install");
  await sw.run("activate");
  assert.equal(sw.stores.has("shopfront-v0"), false);
  assert.equal(sw.stores.has("something-else"), true);
});

test("online: pages and data come from the network and refresh the cache", async () => {
  const sw = await loadWorker({ responses: { "/data/catalogue.json": "new prices" } });
  await sw.run("install");
  const res = await sw.run("fetch", { request: sw.request("data/catalogue.json") });
  assert.equal(await res.text(), "new prices");
  sw.net.online = false;
  const offline = await sw.run("fetch", { request: sw.request("data/catalogue.json") });
  assert.equal(await offline.text(), "new prices", "the fresh copy was cached");
});

test("offline: cached pages still load, including with a query string", async () => {
  const sw = await loadWorker({ online: false });
  await sw.run("install");
  const page = await sw.run("fetch", { request: sw.request("catalogue.html?category=paint", "navigate") });
  assert.equal(await page.text(), "cached catalogue.html");
});

test("offline: an unknown page falls back to offline.html, other files get a 503", async () => {
  const sw = await loadWorker({ online: false });
  await sw.run("install");
  const page = await sw.run("fetch", { request: sw.request("not-saved.html", "navigate") });
  assert.equal(await page.text(), "cached offline.html");
  const img = await sw.run("fetch", { request: sw.request("icons/unknown.png") });
  assert.equal(img.status, 503);
});

test("static files are served from the cache first", async () => {
  const sw = await loadWorker();
  await sw.run("install");
  sw.net.calls.length = 0;
  const css = await sw.run("fetch", { request: sw.request("assets/css/site.css") });
  assert.equal(await css.text(), "cached assets/css/site.css");
});

test("other origins and non-GET requests are left to the browser", async () => {
  const sw = await loadWorker();
  assert.equal(await sw.run("fetch", { request: { url: "https://wa.me/27000000000", mode: "navigate", method: "GET" } }), undefined);
  assert.equal(await sw.run("fetch", { request: sw.request("index.html", "navigate", "POST") }), undefined);
});

test("registerServiceWorker registers sw.js and copes with old browsers", async () => {
  const seen = [];
  await registerServiceWorker({ serviceWorker: { register: async (u) => { seen.push(u); return "reg"; } } });
  assert.deepEqual(seen, ["sw.js"]);
  assert.equal(await registerServiceWorker({}), null);
  assert.equal(await registerServiceWorker({ serviceWorker: { register: async () => { throw new Error("blocked"); } } }), null);
});

test("local preview server sends the manifest with the right type", async () => {
  const src = await readFile(new URL("../scripts/serve.mjs", import.meta.url), "utf8");
  assert.match(src, /"\.webmanifest": "application\/manifest\+json/);
});
