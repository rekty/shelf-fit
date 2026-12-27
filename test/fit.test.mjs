import test from "node:test";
import assert from "node:assert/strict";
import {
    API_URL,
    KINDS,
    MAX_EDGE,
    MODEL,
    buildEditForm,
    buildPrompt,
    clampText,
    errorMessage,
    guessKind,
    imageDataUrl,
    pickSeed,
    readHandoff,
    resultFromResponse,
    saveName,
} from "../fit.js";

test("model constants point at a quest-credit image edit model", () => {
    assert.equal(MODEL, "microsoft/mai-image-2.7-flash");
    assert.equal(API_URL, "https://gen.pollinations.ai/v1/images/edits");
    assert.equal(MAX_EDGE, 1024);
});

test("clampText collapses spaces and cuts at the limit", () => {
    assert.equal(clampText("  a   b\n c  ", 50), "a b c");
    assert.equal(clampText("abcdef", 3), "abc");
    assert.equal(clampText(null), "");
    assert.equal(clampText(undefined), "");
});

test("guessKind finds the garment type from a product title", () => {
    assert.equal(guessKind("Olive green oversized knit sweater"), "top");
    assert.equal(guessKind("High-waist straight jeans"), "bottom");
    assert.equal(guessKind("Floral midi dress"), "dress");
    assert.equal(guessKind("Waterproof rain jacket"), "outerwear");
    assert.equal(guessKind("White leather sneakers"), "shoes");
    assert.equal(guessKind("Canvas tote bag"), "accessory");
});

test("guessKind keeps dress shirts as tops and ignores unknown titles", () => {
    assert.equal(guessKind("Slim fit dress shirt"), "top");
    assert.equal(guessKind("Mystery box"), "");
    assert.equal(guessKind(""), "");
    for (const title of ["Wool coat", "Running shorts", "Silk scarf", "Ankle boots"]) {
        assert.ok(KINDS.includes(guessKind(title)), `${title} should map to a known kind`);
    }
});

