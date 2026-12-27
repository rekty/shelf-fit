import {
    API_URL,
    MAX_EDGE,
    buildEditForm,
    buildPrompt,
    clampText,
    errorMessage,
    guessKind,
    pickSeed,
    readHandoff,
    resultFromResponse,
    saveName,
} from "./fit.js";
import { EXAMPLE } from "./example.js";

const $ = (id) => document.getElementById(id);
const widget = document.querySelector("polli-connect");
const key = () => (widget && widget.apiKey ? widget.apiKey : null);

const state = {
    person: null, // { blob, url }
    garment: null, // { blob, url }
    garmentFromShop: false,
    garmentUrlOnly: "",
    item: "",
    kind: "",
    kindTouched: false,
    note: "",
    setting: "keep",
    busy: false,
    error: "",
    result: null, // { src, prompt, seed }
    example: false,
};

let lastTarget = "garment";
let lastConnected = null;

// ---------- image preparation ----------

const MAX_FILE = 25 * 1024 * 1024;

async function decode(file) {
    if (typeof createImageBitmap === "function") {
        try {
            return await createImageBitmap(file, { imageOrientation: "from-image" });
        } catch {
            // fall through to the <img> path
        }
    }
    const url = URL.createObjectURL(file);
    try {
        const img = new Image();
        img.src = url;
        await img.decode();
        return img;
    } finally {
        URL.revokeObjectURL(url);
    }
}

/** Resize to MAX_EDGE and re-encode as JPEG. This also drops EXIF metadata. */
async function prepareImage(file) {
    if (!file || !String(file.type).startsWith("image/")) {
        throw new Error("Choose a PNG, JPEG or WebP image.");
    }
    if (file.size > MAX_FILE) {
        throw new Error("That image is over 25 MB. Choose a smaller one.");
    }
    const source = await decode(file);
    const width = source.width || source.naturalWidth;
    const height = source.height || source.naturalHeight;
    if (!width || !height) throw new Error("This browser could not read that image.");
    const scale = Math.min(1, MAX_EDGE / Math.max(width, height));
    const outW = Math.max(1, Math.round(width * scale));
    const outH = Math.max(1, Math.round(height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, outW, outH);
    ctx.drawImage(source, 0, 0, outW, outH);
    if (typeof source.close === "function") source.close();
    const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.88),
    );
    if (!blob) throw new Error("This browser could not save the image.");
    return { blob, url: URL.createObjectURL(blob) };
}

function revoke(item) {
    if (item && item.url && item.url.startsWith("blob:")) {
        URL.revokeObjectURL(item.url);
    }
}

// ---------- state changes ----------

function clearResult() {
    if (state.result && state.result.src && state.result.src.startsWith("blob:")) {
        URL.revokeObjectURL(state.result.src);
    }
    state.result = null;
}

function setPhoto(prepared) {
    revoke(state.person);
    state.person = prepared;
    state.example = false;
    clearResult();
    state.error = "";
    render();
}

function setGarment(prepared, { fromShop = false } = {}) {
    revoke(state.garment);
    state.garment = prepared;
    state.garmentUrlOnly = "";
    state.garmentFromShop = fromShop;
    state.example = false;
    clearResult();
    state.error = "";
    render();
}

async function assignImage(target, file) {
    try {
        const prepared = await prepareImage(file);
        if (target === "photo") setPhoto(prepared);
        else setGarment(prepared);
    } catch (error) {
        state.error = error.message || "Could not read that image.";
        render();
    }
}

