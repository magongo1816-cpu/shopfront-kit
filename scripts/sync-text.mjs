// Copies the business name, tagline, address and notice from site/data/business.json into the
// HTML files, so the first paint already shows the real text. This avoids the page jumping when
// JavaScript fills it in (a better Core Web Vitals score) and lets search engines read it.
// Run after editing business.json:  npm run sync      CI fails if you forget (see tests).
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const PAGES = ["index.html", "catalogue.html", "contact.html", "admin.html"];
const BOUND = ["name", "tagline", "address", "notice"];

export function escapeHtml(text) {
  return String(text ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** Return the HTML with every data-bind="name|tagline|address|notice" element filled from `business`. */
export function syncHtml(html, business) {
  let out = html.replace(/(<(\w+)\b[^>]*\bdata-bind="(\w+)"[^>]*>)([^<]*)(<\/\2>)/g, (whole, open, _tag, key, _old, close) =>
    BOUND.includes(key) ? `${open}${escapeHtml(business[key])}${close}` : whole);
  if (/<body data-page="home">/.test(out)) {
    out = out.replace(/<title>[^<]*<\/title>/, `<title>${escapeHtml(business.name)}</title>`);
  }
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const site = new URL("../site/", import.meta.url);
  const business = JSON.parse(await readFile(new URL("data/business.json", site), "utf8"));
  for (const page of PAGES) {
    const file = new URL(page, site);
    const before = await readFile(file, "utf8");
    const after = syncHtml(before, business);
    if (after !== before) {
      await writeFile(file, after);
      console.log(`updated ${page}`);
    }
  }
  console.log("HTML text matches business.json");
}
