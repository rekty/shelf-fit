// Popup: finds the main product on the current page, then opens the studio
// with that image and title. The lookup runs inside the page (activeTab).
import { STUDIO_URL, studioUrl } from "./studio-url.js";

const $ = (id) => document.getElementById(id);

const state = {
    title: "",
    image: "",
    note: "",
    error: false,
};

/**
 * Runs in the shop page. Looks for a Product in JSON-LD, then og:image,
 * then the largest image on the page. Must be self-contained.
 */
function findProduct() {
    const abs = (value) => {
        try {
            const url = new URL(String(value || "").trim(), location.href);
            return /^https?:$/.test(url.protocol) ? url.href : "";
        } catch {
            return "";
        }
    };
    const fromImage = (value) => {
        if (!value) return "";
        if (typeof value === "string") return abs(value);
        if (Array.isArray(value)) {
            for (const entry of value) {
                const found = fromImage(entry);
                if (found) return found;
            }
            return "";
        }
        if (typeof value === "object") {
            return fromImage(value.url || value.contentUrl || value["@id"] || "");
        }
        return "";
    };

    let name = "";
    let image = "";
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    for (const el of scripts) {
        let data;
        try {
            data = JSON.parse(el.textContent || "");
        } catch {
            continue;
        }
        const queue = Array.isArray(data) ? [...data] : [data];
        while (queue.length && !(name && image)) {
            const node = queue.shift();
            if (!node || typeof node !== "object") continue;
            if (Array.isArray(node)) {
                queue.push(...node);
                continue;
            }
            if (node["@graph"]) {
                queue.push(...(Array.isArray(node["@graph"]) ? node["@graph"] : [node["@graph"]]));
            }
            const type = Array.isArray(node["@type"])
                ? node["@type"].join(" ")
                : String(node["@type"] || "");
            if (/Product/i.test(type)) {
                if (!name && typeof node.name === "string") name = node.name;
                if (!image) image = fromImage(node.image);
                if (name && image) break;
            }
            for (const key of ["mainEntity", "hasVariant", "isVariantOf"]) {
                if (node[key]) queue.push(node[key]);
            }
        }
        if (name && image) break;
    }

    if (!image) {
        const meta = document.querySelector(
            'meta[property="og:image"], meta[property="og:image:secure_url"], meta[name="twitter:image"]',
        );
        if (meta) image = abs(meta.getAttribute("content"));
    }

    if (!image) {
        let best = "";
        let area = 0;
        for (const img of document.images) {
            const url = abs(img.currentSrc || img.src || "");
            if (!url) continue;
            const size = (img.naturalWidth || 0) * (img.naturalHeight || 0);
            if (size > area && size >= 200 * 200) {
                area = size;
                best = url;
            }
        }
        image = best;
    }

    const page = String(document.title || "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
    const title = String(name || page)
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 120);
    return { title, image };
}

function render() {
    const thumb = $("thumb");
    if (state.image) {
        thumb.src = state.image;
        thumb.hidden = false;
    } else {
        thumb.removeAttribute("src");
        thumb.hidden = true;
    }
    $("title").textContent =
        state.title || (state.note ? "No product found on this page" : "Looking at this tab…");
    let source = "";
    if (state.image) {
        try {
            source = `Image from ${new URL(state.image).hostname.replace(/^www\./, "")}`;
        } catch {
            source = "Image found on this page";
        }
    }
    $("source").textContent = source;
    const status = $("status");
    status.textContent = state.note;
    status.classList.toggle("is-error", state.error);
    $("open-item").disabled = !state.image;
}

async function scan() {
    try {
        const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
        if (!tab || !tab.id) throw new Error("No active tab.");
        const results = await chrome.scripting.executeScript({
            target: { tabId: tab.id },
            func: findProduct,
        });
        const found = results?.[0]?.result || {};
        state.title = found.title || tab.title || "";
        state.image = found.image || "";
        state.note = state.image
            ? ""
            : "No product image found here. Right-click a product photo and choose “Try this on with Shelf Fit”, or open an empty fitting room.";
        state.error = false;
    } catch {
        state.title = "";
        state.image = "";
        state.note = "This page does not let the extension read it. Open a shop page and try again.";
        state.error = true;
    }
    render();
}

$("open-item").addEventListener("click", () => {
    if (!state.image) return;
    chrome.tabs.create({ url: studioUrl(STUDIO_URL, { garment: state.image, title: state.title }) });
    window.close();
});

$("open-empty").addEventListener("click", () => {
    chrome.tabs.create({ url: STUDIO_URL });
    window.close();
});

render();
scan();