async function loadGarmentFromUrl(url) {
    state.error = "";
    try {
        const response = await fetch(url, {
            mode: "cors",
            credentials: "omit",
            referrerPolicy: "no-referrer",
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        if (!String(blob.type).startsWith("image/")) throw new Error("Not an image.");
        const prepared = await prepareImage(new File([blob], "garment.jpg", { type: blob.type }));
        setGarment(prepared, { fromShop: true });
    } catch {
        revoke(state.garment);
        state.garment = null;
        state.garmentUrlOnly = url;
        state.garmentFromShop = true;
        state.example = false;
        clearResult();
        state.error =
            "This shop blocks direct image access. Right-click the product photo, choose “Copy image”, then press Ctrl+V here.";
        render();
    }
}

function syncKindFromItem() {
    if (state.kindTouched) return;
    state.kind = guessKind(state.item);
    $("kind").value = state.kind;
}

function startOver() {
    if (state.busy) return;
    revoke(state.person);
    revoke(state.garment);
    clearResult();
    state.person = null;
    state.garment = null;
    state.garmentFromShop = false;
    state.garmentUrlOnly = "";
    state.item = "";
    state.kind = "";
    state.kindTouched = false;
    state.note = "";
    state.setting = "keep";
    state.error = "";
    state.example = false;
    $("item").value = "";
    $("kind").value = "";
    $("note").value = "";
    for (const input of document.querySelectorAll('input[name="setting"]')) {
        input.checked = input.value === "keep";
    }
    render();
}

function startExample(scroll = true) {
    if (state.busy) return;
    revoke(state.person);
    revoke(state.garment);
    clearResult();
    state.person = null;
    state.garment = null;
    state.garmentFromShop = false;
    state.garmentUrlOnly = "";
    state.error = "";
    state.example = true;
    state.item = clampText(EXAMPLE.item, 100);
    state.kind = EXAMPLE.kind;
    state.kindTouched = true;
    state.note = clampText(EXAMPLE.note || "", 100);
    state.setting = EXAMPLE.setting || "keep";
    $("item").value = state.item;
    $("kind").value = state.kind;
    $("note").value = state.note;
    for (const input of document.querySelectorAll('input[name="setting"]')) {
        input.checked = input.value === state.setting;
    }
    state.result = { src: EXAMPLE.result, prompt: EXAMPLE.prompt, seed: null };
    render();
    if (scroll) scrollToResult();
}

function scrollToResult() {
    const reduce =
        typeof matchMedia === "function" &&
        matchMedia("(prefers-reduced-motion: reduce)").matches;
    $("result").scrollIntoView({
        behavior: reduce ? "auto" : "smooth",
        block: "start",
    });
}

// ---------- model call ----------

async function tryOn() {
    if (state.busy) return;
    if (state.example) {
        state.error = "This is a recorded example. Add your own photo and garment to try it on.";
        render();
        return;
    }
    if (!key()) {
        state.error = "Connect with Pollinations above to try it on. Your own Pollen balance pays.";
        render();
        return;
    }
    if (!state.person || !state.garment) {
        state.error = "Add your photo and the garment first.";
        render();
        return;
    }

    const prompt = buildPrompt({
        item: state.item,
        kind: state.kind,
        note: state.note,
        setting: state.setting,
    });
    const seed = pickSeed();

    state.busy = true;
    state.error = "";
    clearResult();
    render();

    const started = Date.now();
    const timer = setInterval(() => {
        const seconds = Math.round((Date.now() - started) / 1000);
        $("status").textContent = `Trying it on… ${seconds} s`;
    }, 1000);

    try {
        const form = buildEditForm({
            person: state.person.blob,
            garment: state.garment.blob,
            prompt,
            seed,
        });
        const response = await fetch(API_URL, {
            method: "POST",
            headers: { authorization: `Bearer ${key()}` },
            body: form,
        });
        let json = null;
        try {
            json = await response.json();
        } catch {
            json = null;
        }
        if (!response.ok) {
            const raw = json && json.error && json.error.message ? json.error.message : "";
            const error = new Error(raw || `HTTP ${response.status}`);
            error.status = response.status;
            throw error;
        }
        const src = resultFromResponse(json);
        state.result = { src, prompt, seed };
    } catch (error) {
        state.error = errorMessage(error);
    } finally {
        clearInterval(timer);
        state.busy = false;
        render();
        if (state.result) scrollToResult();
    }
}

// ---------- rendering ----------

function render() {
    const connected = Boolean(key());
    lastConnected = connected;

    const photoSrc = state.example ? EXAMPLE.person : state.person ? state.person.url : "";
    const garmentSrc = state.example
        ? EXAMPLE.garment
        : state.garment
          ? state.garment.url
          : state.garmentUrlOnly;

    for (const [prefix, src] of [
        ["photo", photoSrc],
        ["garment", garmentSrc],
    ]) {
        const img = $(`${prefix}-preview`);
        const empty = $(`${prefix}-empty`);
        const remove = $(`${prefix}-remove`);
        if (src) {
            if (img.getAttribute("src") !== src) img.src = src;
            img.hidden = false;
            empty.hidden = true;
        } else {
            img.removeAttribute("src");
            img.hidden = true;
            empty.hidden = false;
        }
        remove.hidden = !src || state.example;
        $(`${prefix}-zone`).classList.toggle("has-image", Boolean(src));
        $(`${prefix}-zone`).classList.toggle("is-url-only", prefix === "garment" && Boolean(state.garmentUrlOnly) && !state.garment);
    }

    const shopNote = $("shop-note");
    if (state.garmentFromShop || state.example) {
        shopNote.hidden = false;
        shopNote.textContent = state.example
            ? "Sample pictures and a real preview from the live model, clearly labelled as an example."
            : "The garment was sent from a shop tab. Check the picture before you try it on.";
    } else {
        shopNote.hidden = true;
        shopNote.textContent = "";
    }

    const ready = connected && state.person && state.garment && !state.busy && !state.example;
    $("try-button").disabled = !ready;
    $("try-button").textContent = state.busy ? "Trying it on…" : "Try it on";
    $("example-button").disabled = state.busy;
    $("example-button").textContent = state.example
        ? "Example loaded"
        : "See a recorded example";
    $("reset-button").hidden = !(
        state.person ||
        state.garment ||
        state.garmentUrlOnly ||
        state.item ||
        state.note ||
        state.example
    );
    $("reset-button").disabled = state.busy;

    const status = $("status");
    status.classList.remove("is-error");
    if (state.busy) {
        status.textContent = "Sending your photos to Pollinations…";
    } else if (state.error) {
        status.classList.add("is-error");
        status.textContent = state.error;
    } else if (state.example) {
        status.textContent =
            "Recorded example from the live model. Add your own photos to try it on with your own balance.";
    } else if (!connected) {
        status.textContent =
            "Connect with Pollinations above to try it on. Your own Pollen balance pays.";
    } else if (!state.person || !state.garment) {
        status.textContent = "Add your photo and the garment, then press Try it on.";
    } else {
        status.textContent = "Ready. Press Try it on.";
    }

    const hasResult = Boolean(state.result);
    $("result-empty").hidden = hasResult;
    $("result-body").hidden = !hasResult;
    $("example-tag").hidden = !state.example;

    if (hasResult) {
        const before = state.example ? EXAMPLE.person : state.person ? state.person.url : "";
        const after = state.result.src;
        $("result-before").src = before || after;
        $("result-after").src = after;
        $("save-link").href = after;
        $("save-link").download = saveName(after);
        $("again-button").disabled = state.busy || state.example || !connected;
        $("again-button").hidden = state.example;
        $("start-over").disabled = state.busy;
        $("prompt-text").textContent = state.example
            ? EXAMPLE.prompt
            : state.result.prompt || "";
        if (state.example) {
            $("result-model").textContent =
                "Recorded with microsoft/mai-image-2.7-flash (quest-credit model). The app uses the same model, paid from your own Pollen balance.";
        } else {
            $("result-model").textContent =
                "Model: microsoft/mai-image-2.7-flash · paid from your own Pollen balance through Pollinations Connect.";
        }
    }
}

// ---------- events ----------

function wireZone(kind) {
    const zone = $(`${kind}-zone`);
    const input = $(`${kind}-input`);
    zone.addEventListener("click", (event) => {
        if (event.target.closest(".remove")) return;
        if (state.busy) return;
        lastTarget = kind;
        input.click();
    });
    zone.addEventListener("keydown", (event) => {
        if (event.target.closest(".remove")) return;
        if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            if (state.busy) return;
            lastTarget = kind;
            input.click();
        }
    });
    zone.addEventListener("dragover", (event) => {
        event.preventDefault();
        zone.classList.add("is-over");
    });
    zone.addEventListener("dragleave", () => zone.classList.remove("is-over"));
    zone.addEventListener("drop", async (event) => {
        event.preventDefault();
        zone.classList.remove("is-over");
        if (state.busy) return;
        const file = event.dataTransfer && event.dataTransfer.files && event.dataTransfer.files[0];
        if (file) await assignImage(kind, file);
    });
    input.addEventListener("change", async () => {
        const file = input.files && input.files[0];
        if (file) await assignImage(kind, file);
        input.value = "";
    });
}

wireZone("photo");
wireZone("garment");

$("photo-remove").addEventListener("click", () => {
    if (state.busy) return;
    revoke(state.person);
    state.person = null;
    state.example = false;
    clearResult();
    state.error = "";
    render();
});
$("garment-remove").addEventListener("click", () => {
    if (state.busy) return;
    revoke(state.garment);
    state.garment = null;
    state.garmentUrlOnly = "";
    state.garmentFromShop = false;
    state.example = false;
    clearResult();
    state.error = "";
    render();
});

$("item").addEventListener("input", () => {
    state.item = clampText($("item").value, 100);
    syncKindFromItem();
});
$("kind").addEventListener("change", () => {
    state.kindTouched = true;
    state.kind = $("kind").value;
});
$("note").addEventListener("input", () => {
    state.note = clampText($("note").value, 100);
});
for (const input of document.querySelectorAll('input[name="setting"]')) {
    input.addEventListener("change", () => {
        if (input.checked) state.setting = input.value;
    });
}

$("try-button").addEventListener("click", tryOn);
$("again-button").addEventListener("click", tryOn);
$("example-button").addEventListener("click", () => startExample());
$("reset-button").addEventListener("click", startOver);
$("start-over").addEventListener("click", startOver);

document.addEventListener("paste", async (event) => {
    if (state.busy) return;
    const items = [...((event.clipboardData && event.clipboardData.items) || [])];
    const imageItem = items.find((entry) => String(entry.type).startsWith("image/"));
    if (imageItem) {
        event.preventDefault();
        const file = imageItem.getAsFile();
        const target =
            lastTarget === "photo" || (!state.person && state.garment) ? "photo" : "garment";
        await assignImage(target, file);
        return;
    }
    const text = clampText(
        (event.clipboardData && event.clipboardData.getData("text/plain")) || "",
        2000,
    );
    if (/^https?:\/\/\S+\.(?:jpe?g|png|webp|gif|avif)(?:\?\S*)?$/i.test(text) && !state.garment) {
        event.preventDefault();
        await loadGarmentFromUrl(text);
    }
});

// ---------- start ----------

const params = new URLSearchParams(location.search);
const handoff = readHandoff(location.search);
if (handoff.title) {
    state.item = clampText(handoff.title, 100);
    $("item").value = state.item;
    syncKindFromItem();
}
if (handoff.garment) {
    state.garmentFromShop = true;
    loadGarmentFromUrl(handoff.garment);
} else if (params.has("example")) {
    startExample(false);
}

render();
setInterval(() => {
    const connected = Boolean(key());
    if (connected !== lastConnected) render();
}, 800);
