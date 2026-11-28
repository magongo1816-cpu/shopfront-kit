# Roadmap

Follow-up work, written so each item can be pasted into a GitHub issue (title, suggested label, description and acceptance criteria). Nothing here is promised; it is what I would do next and in roughly this order.

## 1. Split the catalogue into per-category files with pagination

**Suggested label:** `performance`

One large catalogue.json will not scale past a few thousand items. Load per category and page.

**Done when:** Home loads without the full catalogue; Lighthouse stays at 90 or above; tests cover the loader.

## 2. Build-time search index

**Suggested label:** `enhancement`

Create a small search index in CI so search works on large catalogues without scanning every item.

**Done when:** Search results match the current behaviour for the demo data; index built in CI.

## 3. Product images with responsive sizes

**Suggested label:** `enhancement`

Add an optional image per product with width and height set to prevent layout shift.

**Done when:** No CLS regression in Lighthouse; editor accepts an image path; validator checks it exists.

## 4. Multi-language support

**Suggested label:** `enhancement`

Allow English and a second language for labels and product text.

**Done when:** Language switch persists; validator checks both languages are complete.

## 5. Editor opens a pull request instead of downloading a file

**Suggested label:** `enhancement`

Let the editor create a branch and pull request through the GitHub API so non-technical owners never touch git.

**Done when:** Owner signs in with GitHub; pull request contains only catalogue.json; CI validates it.
