import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { addToCart, loadCart, removeFromCart, resolveCart, saveCart } from "../site/assets/js/cart.js";
import { validateBusiness, validateCatalogue } from "../site/assets/js/validate.js";

const load = async (n) => JSON.parse(await readFile(new URL(`../site/data/${n}`, import.meta.url), "utf8"));

test("shipped data is valid", async () => {
  assert.deepEqual(validateBusiness(await load("business.json")), []);
  assert.deepEqual(validateCatalogue(await load("catalogue.json")), []);
});

test("catalogue validator catches common mistakes", () => {
  const bad = {
    categories: [{ id: "tools", name: "Tools" }, { id: "tools", name: "Again" }, { id: "Bad Id", name: "x" }],
    items: [
      { id: "a", name: "A", category: "tools", price: 10, inStock: true },
      { id: "a", name: "Dup", category: "nope", price: -1, inStock: "yes" },
    ],
  };
  const errors = validateCatalogue(bad).join("\n");
  for (const expected of ["duplicate category", "lowercase", "duplicate id", "unknown category", "positive number", "inStock"]) {
    assert.match(errors, new RegExp(expected));
  }
  assert.deepEqual(validateCatalogue({}), ["catalogue needs categories[] and items[]"]);
});

test("business validator checks hours, email and phone", () => {
  const errors = validateBusiness({
    name: "X", tagline: "Y", currency: "ZAR", address: "Z", email: "nope", whatsapp: "12",
    hours: { mon: ["17:00", "08:00"], tue: ["8am", "5pm"], sun: null },
  }).join("\n");
  assert.match(errors, /email/);
  assert.match(errors, /whatsapp/);
  assert.match(errors, /closes before it opens/);
  assert.match(errors, /HH:MM/);
});

function memoryStorage(initial = {}) {
  const data = { ...initial };
  return { getItem: (k) => data[k] ?? null, setItem: (k, v) => { data[k] = String(v); }, data };
}

test("cart add, merge, cap and remove", () => {
  let cart = addToCart([], "a");
  cart = addToCart(cart, "a", 2);
  cart = addToCart(cart, "b", 500);
  assert.deepEqual(cart, [{ id: "a", qty: 3 }, { id: "b", qty: 99 }]);
  assert.deepEqual(removeFromCart(cart, "a"), [{ id: "b", qty: 99 }]);
});

test("cart survives a round trip and ignores tampered storage", () => {
  const s = memoryStorage();
  saveCart([{ id: "x", qty: 2 }], s);
  assert.deepEqual(loadCart(s), [{ id: "x", qty: 2 }]);
  assert.deepEqual(loadCart(memoryStorage({ "shopfront.enquiry": "{not json" })), []);
  const tampered = memoryStorage({ "shopfront.enquiry": JSON.stringify([{ id: "x", qty: -5 }, { id: 3, qty: 1 }, { id: "y", qty: 1 }]) });
  assert.deepEqual(loadCart(tampered), [{ id: "y", qty: 1 }]);
});

test("resolveCart drops items removed from the catalogue", () => {
  const rows = resolveCart([{ id: "a", qty: 1 }, { id: "gone", qty: 1 }], [{ id: "a", name: "A" }]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].item.name, "A");
});
