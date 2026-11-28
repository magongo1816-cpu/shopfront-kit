# Shopfront Kit

**Live demo:** https://OWNER.github.io/shopfront-kit/ (published by the Pages workflow on every push to `main`; placeholder link until the repo is pushed and Settings > Pages > Source is set to GitHub Actions).

![CI](https://github.com/OWNER/shopfront-kit/actions/workflows/ci.yml/badge.svg)
![Lighthouse](https://img.shields.io/badge/Lighthouse-98--100%20in%20all%204%20categories-brightgreen)

## The problem it solves

A small local shop usually has two bad options for a website: a social media page that is hard to search, or a custom site that costs thousands and that the owner cannot edit. Shopfront Kit is a third option. The owner edits two JSON files (business details and catalogue) and gets a fast, accessible site that works offline, installs on a phone like an app, and is hosted free on GitHub Pages. Visitors search the catalogue, build an enquiry list and send it to the shop on WhatsApp or by email. No database, no framework, no build step.

The demo is filled with a fictional hardware and garden shop.

![Catalogue page](docs/catalogue.png)

| Home | Enquiry | On a phone | Product editor |
|---|---|---|---|
| ![Home](docs/home.png) | ![Enquiry](docs/contact.png) | ![Mobile](docs/mobile.png) | ![Editor](docs/admin.png) |

## What I learned

- Keeping logic in pure functions makes front-end code testable in Node without a browser, and a few real-browser tests then cover what is left (downloads, offline mode, installability).
- Lighthouse found problems my own eyes missed. The first run scored 77 to 87 for performance on some pages because the header, hero and grids changed size when JavaScript filled them in (layout shift up to 0.94). Writing the business text into the HTML at edit time and reserving space for the grids fixed it.
- A service worker needs a strategy per kind of file: network first for pages and prices so edits show immediately, cache first for CSS and JavaScript, and an offline page as the last resort.
- Relative URLs matter on GitHub Pages: the site lives under `/<repo-name>/`, so the manifest and service worker must not use absolute paths.
- Validating content in CI protects a site from typos made by non-technical editors, and an editor page that runs the same validator means the export can never be broken.

## Lighthouse scores

Real results from Lighthouse 12.8.2 with headless Chrome, run against the local preview server (which gzips text like GitHub Pages does). Reproduce with `npm run lighthouse`, which fails if any category is under 90.

| Page | Device | Performance | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|
| Home | Mobile | 98 | 100 | 100 | 100 |
| Home | Desktop | 100 | 100 | 100 | 100 |
| Catalogue | Mobile | 100 | 100 | 100 | 100 |
| Catalogue | Desktop | 100 | 100 | 100 | 100 |
| Contact | Mobile | 100 | 100 | 100 | 100 |
| Contact | Desktop | 100 | 100 | 100 | 100 |

Notes: these are lab scores on my machine, not measurements of the deployed site; scores on GitHub Pages will differ a little with network conditions. The product editor page scores 100 for performance, accessibility and best practices but 60 for SEO on purpose, because it is marked `noindex` so search engines skip it. Before the layout fixes the same pages scored 76 to 100 for performance.

## Features

- **Data-driven**: everything comes from `site/data/business.json` and `site/data/catalogue.json`
- **Catalogue tools**: word search over names, descriptions and tags, category filter, maximum price, in-stock filter and sorting, with deep links such as `catalogue.html?category=hire`
- **Product editor** (`admin.html`): add, edit and delete products in the browser with validation, import a file, then download a ready-to-commit `catalogue.json`. Drafts are kept in the browser.
- **Installable PWA**: web manifest, icons (including a maskable one), service worker that caches the site, an offline page, and offline browsing of everything already visited
- **Enquiry list** saved in the browser (only item IDs and quantities), turned into a ready-to-send WhatsApp or email message with an estimated total
- **Opening hours** table and a live "Open now" or "Closed now" badge
- **Prices on request** (`"price": null`) and units such as "per day" for hire items
- **Data validator** that catches duplicate IDs, unknown categories, negative prices, bad times or phone numbers before they go live
- **Accessibility**: semantic HTML, skip link, labelled form controls, visible focus styles, `aria-live` result counts, works on phones

## Security and privacy

- No back end and no personal data stored: the enquiry opens in the visitor's own WhatsApp or email app
- The product editor cannot change the live site. It only produces a file that the owner commits, so it needs no login and exposes nothing
- All data is written to the page with `textContent`, never `innerHTML`, so catalogue text cannot inject HTML or scripts
- No inline scripts, so a strict Content-Security-Policy can be used (the preview server sends one, plus `nosniff`, `X-Frame-Options: DENY` and a referrer policy)
- The service worker only handles same-origin GET requests
- User text in WhatsApp and email links is URL-encoded
- Tampered or damaged browser storage is ignored instead of breaking the page
- The preview server blocks path traversal (`../`, encoded dots, null bytes, malformed encoding) and only allows GET and HEAD

## How to use it for a business

1. Edit `site/data/business.json`: name, tagline, address, email, WhatsApp number in international format (for example `27821234567`), and trading hours (`["08:00", "17:00"]` or `null` for closed). Then run `npm run sync` to copy the text into the HTML.
2. Edit the products in the **Product editor** page, download `catalogue.json` and put it in `site/data/`. Or edit the JSON by hand.
3. Run `npm run validate` to check the data.
4. Push to `main`. The workflow checks the data, runs the tests and publishes `site/`. Any other static host works too.

## How to run locally

Needs Node.js 22 or newer. There are no packages to install.

```bash
npm start              # preview at http://127.0.0.1:8080
npm run validate       # check the JSON data
npm test               # 46 tests with Node's built-in test runner
npm run sync           # copy business.json text into the HTML
npm run lighthouse     # needs Chrome; set CHROME_PATH if it is not found

pip install -r browser-tests/requirements.txt
python -m playwright install chromium
pytest browser-tests   # 5 real-browser tests
```

## Tests

| File | What it checks |
|---|---|
| `tests/core.test.mjs` | price formatting in rand, search and filters, sorting, category counts, opening hours edge cases, enquiry text and safely encoded links, enquiry validation |
| `tests/data-and-cart.test.mjs` | the shipped data is valid, the validators catch common mistakes, the enquiry list merges, caps, survives storage and ignores tampering |
| `tests/admin.test.mjs` | product editor logic: ids, tags, prices, add, edit and rename, refusing invalid results, a round trip of every shipped item, exact JSON export, import |
| `tests/pwa.test.mjs` | manifest fields and real icon sizes, every page links the manifest, the service worker run in a sandbox with fake caches: precache, old cache cleanup, network first, offline fallback, cache first, other origins ignored |
| `tests/sync-text.test.mjs` | HTML text matches `business.json` (fails if you forget `npm run sync`), HTML is escaped |
| `tests/server.test.mjs` | content types, security headers, gzip, no inline scripts, 404 and 405 responses, path traversal attempts |
| `browser-tests/` | Chromium via Playwright: filtering, add, edit, delete and export in the editor, form errors, drafts surviving a reload, Chrome reporting the site as installable, pages loading with the network off |

GitHub Actions runs the Node tests on Node 22 and 24, the browser tests, and Lighthouse (failing under 90) for every push, and publishes the site on every push to `main`.

## Project structure

```
site/
  index.html, catalogue.html, contact.html, admin.html, offline.html
  manifest.webmanifest, sw.js, icons/
  data/business.json, data/catalogue.json
  assets/js/core.js       pure functions (search, sort, hours, enquiry), shared with the tests
  assets/js/cart.js       enquiry list in localStorage
  assets/js/validate.js   data validation rules
  assets/js/admin-core.js product editor logic (pure)
  assets/js/admin.js      product editor page
  assets/js/pwa.js        service worker registration
  assets/js/app.js        page rendering
  assets/css/site.css
scripts/                  serve.mjs, validate-data.mjs, sync-text.mjs, lighthouse.mjs
tests/                    Node tests
browser-tests/            Playwright tests
```

## Limitations

- The editor produces a file to commit; it does not publish by itself. That keeps the site free of any server or login.
- The service worker caches a fixed list of files; if you add a page, add it to the list in `site/sw.js` and bump `VERSION`.

## Demo logins and data

There are no logins. The visitor pages are public by design, and the product editor (`admin.html`) needs no password because it cannot change the live site: it only produces a `catalogue.json` file that the owner commits. All shop details, products, prices and the WhatsApp number are fictional placeholders.

## How I would scale this

A static site on GitHub Pages or a CDN handles very large traffic for free, so the hosting side already scales. What would break first is the catalogue file: a few thousand products in one JSON file is slow to download and filter. I would split it into one file per category with pagination, and build a small search index in CI so the browser downloads only what it needs. For many shops I would turn the repo into a template with one repository or one build per shop, and replace the commit-a-file editor with a hosted admin behind a login that opens a pull request for the owner to approve.

## Tech

HTML, CSS, JavaScript (ES modules), JSON, service worker and web manifest, Node.js test runner, Python Playwright, Lighthouse, GitHub Actions, GitHub Pages.

## Licence

MIT, see [LICENSE](LICENSE). The demo business, products and contact details are fictional.

## About

Built by Nkosingimele Magongo, a software engineering graduate based in South Africa, as part of my portfolio.

- GitHub: https://github.com/OWNER
- LinkedIn: https://www.linkedin.com/in/nkosingimele-magongo-947272266/
- More about the project history: [CHANGELOG.md](CHANGELOG.md) and what I would build next: [docs/ROADMAP.md](docs/ROADMAP.md)
