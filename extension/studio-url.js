// Builds the studio link that the extension opens. Shared by the background
// worker and the popup, and covered by test/studio-url.test.mjs.

export const STUDIO_URL = "https://rekty.github.io/shelf-fit/";

/**
 * Add a product image URL and page title to the studio link.
 * Only http(s) images are passed along; other schemes are dropped.
 */
export function studioUrl(base, { garment = "", title = "" } = {}) {
    const url = new URL(base);
    let image = "";
    try {
        const parsed = new URL(String(garment || "").trim());
        if (parsed.protocol === "https:" || parsed.protocol === "http:") {
            image = parsed.href;
        }
    } catch {
        image = "";
    }
    if (image) url.searchParams.set("garment", image);
    const clean = String(title || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
    if (clean) url.searchParams.set("title", clean);
    if (image || clean) url.searchParams.set("from", "extension");
    return url.href;
}
