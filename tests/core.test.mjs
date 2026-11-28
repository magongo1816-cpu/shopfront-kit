import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  buildEnquiry, categoriesWithCounts, enquiryErrors, filterItems, formatPrice, hoursTable, isOpen, priceLabel, sortItems,
} from "../site/assets/js/core.js";

const catalogue = JSON.parse(await readFile(new URL("../site/data/catalogue.json", import.meta.url), "utf8"));
const business = JSON.parse(await readFile(new URL("../site/data/business.json", import.meta.url), "utf8"));
const items = catalogue.items;

test("formatPrice uses rand and two decimals, and handles missing prices", () => {
  assert.match(formatPrice(1299), /^R 1.299,00$/);   // en-ZA uses a space or narrow space for thousands
  assert.equal(formatPrice(null), "Price on request");
  assert.equal(formatPrice(5, "USD").startsWith("USD "), true);
});

test("priceLabel adds the unit", () => {
  assert.match(priceLabel({ price: 280, unit: "per day" }), /per day$/);
  assert.equal(priceLabel({ price: null, unit: "per day" }), "Price on request per day");
});

test("search matches name, description and tags, all words required", () => {
  assert.deepEqual(filterItems(items, { query: "drill" }).map((i) => i.id), ["cordless-drill"]);
  assert.ok(filterItems(items, { query: "DRIVEWAY" }).some((i) => i.id === "hire-pressure-washer"));   // tag
  assert.equal(filterItems(items, { query: "paint xyz" }).length, 0);
});

test("filters by category, max price and stock", () => {
  const hire = filterItems(items, { category: "hire" });
  assert.ok(hire.length > 0 && hire.every((i) => i.category === "hire"));
  assert.ok(filterItems(items, { maxPrice: 100 }).every((i) => i.price === null || i.price <= 100));
  assert.ok(filterItems(items, { inStockOnly: true }).every((i) => i.inStock));
});

test("sorting puts price-on-request items last and does not mutate input", () => {
  const before = items.map((i) => i.id);
  const asc = sortItems(items, "price-asc");
  assert.equal(asc.at(-1).price, null);
  for (let i = 1; i < asc.length - 1; i++) assert.ok(asc[i - 1].price <= asc[i].price);
  assert.deepEqual(items.map((i) => i.id), before);
  assert.equal(sortItems(items, "name")[0].name.localeCompare(sortItems(items, "name")[1].name) <= 0, true);
});

test("category counts add up to the item total", () => {
  const counts = categoriesWithCounts(catalogue);
  assert.equal(counts.reduce((n, c) => n + c.count, 0), items.length);
});

test("opening hours", () => {
  const hours = business.hours;
  assert.equal(isOpen(hours, new Date(2026, 2, 2, 8, 0)), true);    // Monday 08:00
  assert.equal(isOpen(hours, new Date(2026, 2, 2, 17, 0)), false);  // closing time
  assert.equal(isOpen(hours, new Date(2026, 2, 7, 12, 59)), true);  // Saturday
  assert.equal(isOpen(hours, new Date(2026, 2, 8, 10, 0)), false);  // Sunday closed
  assert.equal(hoursTable(hours).find((r) => r.day === "Sunday").text, "Closed");
});

test("enquiry text, total and safely encoded links", () => {
  const cart = [{ item: items[0], qty: 2 }, { item: items.find((i) => i.price === null), qty: 1 }];
  const e = buildEnquiry(business, cart, { name: "Sam & Co <b>", message: "Hi?", date: "2026-03-10" });
  assert.equal(e.total, items[0].price * 2);
  assert.match(e.text, /2 x Potting soil 30 L/);
  assert.match(e.text, /Price on request/);
  assert.ok(e.whatsappUrl.startsWith("https://wa.me/27000000000?text="));
  assert.ok(!e.whatsappUrl.includes("<") && !e.whatsappUrl.includes("&b") && !e.whatsappUrl.includes(" "));
  assert.equal(decodeURIComponent(e.whatsappUrl.split("text=")[1]), e.text);
  assert.ok(e.mailtoUrl.startsWith("mailto:hello@example.com?subject="));
});

test("enquiry validation", () => {
  assert.deepEqual(enquiryErrors({ name: "Lee", message: "" }, [{}]), []);
  assert.ok(enquiryErrors({ name: "", message: "" }, []).length >= 2);
  assert.ok(enquiryErrors({ name: "Lee", message: "x".repeat(501) }, [{}]).some((m) => m.includes("500")));
  assert.ok(enquiryErrors({ name: "Lee", message: "hi", date: "10/03/2026" }, []).some((m) => m.includes("YYYY")));
});
