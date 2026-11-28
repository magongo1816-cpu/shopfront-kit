// Data checks used by the CLI (npm run validate), the tests and CI, so a typo in the JSON
// is caught before the site goes live.
const ID = /^[a-z0-9-]+$/;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export function validateBusiness(b) {
  const errors = [];
  for (const key of ["name", "tagline", "currency", "hours", "address"]) {
    if (!b || b[key] === undefined || b[key] === "") errors.push(`business.${key} is required`);
  }
  if (b?.email && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(b.email)) errors.push("business.email is not valid");
  if (b?.whatsapp && !/^\+?\d{9,15}$/.test(String(b.whatsapp).replace(/\s/g, ""))) {
    errors.push("business.whatsapp must be 9 to 15 digits");
  }
  for (const [day, span] of Object.entries(b?.hours || {})) {
    if (span === null) continue;
    if (!Array.isArray(span) || span.length !== 2 || !span.every((t) => TIME.test(t))) {
      errors.push(`business.hours.${day} must be ["HH:MM", "HH:MM"] or null`);
    } else if (span[0] >= span[1]) {
      errors.push(`business.hours.${day} closes before it opens`);
    }
  }
  return errors;
}

export function validateCatalogue(c) {
  const errors = [];
  if (!Array.isArray(c?.categories) || !Array.isArray(c?.items)) return ["catalogue needs categories[] and items[]"];
  const catIds = new Set();
  for (const cat of c.categories) {
    if (!ID.test(cat.id || "")) errors.push(`category id "${cat.id}" must be lowercase letters, digits or dashes`);
    if (catIds.has(cat.id)) errors.push(`duplicate category id "${cat.id}"`);
    catIds.add(cat.id);
    if (!cat.name) errors.push(`category "${cat.id}" needs a name`);
  }
  const itemIds = new Set();
  c.items.forEach((it, i) => {
    const where = `item ${i} (${it.id || "no id"})`;
    if (!ID.test(it.id || "")) errors.push(`${where}: id must be lowercase letters, digits or dashes`);
    if (itemIds.has(it.id)) errors.push(`${where}: duplicate id`);
    itemIds.add(it.id);
    if (!it.name || it.name.length > 80) errors.push(`${where}: name is required (max 80)`);
    if (!catIds.has(it.category)) errors.push(`${where}: unknown category "${it.category}"`);
    if (it.price !== null && (typeof it.price !== "number" || it.price < 0)) {
      errors.push(`${where}: price must be a positive number or null for "price on request"`);
    }
    if (typeof it.inStock !== "boolean") errors.push(`${where}: inStock must be true or false`);
    if (it.tags && !Array.isArray(it.tags)) errors.push(`${where}: tags must be a list`);
  });
  return errors;
}
