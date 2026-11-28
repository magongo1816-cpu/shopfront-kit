"""Real-browser checks for the product editor, offline support and installability."""

import json

from playwright.sync_api import expect


def test_catalogue_renders_and_filters(page, base_url):
    page.goto(base_url + "catalogue.html")
    expect(page.locator("#result-count")).to_have_text("14 of 14 items")
    page.get_by_label("Search").fill("drill")
    expect(page.locator("#items article")).to_have_count(1)


def test_admin_add_edit_delete_and_export(page, base_url):
    page.goto(base_url + "admin.html")
    expect(page.locator("#item-count")).to_have_text("14")

    form = page.locator("#item-form")
    form.get_by_label("Name").fill("Wheelbarrow 65 L")
    form.get_by_label("Category").select_option("garden")
    form.get_by_label("Price in rand").fill("799,90")
    form.get_by_label("Tags").fill("Garden, heavy")
    page.get_by_role("button", name="Add item").click()
    expect(page.locator("#item-count")).to_have_text("15")
    expect(page.locator("#admin-status")).to_contain_text("Added Wheelbarrow 65 L")

    page.get_by_role("button", name="Edit Cordless drill 18 V").click()
    expect(page.locator("#form-heading")).to_have_text("Edit: Cordless drill 18 V")
    form.get_by_label("Price in rand").fill("1199")
    form.get_by_label("In stock").uncheck()
    page.get_by_role("button", name="Save changes").click()

    page.once("dialog", lambda d: d.accept())
    page.get_by_role("button", name="Delete Jigsaw 650 W").click()
    expect(page.locator("#item-count")).to_have_text("14")

    with page.expect_download() as info:
        page.get_by_role("button", name="Download catalogue.json").click()
    download = info.value
    assert download.suggested_filename == "catalogue.json"
    data = json.loads(open(download.path(), encoding="utf-8").read())
    items = {it["id"]: it for it in data["items"]}
    assert items["wheelbarrow-65-l"] == {
        "id": "wheelbarrow-65-l",
        "name": "Wheelbarrow 65 L",
        "category": "garden",
        "price": 799.9,
        "inStock": True,
        "tags": ["garden", "heavy"],
    }
    assert items["cordless-drill"]["price"] == 1199
    assert items["cordless-drill"]["inStock"] is False
    assert "jigsaw" not in items

    # The draft survives a reload.
    page.reload()
    expect(page.locator("#admin-status")).to_have_text("Loaded your saved draft from this browser.")
    expect(page.locator("#item-table")).to_contain_text("Wheelbarrow 65 L")


def test_admin_shows_form_errors(page, base_url):
    page.goto(base_url + "admin.html")
    page.locator("#item-form").get_by_label("Price in rand").fill("lots")
    page.get_by_role("button", name="Add item").click()
    errors = page.locator("#form-errors li")
    expect(errors).to_have_count(3)
    expect(errors.first).to_have_text("Name is required")
    expect(page.locator("#item-count")).to_have_text("14")


def test_site_is_installable(pw, chrome_options, base_url, tmp_path):
    # A normal (non-incognito) profile, because Chrome never offers Install in incognito windows.
    ctx = pw.chromium.launch_persistent_context(str(tmp_path / "profile"), **chrome_options)
    try:
        page = ctx.new_page()
        page.goto(base_url)
        page.evaluate("navigator.serviceWorker.ready.then(() => true)")
        cdp = ctx.new_cdp_session(page)
        assert cdp.send("Page.getInstallabilityErrors")["installabilityErrors"] == []
        assert cdp.send("Page.getAppManifest")["errors"] == []
    finally:
        ctx.close()


def test_works_offline_after_first_visit(context, page, base_url):
    page.goto(base_url)
    page.evaluate("navigator.serviceWorker.ready.then(() => true)")
    page.reload()  # the service worker now controls the page
    page.wait_for_function("navigator.serviceWorker.controller !== null")
    page.goto(base_url + "catalogue.html")
    expect(page.locator("#result-count")).to_have_text("14 of 14 items")

    context.set_offline(True)
    page.goto(base_url + "catalogue.html?category=paint")
    expect(page.locator("#items article")).to_have_count(3)
    page.goto(base_url + "contact.html")
    expect(page.locator("#hours tr")).to_have_count(7)
    page.goto(base_url + "never-visited.html")
    expect(page.get_by_role("heading", level=1)).to_have_text("You are offline")
    context.set_offline(False)
