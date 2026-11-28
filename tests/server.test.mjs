import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { ROOT, createSiteServer, resolvePath } from "../scripts/serve.mjs";

let server;
let base;
before(async () => {
  server = createSiteServer();
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test("serves pages and data with the right content type and security headers", async () => {
  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  assert.match(home.headers.get("content-type"), /text\/html/);
  assert.match(home.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal(home.headers.get("x-content-type-options"), "nosniff");
  const data = await fetch(`${base}/data/catalogue.json`);
  assert.match(data.headers.get("content-type"), /application\/json/);
  assert.ok((await data.json()).items.length > 0);
});

test("every page links its stylesheet and script", async () => {
  for (const page of ["index.html", "catalogue.html", "contact.html"]) {
    const html = await (await fetch(`${base}/${page}`)).text();
    assert.match(html, /assets\/css\/site.css/);
    assert.match(html, /type="module" src="assets\/js\/app.js"/);
    assert.match(html, /<html lang="en">/);
    assert.doesNotMatch(html, /<script>(?!<\/script>)/);   // no inline scripts, so the CSP can forbid them
  }
});

test("missing files give 404 and other methods give 405", async () => {
  assert.equal((await fetch(`${base}/nope.html`)).status, 404);
  assert.equal((await fetch(`${base}/`, { method: "POST" })).status, 405);
});

test("path traversal is blocked", () => {
  assert.equal(resolvePath("/../package.json"), null);
  assert.equal(resolvePath("/%2e%2e/%2e%2e/etc/passwd"), null);
  assert.equal(resolvePath("/data/%00evil"), null);
  assert.equal(resolvePath("/%E0%A4%A"), null);   // malformed encoding
  assert.ok(resolvePath("/data/catalogue.json").startsWith(ROOT));
});

test("text files are gzip-compressed when the browser asks, images are not", async () => {
  const { request } = await import("node:http");
  const get = (path, enc) => new Promise((resolve, reject) => {
    request(`${base}${path}`, { headers: enc ? { "Accept-Encoding": enc } : {} }, (res) => {
      res.resume();
      res.on("end", () => resolve(res.headers));
    }).on("error", reject).end();
  });
  assert.equal((await get("/assets/js/app.js", "gzip, br"))["content-encoding"], "gzip");
  assert.equal((await get("/assets/js/app.js"))["content-encoding"], undefined);
  assert.equal((await get("/icons/icon-192.png", "gzip"))["content-encoding"], undefined);
  const page = await fetch(`${base}/index.html`);
  assert.match(await page.text(), /<!doctype html>/, "fetch still decodes it");
});
