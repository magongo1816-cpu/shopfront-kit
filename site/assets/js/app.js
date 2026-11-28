// Page controller: loads the JSON data and renders whichever page is open.
// All text goes in through textContent, so nothing in the data can inject HTML.
import { buildEnquiry, categoriesWithCounts, enquiryErrors, filterItems, hoursTable, isOpen, priceLabel, sortItems } from "./core.js";
import { addToCart, loadCart, removeFromCart, resolveCart, saveCart } from "./cart.js";

const $ = (s, root = document) => root.querySelector(s);
const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};

async function loadJson(path) {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load ${path}`);
  return res.json();
}

function bindText(business, cart) {
  const values = { ...business, cartCount: String(cart.reduce((n, r) => n + r.qty, 0)) };
  document.querySelectorAll("[data-bind]").forEach((node) => { node.textContent = values[node.dataset.bind] ?? ""; });
  const page = document.body.dataset.page;
  document.title = page === "home" ? business.name : `${$("h1")?.textContent || page} | ${business.name}`;
  const status = $("#open-status");
  if (status) {
    const open = isOpen(business.hours);
    status.textContent = open ? "Open now" : "Closed now";
    status.classList.toggle("open", open);
  }
}

function renderHome(catalogue) {
  const box = $("#category-cards");
  for (const c of categoriesWithCounts(catalogue)) {
    box.append(el("a", { className: "card", href: `catalogue.html?category=${encodeURIComponent(c.id)}` },
      el("h3", { textContent: c.name }), el("p", { textContent: c.blurb }),
      el("p", { className: "muted", textContent: `${c.count} items` })));
  }
}

function renderCatalogue(business, catalogue, state) {
  const form = $("#filters");
  const select = form.elements.category;
  for (const c of catalogue.categories) select.append(el("option", { value: c.id, textContent: c.name }));
  const params = new URLSearchParams(location.search);
  if (params.get("category")) select.value = params.get("category");
  if (params.get("q")) form.elements.query.value = params.get("q");

  const draw = () => {
    const f = form.elements;
    const max = f.maxPrice.value === "" ? null : Number(f.maxPrice.value);
    const items = sortItems(filterItems(catalogue.items, {
      query: f.query.value, category: f.category.value, maxPrice: max, inStockOnly: f.inStockOnly.checked,
    }), f.sort.value);
    $("#result-count").textContent = `${items.length} of ${catalogue.items.length} items`;
    const grid = $("#items");
    grid.replaceChildren();
    for (const it of items) {
      const btn = el("button", { type: "button", textContent: "Add to enquiry" });
      btn.addEventListener("click", () => {
        state.cart = addToCart(state.cart, it.id);
        saveCart(state.cart);
        bindText(business, state.cart);
        btn.textContent = "Added";
      });
      grid.append(el("article", { className: "card item" },
        el("h2", { textContent: it.name }),
        el("p", { textContent: it.description || "" }),
        el("p", { className: "price", textContent: priceLabel(it, business.currency) }),
        el("p", { className: it.inStock ? "stock in" : "stock out", textContent: it.inStock ? "In stock" : "Out of stock" }),
        btn));
    }
  };
  form.addEventListener("input", draw);
  form.addEventListener("submit", (e) => e.preventDefault());
  draw();
}

function renderContact(business, catalogue, state) {
  const table = $("#hours");
  for (const row of hoursTable(business.hours)) {
    table.append(el("tr", {}, el("th", { scope: "row", textContent: row.day }), el("td", { textContent: row.text })));
  }
  const drawCart = () => {
    const rows = resolveCart(state.cart, catalogue.items);
    const box = $("#cart");
    box.replaceChildren();
    if (!rows.length) {
      box.append(el("p", { className: "muted", textContent: "Your enquiry list is empty. Add items from the catalogue, or just type a message." }));
      return;
    }
    const list = el("ul", { className: "cart" });
    for (const { item, qty } of rows) {
      const remove = el("button", { type: "button", className: "link", textContent: "Remove" });
      remove.addEventListener("click", () => {
        state.cart = removeFromCart(state.cart, item.id);
        saveCart(state.cart);
        bindText(business, state.cart);
        drawCart();
      });
      list.append(el("li", {}, `${qty} x ${item.name} (${priceLabel(item, business.currency)}) `, remove));
    }
    box.append(list);
  };
  drawCart();

  const form = $("#enquiry");
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const channel = e.submitter?.dataset.channel || "whatsapp";
    const customer = { name: form.elements.name.value, date: form.elements.date.value, message: form.elements.message.value };
    const rows = resolveCart(state.cart, catalogue.items);
    const errors = enquiryErrors(customer, rows);
    const list = $("#errors");
    list.replaceChildren(...errors.map((msg) => el("li", { textContent: msg })));
    if (errors.length) return;
    const enquiry = buildEnquiry(business, rows, customer);
    const url = channel === "email" ? enquiry.mailtoUrl : enquiry.whatsappUrl;
    if (url) window.open(url, "_blank", "noopener");
  });
}

async function main() {
  const [business, catalogue] = await Promise.all([loadJson("data/business.json"), loadJson("data/catalogue.json")]);
  const state = { cart: loadCart() };
  bindText(business, state.cart);
  const page = document.body.dataset.page;
  if (page === "home") renderHome(catalogue);
  if (page === "catalogue") renderCatalogue(business, catalogue, state);
  if (page === "contact") renderContact(business, catalogue, state);
}

main().catch((err) => {
  document.querySelector("main")?.prepend(Object.assign(document.createElement("p"), { className: "errors", textContent: err.message }));
});
