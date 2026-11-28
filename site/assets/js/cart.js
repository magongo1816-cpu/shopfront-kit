// Enquiry list kept in localStorage. Only item ids and quantities are stored, never personal details.
const KEY = "shopfront.enquiry";

export function loadCart(storage = globalThis.localStorage) {
  try {
    const raw = JSON.parse(storage.getItem(KEY) || "[]");
    return Array.isArray(raw)
      ? raw.filter((r) => typeof r.id === "string" && Number.isInteger(r.qty) && r.qty > 0 && r.qty <= 99)
      : [];
  } catch {
    return [];   // damaged or tampered value: start fresh
  }
}

export function saveCart(cart, storage = globalThis.localStorage) {
  storage.setItem(KEY, JSON.stringify(cart));
}

export function addToCart(cart, id, qty = 1) {
  const next = cart.map((r) => ({ ...r }));
  const row = next.find((r) => r.id === id);
  if (row) row.qty = Math.min(99, row.qty + qty);
  else next.push({ id, qty: Math.min(99, qty) });
  return next;
}

export function removeFromCart(cart, id) {
  return cart.filter((r) => r.id !== id);
}

/** Join stored rows to catalogue items, dropping ids that no longer exist. */
export function resolveCart(cart, items) {
  const byId = new Map(items.map((it) => [it.id, it]));
  return cart.filter((r) => byId.has(r.id)).map((r) => ({ item: byId.get(r.id), qty: r.qty }));
}
