# Shopfront Kit

![CI](https://github.com/OWNER/shopfront-kit/actions/workflows/ci.yml/badge.svg)

A fast, dependency-free catalogue website for small local businesses. The owner edits two JSON files (business details and catalogue) and the site updates: no database, no build step, no framework, and free hosting on GitHub Pages or any static host.

Visitors browse and filter the catalogue, add items to an enquiry list, and send the enquiry straight to the business on WhatsApp or by email. The demo is filled with a fictional hardware and garden shop.

I built it as a personal project to show that a useful business website can be small, accessible, secure and fully tested.

![Catalogue page](docs/catalogue.png)

| Home | Enquiry |
|---|---|
| ![Home](docs/home.png) | ![Enquiry](docs/contact.png) |

## Features

- **Data-driven**: everything comes from `site/data/business.json` and `site/data/catalogue.json`
- **Catalogue tools**: word search over names, descriptions and tags, category filter, maximum price, in-stock filter and sorting, with deep links such as `catalogue.html?category=hire`
- **Enquiry list** saved in the browser (only item IDs and quantities), turned into a ready-to-send WhatsApp or email message with an estimated total
- **Opening hours** table and a live "Open now" or "Closed now" badge
- **Prices on request** (`"price": null`) and units such as "per day" for hire items
- **Data validator** that catches duplicate IDs, unknown categories, negative prices, bad times or phone numbers before they go live
- **Accessibility**: semantic HTML, skip link, labelled form controls, visible focus styles, `aria-live` result counts, works on phones

## Security and privacy

- No back end and no personal data stored: the enquiry opens in the visitor's own WhatsApp or email app
- All data is written to the page with `textContent`, never `innerHTML`, so catalogue text cannot inject HTML or scripts
- No inline scripts, so a strict Content-Security-Policy can be used (the preview server sends one, plus `nosniff`, `X-Frame-Options: DENY` and a referrer policy)
- User text in WhatsApp and email links is URL-encoded
- Tampered or damaged browser storage is ignored instead of breaking the page
- The preview server blocks path traversal (`../`, encoded dots, null bytes, malformed encoding) and only allows GET and HEAD

## How to use it for a business

1. Edit `site/data/business.json`: name, tagline, address, email, WhatsApp number in international format (for example `27821234567`), and trading hours (`["08:00", "17:00"]` or `null` for closed).
2. Edit `site/data/catalogue.json`: categories, then items with `id`, `name`, `category`, `price` (or `null`), optional `unit`, `inStock`, `tags` and `description`.
3. Run `npm run validate` to check the data.
4. Publish the `site/` folder to any static host, or use the included GitHub Pages workflow.

## How to run locally

Needs Node.js 22 or newer. There are no packages to install.

```bash
npm start            # preview at http://127.0.0.1:8080
npm run validate     # check the JSON data
npm test             # 19 tests with Node's built-in test runner
```

## Tests

| File | What it checks |
|---|---|
| `tests/core.test.mjs` | price formatting in rand, search and filters, sorting (price on request last, input not changed), category counts, opening hours edge cases, enquiry text and safely encoded links, enquiry validation |
| `tests/data-and-cart.test.mjs` | the shipped data is valid, the validators catch common mistakes, the enquiry list merges, caps, survives storage and ignores tampering |
| `tests/server.test.mjs` | pages and data are served with the right types and security headers, every page has its stylesheet and no inline scripts, 404 and 405 responses, path traversal attempts |

GitHub Actions validates the data and runs the tests on Node 22 and 24 for every push. A separate, manually started workflow deploys `site/` to GitHub Pages.

## Project structure

```
site/
  index.html, catalogue.html, contact.html
  data/business.json, data/catalogue.json
  assets/js/core.js       pure functions (search, sort, hours, enquiry), shared with the tests
  assets/js/cart.js       enquiry list in localStorage
  assets/js/validate.js   data validation rules
  assets/js/app.js        page rendering
  assets/css/site.css
scripts/serve.mjs         preview server with security headers
scripts/validate-data.mjs data check for CI
tests/
```

## What I learned

- Keeping logic in pure functions makes front-end code testable without a browser.
- Validating content in CI protects a site from simple typos made by non-technical editors.
- Simple, static sites are fast, cheap to host and have a very small attack surface.

## Tech

HTML, CSS, JavaScript (ES modules), JSON, Node.js test runner, GitHub Actions, GitHub Pages.

## Licence

MIT, see [LICENSE](LICENSE). The demo business, products and contact details are fictional.
