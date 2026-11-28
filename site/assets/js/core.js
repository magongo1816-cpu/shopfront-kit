// Pure functions shared by the browser and the Node tests. No DOM access in this file.

export const DAYS = ["sun", "mon", "tue", "wed", "thu", "fri", "sat"];

export function formatPrice(amount, currency = "ZAR") {
  if (typeof amount !== "number" || !Number.isFinite(amount)) return "Price on request";
  const n = amount.toLocaleString("en-ZA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return currency === "ZAR" ? `R ${n}` : `${currency} ${n}`;
}

export function priceLabel(item, currency) {
  const base = formatPrice(item.price, currency);
  return item.unit ? `${base} ${item.unit}` : base;
}

/** Case-insensitive search over name, description and tags, plus optional filters. */
export function filterItems(items, { query = "", category = "", maxPrice = null, inStockOnly = false } = {}) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter((it) => {
    if (category && it.category !== category) return false;
    if (maxPrice !== null && typeof it.price === "number" && it.price > maxPrice) return false;
    if (inStockOnly && !it.inStock) return false;
    const text = [it.name, it.description, ...(it.tags || [])].join(" ").toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

export function sortItems(items, by = "name") {
  const copy = [...items];
  const price = (x) => (typeof x.price === "number" ? x.price : Infinity);
  if (by === "price-asc") copy.sort((a, b) => price(a) - price(b) || a.name.localeCompare(b.name));
  else if (by === "price-desc") copy.sort((a, b) => price(b) - price(a) || a.name.localeCompare(b.name));
  else copy.sort((a, b) => a.name.localeCompare(b.name));
  return copy;
}

export function categoriesWithCounts(catalogue) {
  return catalogue.categories.map((c) => ({
    ...c,
    count: catalogue.items.filter((it) => it.category === c.id).length,
  }));
}

/** Is the business open at a given moment? Hours look like {"mon": ["08:00", "17:00"], "sun": null}. */
export function isOpen(hours, date = new Date()) {
  const today = hours[DAYS[date.getDay()]];
  if (!today) return false;
  const [open, close] = today.map((t) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  });
  const now = date.getHours() * 60 + date.getMinutes();
  return now >= open && now < close;
}

export function hoursTable(hours) {
  const names = { mon: "Monday", tue: "Tuesday", wed: "Wednesday", thu: "Thursday", fri: "Friday", sat: "Saturday", sun: "Sunday" };
  return Object.keys(names).map((d) => ({ day: names[d], text: hours[d] ? `${hours[d][0]} to ${hours[d][1]}` : "Closed" }));
}

/** Builds a plain-text enquiry and a WhatsApp link. Everything user-typed is URL-encoded. */
export function buildEnquiry(business, cart, customer) {
  const lines = [`Hello ${business.name}, I would like to ask about:`];
  let total = 0;
  for (const { item, qty } of cart) {
    lines.push(`- ${qty} x ${item.name} (${priceLabel(item, business.currency)})`);
    if (typeof item.price === "number") total += item.price * qty;
  }
  if (cart.length) lines.push(`Estimated total: ${formatPrice(total, business.currency)}`);
  if (customer.date) lines.push(`Date needed: ${customer.date}`);
  if (customer.message) lines.push(`Note: ${customer.message.trim()}`);
  lines.push(`Name: ${customer.name.trim()}`);
  const text = lines.join("\n");
  const digits = String(business.whatsapp || "").replace(/\D/g, "");
  return {
    text,
    total,
    whatsappUrl: digits ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : null,
    mailtoUrl: business.email
      ? `mailto:${business.email}?subject=${encodeURIComponent("Website enquiry")}&body=${encodeURIComponent(text)}`
      : null,
  };
}

export function enquiryErrors(customer, cart) {
  const errors = [];
  if (!customer.name || customer.name.trim().length < 2) errors.push("Please enter your name.");
  if (customer.name && customer.name.length > 80) errors.push("Name is too long.");
  if (!cart.length && !(customer.message || "").trim()) errors.push("Add an item or type a message.");
  if ((customer.message || "").length > 500) errors.push("Message must be 500 characters or fewer.");
  if (customer.date && !/^\d{4}-\d{2}-\d{2}$/.test(customer.date)) errors.push("Date must be YYYY-MM-DD.");
  return errors;
}
