// Product editor page. Keeps a draft in localStorage and exports a validated catalogue.json.
import { exportCatalogue, formFromItem, importCatalogue, itemFromForm, removeItem, upsertItem } from "./admin-core.js";
import { priceLabel } from "./core.js";

const DRAFT_KEY = "shopfront-admin-draft";
const $ = (s) => document.querySelector(s);
const el = (tag, props = {}, ...children) => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};

const state = { live: null, catalogue: null, editing: null, currency: "ZAR" };

function say(text) {
  $("#admin-status").textContent = text;
}

function saveDraft() {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(state.catalogue));
  } catch {
    say("Could not save a draft in this browser; download the file before leaving the page.");
  }
}

function loadDraft() {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? importCatalogue(raw).catalogue ?? null : null;
  } catch {
    return null;
  }
}

function drawTable() {
  const body = $("#item-table tbody");
  body.replaceChildren();
  const names = new Map(state.catalogue.categories.map((c) => [c.id, c.name]));
  for (const it of state.catalogue.items) {
    const edit = el("button", { type: "button", className: "link edit", textContent: "Edit" });
    edit.setAttribute("aria-label", `Edit ${it.name}`);
    edit.addEventListener("click", () => startEdit(it));
    const del = el("button", { type: "button", className: "link", textContent: "Delete" });
    del.setAttribute("aria-label", `Delete ${it.name}`);
    del.addEventListener("click", () => {
      if (!confirm(`Delete "${it.name}"?`)) return;
      state.catalogue = removeItem(state.catalogue, it.id);
      if (state.editing === it.id) resetForm();
      commit(`Deleted ${it.name}.`);
    });
    body.append(el("tr", {},
      el("td", { textContent: it.name }),
      el("td", { textContent: names.get(it.category) ?? it.category }),
      el("td", { textContent: priceLabel(it, state.currency) }),
      el("td", { textContent: it.inStock ? "In stock" : "Out" }),
      el("td", { className: "actions" }, edit, " ", del)));
  }
  $("#item-count").textContent = String(state.catalogue.items.length);
}

function commit(message) {
  saveDraft();
  drawTable();
  say(message);
}

function fillForm(values) {
  const f = $("#item-form").elements;
  for (const key of ["name", "id", "category", "price", "unit", "tags", "description"]) f[key].value = values[key] ?? "";
  f.inStock.checked = values.inStock ?? true;
}

function resetForm() {
  state.editing = null;
  fillForm({});
  $("#form-errors").replaceChildren();
  $("#form-heading").textContent = "New item";
  $("#save").textContent = "Add item";
  $("#cancel-edit").hidden = true;
}

function startEdit(item) {
  state.editing = item.id;
  fillForm(formFromItem(item));
  $("#form-errors").replaceChildren();
  $("#form-heading").textContent = `Edit: ${item.name}`;
  $("#save").textContent = "Save changes";
  $("#cancel-edit").hidden = false;
  $("#item-form").elements.name.focus();
}

function showErrors(errors) {
  $("#form-errors").replaceChildren(...errors.map((m) => el("li", { textContent: m })));
}

function onSubmit(e) {
  e.preventDefault();
  const f = e.target.elements;
  const values = Object.fromEntries(["name", "id", "category", "price", "unit", "tags", "description"].map((k) => [k, f[k].value]));
  values.inStock = f.inStock.checked;
  const built = itemFromForm(values);
  if (built.errors) return showErrors(built.errors);
  const result = upsertItem(state.catalogue, built.item, state.editing);
  if (result.errors) return showErrors(result.errors);
  const verb = state.editing ? "Saved" : "Added";
  state.catalogue = result.catalogue;
  resetForm();
  commit(`${verb} ${built.item.name}. Remember to download catalogue.json when you are done.`);
}

function exported() {
  const out = exportCatalogue(state.catalogue);
  if (out.errors) say(`Cannot export yet: ${out.errors.join("; ")}`);
  return out.text;
}

function download() {
  const text = exported();
  if (!text) return;
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  const a = el("a", { href: url, download: "catalogue.json" });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  say("Downloaded catalogue.json. Replace site/data/catalogue.json with it and push.");
}

async function copy() {
  const text = exported();
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    say("Copied the catalogue JSON to the clipboard.");
  } catch {
    say("The browser blocked the clipboard; use Download instead.");
  }
}

async function onImport(e) {
  const file = e.target.files?.[0];
  if (!file) return;
  const result = importCatalogue(await file.text());
  e.target.value = "";
  if (result.errors) return say(`Not imported: ${result.errors.slice(0, 3).join("; ")}`);
  state.catalogue = result.catalogue;
  resetForm();
  commit(`Imported ${file.name} with ${state.catalogue.items.length} items.`);
}

async function main() {
  const [business, live] = await Promise.all(
    ["data/business.json", "data/catalogue.json"].map(async (p) => {
      const res = await fetch(p, { cache: "no-store" });
      if (!res.ok) throw new Error(`Could not load ${p}`);
      return res.json();
    }));
  state.currency = business.currency;
  $(".brand").textContent = business.name;
  state.live = live;
  const draft = loadDraft();
  state.catalogue = draft ?? live;
  const select = $("#item-form").elements.category;
  for (const c of live.categories) select.append(el("option", { value: c.id, textContent: c.name }));

  $("#item-form").addEventListener("submit", onSubmit);
  $("#cancel-edit").addEventListener("click", resetForm);
  $("#new-item").addEventListener("click", () => { resetForm(); $("#item-form").elements.name.focus(); });
  $("#download").addEventListener("click", download);
  $("#copy").addEventListener("click", copy);
  $("#import").addEventListener("change", onImport);
  $("#reset").addEventListener("click", () => {
    if (!confirm("Discard your changes and reload the live catalogue?")) return;
    localStorage.removeItem(DRAFT_KEY);
    state.catalogue = state.live;
    resetForm();
    drawTable();
    say("Back to the live catalogue.");
  });
  drawTable();
  say(draft ? "Loaded your saved draft from this browser." : "Loaded the live catalogue.");
}

main().catch((err) => say(err.message));
