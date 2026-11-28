import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { PAGES, escapeHtml, syncHtml } from "../scripts/sync-text.mjs";

const site = (p) => new URL(`../site/${p}`, import.meta.url);

test("the HTML already contains the text from business.json (run npm run sync if this fails)", async () => {
  const business = JSON.parse(await readFile(site("data/business.json"), "utf8"));
  for (const page of PAGES) {
    const html = await readFile(site(page), "utf8");
    assert.equal(syncHtml(html, business), html, `${page} is out of date: run npm run sync`);
  }
});

test("syncHtml fills bound elements, escapes HTML and leaves other bindings alone", () => {
  const html = '<body data-page="home"><title>x</title><h1 data-bind="name">Old</h1><p data-bind="tagline"></p>'
    + '<span data-bind="cartCount">0</span><p data-bind="unknown">keep</p>';
  const out = syncHtml(html, { name: "Tom & Jo's <Shop>", tagline: "Hi" });
  assert.match(out, /<h1 data-bind="name">Tom &amp; Jo's &lt;Shop&gt;<\/h1>/);
  assert.match(out, /<title>Tom &amp; Jo's &lt;Shop&gt;<\/title>/);
  assert.match(out, /<p data-bind="tagline">Hi<\/p>/);
  assert.match(out, /<span data-bind="cartCount">0<\/span>/);
  assert.match(out, /<p data-bind="unknown">keep<\/p>/);
});

test("titles of other pages are not touched", () => {
  const html = '<body data-page="catalogue"><title>Catalogue</title>';
  assert.equal(syncHtml(html, { name: "Shop" }), html);
  assert.equal(escapeHtml('"<&>'), "&quot;&lt;&amp;&gt;");
});
