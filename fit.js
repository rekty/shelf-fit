// Pure helpers for Shelf Fit. The app and its tests use this file.

export const MODEL = "microsoft/mai-image-2.7-flash";
export const API_URL = "https://gen.pollinations.ai/v1/images/edits";
export const MAX_EDGE = 1024;

export const KINDS = [
    "top",
    "bottom",
    "dress",
    "outerwear",
    "shoes",
    "accessory",
    "other",
];

export function clampText(value, max = 120) {
    return String(value ?? "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, max);
}

// Order matters: the first group with a keyword wins.
// "Dress shirt" stays a top because "shirt" is checked before "dress".
const KIND_WORDS = [
    [
        "bottom",
        [
            "pant",
            "trouser",
            "jean",
            "short",
            "skirt",
            "legging",
            "chino",
            "jogger",
            "cargo",
            "slack",
        ],
    ],
    [
        "top",
        [
            "shirt",
            "tee",
            "top",
            "blouse",
            "sweater",
            "jumper",
            "hoodie",
            "polo",
            "tank",
            "sweatshirt",
            "knit",
            "crop",
            "jersey",
            "tunic",
        ],
    ],
    [
        "outerwear",
        [
            "jacket",
            "coat",
            "parka",
            "blazer",
            "trench",
            "bomber",
            "cardigan",
            "windbreaker",
            "overcoat",
            "fleece",
            "vest",
        ],
    ],
    ["dress", ["dress", "gown", "jumpsuit", "romper", "playsuit", "saree", "kimono"]],
    [
        "shoes",
        [
            "shoe",
            "sneaker",
            "trainer",
            "boot",
            "sandal",
            "loafer",
            "heel",
            "slipper",
            "mule",
            "clog",
            "sock",
        ],
    ],
    [
        "accessory",
        [
            "bag",
            "tote",
            "backpack",
            "hat",
            "cap",
            "beanie",
            "scarf",
            "belt",
            "watch",
            "sunglass",
            "glasses",
            "glove",
            "earring",
            "necklace",
            "bracelet",
            "ring",
            "tie",
            "wallet",
        ],
    ],
];

/** Guess the garment type from a product title. Returns "" when unsure. */
export function guessKind(title) {
    const text = clampText(title, 160).toLowerCase();
    if (!text) return "";
    for (const [kind, words] of KIND_WORDS) {
        for (const word of words) {
            if (text.includes(word)) return kind;
        }
    }
    return "";
}

const KIND_LINES = {
    top: "Replace only the person's top with the item from picture 2. Keep the bottoms, shoes and accessories from picture 1.",
    bottom:
        "Replace only the person's bottoms with the item from picture 2. Keep the top, shoes and accessories from picture 1.",
    dress: "Put the one-piece outfit from picture 2 on the person in place of their current clothes. Keep the shoes and accessories from picture 1.",
    outerwear:
        "Put the outer layer from picture 2 on the person, worn as shown in picture 2, over the outfit from picture 1.",
    shoes: "Replace only the person's shoes with the pair from picture 2. Keep the rest of the outfit from picture 1.",
    accessory:
        "Add the accessory from picture 2 to the outfit from picture 1. Keep the rest of the outfit unchanged.",
    other: "Put the item from picture 2 on the person from picture 1 in a natural way, as clothing or as an accessory.",
    "": "Put the item from picture 2 on the person from picture 1 in a natural way, as clothing or as an accessory.",
};

const SETTING_LINES = {
    keep: "Keep the background, pose and lighting from picture 1.",
    studio: "Place the person in a clean photo studio with soft light and a plain light-grey background.",
    street: "Place the person on a quiet city street in soft daylight, full body, and keep the outfit clear.",
};

/** Build the edit prompt. Picture 1 is the person, picture 2 is the garment. */
export function buildPrompt({ item = "", kind = "", note = "", setting = "keep" } = {}) {
    const name = clampText(item, 100);
    const noteText = clampText(note, 120);
    const kindLine = KIND_LINES[kind] || KIND_LINES[""];
    const settingLine = SETTING_LINES[setting] || SETTING_LINES.keep;
    const parts = [
        "Photorealistic fitting-room preview for online shopping.",
        name
            ? `Picture 1 is the shopper's own photo of an adult person. Picture 2 shows the item for sale: ${name}.`
            : "Picture 1 is the shopper's own photo of an adult person. Picture 2 shows the item for sale.",
        kindLine,
        settingLine,
        noteText
            ? `Styling note from the shopper: ${noteText}.`
            : "Do not change the outfit in other ways.",
        "Keep the person's face, hair, skin tone and body shape from picture 1. Keep the item's exact colour, pattern, print, logo and material from picture 2, with a natural fit and light.",
        "Fully clothed, everyday fashion preview. No text, no watermark, no border, no extra people.",
    ];
    return parts.join(" ");
}

/** Random seed in the range the API accepts. */
export function pickSeed(random = Math.random) {
    return 1 + Math.floor(random() * 2147483646);
}

/** Build the multipart body for POST /v1/images/edits. */
export function buildEditForm({ person, garment, prompt, seed }) {
    const form = new FormData();
    form.append("model", MODEL);
    form.append("prompt", prompt);
    form.append("response_format", "b64_json");
    if (seed !== undefined && seed !== null) form.append("seed", String(seed));
    form.append("image", person, "person.jpg");
    form.append("image", garment, "garment.jpg");
    return form;
}

/** Turn base64 image data into a data URL, sniffing the type when needed. */
export function imageDataUrl(b64, mediaType) {
    if (typeof b64 !== "string" || !b64) throw new Error("No image data.");
    let type = "image/png";
    if (typeof mediaType === "string" && mediaType.startsWith("image/")) {
        type = mediaType;
    } else if (b64.startsWith("/9j/")) {
        type = "image/jpeg";
    } else if (b64.startsWith("UklGR")) {
        type = "image/webp";
    } else if (b64.startsWith("iVBOR")) {
        type = "image/png";
    }
    return `data:${type};base64,${b64}`;
}

/** Read the image source out of a /v1/images/edits response. */
export function resultFromResponse(json) {
    const first = json?.data?.[0];
    if (first?.b64_json) return imageDataUrl(first.b64_json, first.media_type);
    if (first?.url) return first.url;
    throw new Error("The model returned no image.");
}

/** Read the handoff query string that the browser extension adds. */
export function readHandoff(search = "") {
    const params = new URLSearchParams(search || "");
    const raw = params.get("garment") || "";
    let garment = "";
    try {
        const url = new URL(raw);
        if (url.protocol === "https:" || url.protocol === "http:") garment = url.href;
    } catch {
        garment = "";
    }
    return {
        garment,
        title: clampText(params.get("title") || "", 120),
        fromExtension: params.get("from") === "extension",
    };
}

/** Turn an error into a short, plain message. */
export function errorMessage(error) {
    const status = error && error.status;
    if (!status) {
        return "Could not reach Pollinations. Check your connection, then try again.";
    }
    if (status === 400) {
        return "Pollinations could not use these photos (HTTP 400). Try one clear photo of one person and one clear item photo.";
    }
    if (status === 401) {
        return "Pollinations did not accept the sign-in (HTTP 401). Connect again, then try again.";
    }
    if (status === 402 || status === 403) {
        return `Your Pollen balance or key limit is too low (HTTP ${status}). Check your account at enter.pollinations.ai.`;
    }
    if (status === 413) {
        return "The photos are too large (HTTP 413). Try smaller photos.";
    }
    if (status === 429) {
        return "The model is busy (HTTP 429). Wait a moment, then try again.";
    }
    if (status >= 500) {
        return `Pollinations had a server error (HTTP ${status}). Try again in a moment.`;
    }
    return `The preview failed (HTTP ${status}). Try again.`;
}

/** File name for the saved preview, based on the image type. */
export function saveName(src) {
    const text = String(src || "");
    const jpeg = /^data:image\/jpeg/i.test(text) || /\.jpe?g(\?|#|$)/i.test(text);
    return jpeg ? "shelf-fit-preview.jpg" : "shelf-fit-preview.png";
}
