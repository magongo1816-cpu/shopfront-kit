// Runs Lighthouse (via npx; nothing is added to package.json) against the local preview server
// and prints the scores. Reports go to lighthouse-reports/ (git-ignored).
//   CHROME_PATH=/path/to/chrome node scripts/lighthouse.mjs [--min 90]
import { execFile } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { promisify } from "node:util";
import { createSiteServer } from "./serve.mjs";

const run = promisify(execFile);

const PAGES = ["index.html", "catalogue.html", "contact.html"];
const FORMS = ["mobile", "desktop"];
const CATS = ["performance", "accessibility", "best-practices", "seo"];
const min = process.argv.includes("--min") ? Number(process.argv[process.argv.indexOf("--min") + 1]) : 0;
const outDir = new URL("../lighthouse-reports/", import.meta.url);
mkdirSync(outDir, { recursive: true });

const server = createSiteServer();
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
const rows = [];
try {
  for (const page of PAGES) {
    for (const form of FORMS) {
      const out = new URL(`${page.replace(".html", "")}-${form}`, outDir).pathname;
      // Async on purpose: a sync call would block this process and the server could not answer.
      await run("npx", ["-y", "lighthouse@12.8.2", base + page, ...(form === "desktop" ? ["--preset=desktop"] : []),
        "--chrome-flags=--headless=new --no-sandbox", `--only-categories=${CATS.join(",")}`,
        "--output=json", "--output=html", `--output-path=${out}`, "--quiet"], { maxBuffer: 1 << 24 });
      const report = JSON.parse(readFileSync(`${out}.report.json`, "utf8"));
      const scores = Object.fromEntries(CATS.map((c) => [c, Math.round(report.categories[c].score * 100)]));
      rows.push({ page, form, ...scores, lighthouse: report.lighthouseVersion });
    }
  }
} finally {
  server.close();
}
console.table(rows);
writeFileSync(new URL("summary.json", outDir), `${JSON.stringify(rows, null, 2)}\n`);
const low = rows.filter((r) => CATS.some((c) => r[c] < min));
if (low.length) {
  console.error(`Below ${min}: ${low.map((r) => `${r.page} (${r.form})`).join(", ")}`);
  process.exit(1);
}
