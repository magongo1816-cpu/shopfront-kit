// Pure helpers for the product editor (admin.html). No DOM access, so Node tests can cover them.
import { validateCatalogue } from "./validate.js";

/** Turn a product name into an id such as "garden-hose-20m". */
export function slugify(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
}

/** Split "soil, plants , ,water" into ["soil", "plants", "water"] without duplicates. */
export function parseTags(text) {
  const seen = new Set();
  for (const t of String(text ?? "").split(",")) {
    const tag = t.trim().toLowerCase();
    if (tag) seen.add(tag);
  }
  return [...seen];
}

/** Empty means "price on request" (null). Anything else must be a number of rand, rounded to cents. */
export function parsePrice(text) {
  const s = String(text ?? "").trim().replace(/\s/g, "").replace(",", ".");
  if (s === "") return { value: null };
  const n = Number(s);
  if (!Number.isFinite(n) || n < 0) return { error: "Price must be a positive number, or empty for price on request" };
  return { value: Math.round(n * 100) / 100 };
}

/**
 * Build a catalogue item from plain form values (all strings, inStock a boolean).
 * Returns { item } or { errors }. Optional fields are left out when empty, matching the shipped JSON.
 */
export function itemFromForm(values) {
  const errors = [];
  const name = String(values.name ?? "").trim();
  const id = slugify(values.id || name);
  if (!name) errors.push("Name is required");
  if (name.length > 80) errors.push("Name must be 80 characters or fewer");
  if (name && !id) errors.push("Id must contain at least one letter or digit");
  if (!values.category) errors.push("Choose a category");
  const price = parsePrice(values.price);
  if (price.error) errors.push(price.error);
  if (errors.length) return { errors };

  const item = { id, name, category: values.category, price: price.value };
  const unit = String(values.unit ?? "").trim();
  if (unit) item.unit = unit;
  item.inStock = Boolean(values.inStock);
  const tags = parseTags(values.tags);
  if (tags.length) item.tags = tags;
  const description = String(values.description ?? "").trim();
  if (description) item.description = description;
  return { item };
}

/**
 * Insert or replace an item. `originalId` is the id the item had when editing started,
 * so renaming an id replaces the old row instead of adding a copy.
 * Returns { catalogue } (a new object) or { errors } if the result would be invalid.
 */
export function upsertItem(catalogue, item, originalId = null) {
  const items = [...catalogue.items];
  const at = items.findIndex((it) => it.id === (originalId ?? item.id));
  if (originalId === null && at !== -1) return { errors: [`An item with id "${item.id}" already exists`] };
  if (at === -1) items.push(item);
  else items[at] = item;
  const next = { ...catalogue, items };
  const errors = validateCatalogue(next);
  return errors.length ? { errors } : { catalogue: next };
}

export function removeItem(catalogue, id) {
  return { ...catalogue, items: catalogue.items.filter((it) => it.id !== id) };
}

/** Values for the edit form from an existing item (the reverse of itemFromForm). */
export function formFromItem(item) {
  return {
    id: item.id,
    name: item.name,
    category: item.category,
    price: item.price === null || item.price === undefined ? "" : String(item.price),
    unit: item.unit ?? "",
    inStock: Boolean(item.inStock),
    tags: (item.tags ?? []).join(", "),
    description: item.description ?? "",
  };
}

/** The exact text to save as site/data/catalogue.json: 2-space JSON with a trailing newline. */
export function exportCatalogue(catalogue) {
  const errors = validateCatalogue(catalogue);
  if (errors.length) return { errors };
  return { text: `${JSON.stringify({ categories: catalogue.categories, items: catalogue.items }, null, 2)}\n` };
}

/** Parse an uploaded catalogue file; returns { catalogue } or { errors }. */
export function importCatalogue(text) {
  let data;
  try {
    data = JSON.parse(text);
  } catch {
    return { errors: ["That file is not valid JSON"] };
  }
  const errors = validateCatalogue(data);
  return errors.length ? { errors } : { catalogue: { categories: data.categories, items: data.items } };
}
