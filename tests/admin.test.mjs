import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  exportCatalogue, formFromItem, importCatalogue, itemFromForm, parsePrice, parseTags, removeItem, slugify, upsertItem,
} from "../site/assets/js/admin-core.js";

const shipped = async () => JSON.parse(await readFile(new URL("../site/data/catalogue.json", import.meta.url), "utf8"));
const form = (over = {}) => ({
  id: "", name: "Wheelbarrow 65 L", category: "garden", price: "799", unit: "", inStock: true, tags: "", description: "", ...over,
});

test("slugify makes safe ids", () => {
  assert.equal(slugify("Garden Hose 20 m"), "garden-hose-20-m");
  assert.equal(slugify("  Café & Décor!! "), "cafe-decor");
  assert.equal(slugify(""), "");
  assert.equal(slugify("x".repeat(100)).length, 60);
});

test("parseTags trims, lowercases and removes blanks and duplicates", () => {
  assert.deepEqual(parseTags(" Soil, plants , ,soil,WATER"), ["soil", "plants", "water"]);
  assert.deepEqual(parseTags(""), []);
});

test("parsePrice accepts rand amounts, commas and empty for price on request", () => {
  assert.deepEqual(parsePrice("249"), { value: 249 });
  assert.deepEqual(parsePrice("1 299,50"), { value: 1299.5 });
  assert.deepEqual(parsePrice("19.999"), { value: 20 });
  assert.deepEqual(parsePrice(""), { value: null });
  assert.ok(parsePrice("-5").error);
  assert.ok(parsePrice("abc").error);
});

test("itemFromForm builds a clean item and leaves out empty optional fields", () => {
  assert.deepEqual(itemFromForm(form()).item, {
    id: "wheelbarrow-65-l", name: "Wheelbarrow 65 L", category: "garden", price: 799, inStock: true,
  });
  const full = itemFromForm(form({ id: "barrow", unit: "each", tags: "Garden, heavy", description: " Steel tray. ", inStock: false }));
  assert.deepEqual(full.item, {
    id: "barrow", name: "Wheelbarrow 65 L", category: "garden", price: 799, unit: "each", inStock: false,
    tags: ["garden", "heavy"], description: "Steel tray.",
  });
});

test("itemFromForm reports every problem at once", () => {
  const { errors } = itemFromForm(form({ name: "", category: "", price: "lots" }));
  assert.equal(errors.length, 3);
  assert.ok(errors.includes("Name is required"));
  assert.ok(errors.includes("Choose a category"));
});

test("upsertItem adds a new item and refuses a duplicate id", async () => {
  const cat = await shipped();
  const { item } = itemFromForm(form());
  const added = upsertItem(cat, item);
  assert.equal(added.catalogue.items.length, cat.items.length + 1);
  assert.equal(cat.items.length, (await shipped()).items.length, "original is not changed");
  assert.match(upsertItem(added.catalogue, item).errors[0], /already exists/);
});

test("upsertItem edits in place, including renaming the id", async () => {
  const cat = await shipped();
  const edit = itemFromForm({ ...formFromItem(cat.items[0]), id: "soil-30l", price: "95" }).item;
  const { catalogue } = upsertItem(cat, edit, cat.items[0].id);
  assert.equal(catalogue.items.length, cat.items.length);
  assert.equal(catalogue.items[0].id, "soil-30l");
  assert.equal(catalogue.items[0].price, 95);
  assert.equal(catalogue.items.some((it) => it.id === "potting-soil-30l"), false);
});

test("upsertItem refuses an edit that makes the catalogue invalid", async () => {
  const cat = await shipped();
  const bad = { ...cat.items[1], category: "no-such-category" };
  assert.match(upsertItem(cat, bad, bad.id).errors[0], /unknown category/);
  const clash = { ...cat.items[1], id: cat.items[0].id };
  assert.match(upsertItem(cat, clash, cat.items[1].id).errors[0], /duplicate id/);
});

test("formFromItem and itemFromForm round-trip every shipped item", async () => {
  for (const it of (await shipped()).items) {
    assert.deepEqual(itemFromForm(formFromItem(it)).item, it);
  }
});

test("removeItem drops one item", async () => {
  const cat = await shipped();
  const out = removeItem(cat, "jigsaw");
  assert.equal(out.items.length, cat.items.length - 1);
  assert.equal(out.items.some((it) => it.id === "jigsaw"), false);
});

test("exporting the shipped catalogue reproduces the file exactly", async () => {
  const raw = await readFile(new URL("../site/data/catalogue.json", import.meta.url), "utf8");
  const { text } = exportCatalogue(JSON.parse(raw));
  assert.deepEqual(JSON.parse(text), JSON.parse(raw));
  assert.ok(text.endsWith("}\n"));
  assert.ok(exportCatalogue({ categories: [], items: [{ id: "x" }] }).errors.length > 0);
});

test("importCatalogue accepts a valid file and rejects bad ones", async () => {
  const raw = await readFile(new URL("../site/data/catalogue.json", import.meta.url), "utf8");
  assert.equal(importCatalogue(raw).catalogue.items.length, JSON.parse(raw).items.length);
  assert.deepEqual(importCatalogue("{not json").errors, ["That file is not valid JSON"]);
  assert.ok(importCatalogue('{"categories":[],"items":[{"id":"a"}]}').errors.length > 0);
});
