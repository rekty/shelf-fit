import test from "node:test";
import assert from "node:assert/strict";
import { STUDIO_URL, studioUrl } from "../extension/studio-url.js";

test("studioUrl returns the plain studio link without an item", () => {
    assert.equal(STUDIO_URL, "https://rekty.github.io/shelf-fit/");
    assert.equal(studioUrl(STUDIO_URL), STUDIO_URL);
    assert.equal(studioUrl(STUDIO_URL, { garment: "", title: "" }), STUDIO_URL);
    assert.equal(studioUrl(STUDIO_URL, { garment: "javascript:alert(1)" }), STUDIO_URL);
    assert.equal(studioUrl(STUDIO_URL, { garment: "data:image/png;base64,abc" }), STUDIO_URL);
});

test("studioUrl carries the image URL and the page title", () => {
    const link = studioUrl(STUDIO_URL, {
        garment: "https://cdn.shop.example/item.jpg?w=900",
        title: "  Olive   knit  sweater ",
    });
    const url = new URL(link);
    assert.equal(url.origin + url.pathname, STUDIO_URL);
    assert.equal(url.searchParams.get("garment"), "https://cdn.shop.example/item.jpg?w=900");
    assert.equal(url.searchParams.get("title"), "Olive knit sweater");
    assert.equal(url.searchParams.get("from"), "extension");
});

test("studioUrl clamps a long title and works without an image", () => {
    const url = new URL(studioUrl(STUDIO_URL, { title: "t".repeat(300) }));
    assert.equal(url.searchParams.get("title").length, 120);
    assert.equal(url.searchParams.get("garment"), null);
    assert.equal(url.searchParams.get("from"), "extension");

    const broken = new URL(studioUrl(STUDIO_URL, { garment: "not a url", title: "" }));
    assert.equal(broken.searchParams.get("garment"), null);
    assert.equal(broken.searchParams.get("from"), null);
});
