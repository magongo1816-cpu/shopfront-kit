// Checks site/data/*.json. Exit code 1 if anything is wrong, so CI blocks a broken deploy.
import { readFile } from "node:fs/promises";
import { validateBusiness, validateCatalogue } from "../site/assets/js/validate.js";

const read = async (name) => JSON.parse(await readFile(new URL(`../site/data/${name}`, import.meta.url), "utf8"));
const errors = [...validateBusiness(await read("business.json")), ...validateCatalogue(await read("catalogue.json"))];
if (errors.length) {
  console.error(`Data problems found:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}
console.log("Data OK");