test("buildPrompt names the pictures, the item and the kind rule", () => {
    const prompt = buildPrompt({
        item: "Olive green oversized knit sweater",
        kind: "top",
        note: "tuck it in",
        setting: "studio",
    });
    assert.match(prompt, /Picture 1 is the shopper's own photo/);
    assert.match(prompt, /Picture 2 shows the item for sale: Olive green oversized knit sweater/);
    assert.match(prompt, /Replace only the person's top/);
    assert.match(prompt, /clean photo studio/);
    assert.match(prompt, /Styling note from the shopper: tuck it in\./);
    assert.match(prompt, /No text, no watermark, no border, no extra people\./);
});

test("buildPrompt falls back to safe defaults for missing or unknown options", () => {
    const bare = buildPrompt();
    assert.match(bare, /Picture 2 shows the item for sale\./);
    assert.match(bare, /in a natural way/);
    assert.match(bare, /Keep the background, pose and lighting from picture 1\./);
    assert.match(bare, /Do not change the outfit in other ways\./);
    assert.equal(buildPrompt({ kind: "hat" }), buildPrompt({ kind: "" }));
    assert.equal(buildPrompt({ setting: "moon" }), buildPrompt({ setting: "keep" }));
    const long = buildPrompt({ item: "x".repeat(300), note: "y".repeat(300) });
    assert.ok(long.length < 1400);
});

test("pickSeed stays in range and uses the given random source", () => {
    assert.equal(pickSeed(() => 0), 1);
    assert.equal(pickSeed(() => 0.5), 1 + Math.floor(0.5 * 2147483646));
    for (let i = 0; i < 20; i += 1) {
        const seed = pickSeed();
        assert.ok(Number.isInteger(seed) && seed >= 1 && seed <= 2147483647);
    }
});

test("buildEditForm sends two image files, the prompt and the model", async () => {
    const person = new Blob([new Uint8Array([1, 2, 3])], { type: "image/jpeg" });
    const garment = new Blob([new Uint8Array([4, 5, 6])], { type: "image/jpeg" });
    const form = buildEditForm({ person, garment, prompt: "P", seed: 42 });
    assert.equal(form.get("model"), MODEL);
    assert.equal(form.get("prompt"), "P");
    assert.equal(form.get("response_format"), "b64_json");
    assert.equal(form.get("seed"), "42");
    const images = form.getAll("image");
    assert.equal(images.length, 2);
    assert.equal(images[0].name, "person.jpg");
    assert.equal(images[1].name, "garment.jpg");
    const noSeed = buildEditForm({ person, garment, prompt: "P" });
    assert.equal(noSeed.get("seed"), null);
});

test("imageDataUrl sniffs PNG, JPEG and WebP base64 data", () => {
    assert.equal(imageDataUrl("iVBORw0KGgo="), "data:image/png;base64,iVBORw0KGgo=");
    assert.equal(imageDataUrl("/9j/4AAQSkZJRg=="), "data:image/jpeg;base64,/9j/4AAQSkZJRg==");
    assert.equal(imageDataUrl("UklGRhIAAABXRUJQ"), "data:image/webp;base64,UklGRhIAAABXRUJQ");
    assert.equal(
        imageDataUrl("abcd", "image/jpeg"),
        "data:image/jpeg;base64,abcd",
    );
    assert.equal(imageDataUrl("abcd", "text/html"), "data:image/png;base64,abcd");
    assert.throws(() => imageDataUrl(""));
    assert.throws(() => imageDataUrl(null));
});

test("resultFromResponse reads base64 and URL results", () => {
    assert.equal(
        resultFromResponse({ data: [{ b64_json: "iVBORw0KGgo=" }] }),
        "data:image/png;base64,iVBORw0KGgo=",
    );
    assert.equal(
        resultFromResponse({ data: [{ b64_json: "/9j/4AAQ", media_type: "image/jpeg" }] }),
        "data:image/jpeg;base64,/9j/4AAQ",
    );
    assert.equal(
        resultFromResponse({ data: [{ url: "https://media.pollinations.ai/abc" }] }),
        "https://media.pollinations.ai/abc",
    );
    assert.throws(() => resultFromResponse({ data: [] }), /no image/i);
    assert.throws(() => resultFromResponse(null), /no image/i);
});

test("readHandoff accepts http(s) image URLs only", () => {
    const ok = readHandoff(
        "?garment=" +
            encodeURIComponent("https://cdn.shop.example/photo.jpg?w=800") +
            "&title=" +
            encodeURIComponent("  Olive   knit  sweater ") +
            "&from=extension",
    );
    assert.equal(ok.garment, "https://cdn.shop.example/photo.jpg?w=800");
    assert.equal(ok.title, "Olive knit sweater");
    assert.equal(ok.fromExtension, true);

    const bad = readHandoff(
        "?garment=" +
            encodeURIComponent("javascript:alert(1)") +
            "&title=" +
            "x".repeat(200),
    );
    assert.equal(bad.garment, "");
    assert.equal(bad.title.length, 120);
    assert.equal(bad.fromExtension, false);

    assert.deepEqual(readHandoff(""), { garment: "", title: "", fromExtension: false });
    assert.equal(readHandoff("?garment=" + encodeURIComponent("not a url")).garment, "");
});

test("errorMessage explains each failure in plain words", () => {
    assert.match(errorMessage({ status: 400 }), /could not use these photos/i);
    assert.match(errorMessage({ status: 401 }), /Connect again/i);
    assert.match(errorMessage({ status: 402 }), /balance or key limit/i);
    assert.match(errorMessage({ status: 403 }), /HTTP 403/);
    assert.match(errorMessage({ status: 413 }), /too large/i);
    assert.match(errorMessage({ status: 429 }), /busy/i);
    assert.match(errorMessage({ status: 503 }), /server error/i);
    assert.match(errorMessage(new Error("offline")), /Could not reach Pollinations/i);
    assert.match(errorMessage({ status: 418 }), /HTTP 418/);
});

test("saveName picks a matching file extension", () => {
    assert.equal(saveName("data:image/jpeg;base64,abc"), "shelf-fit-preview.jpg");
    assert.equal(saveName("data:image/png;base64,abc"), "shelf-fit-preview.png");
    assert.equal(saveName("example/result.jpg"), "shelf-fit-preview.jpg");
    assert.equal(saveName("https://x.test/a.webp"), "shelf-fit-preview.png");
    assert.equal(saveName(""), "shelf-fit-preview.png");
});
