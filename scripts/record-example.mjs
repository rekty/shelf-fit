// Records example.js and example/result.* from the live model.
// Dev script only: the app never calls it.
//
// Usage:
//   node scripts/record-example.mjs
//
// It reads the Pollinations key from POLLINATIONS_API_KEY, or from
// ~/.pollinations/credentials.json (the file the polli CLI writes).
// The key is never printed and never written into the repository.
// The two input pictures (example/person.jpg and example/garment.jpg) must
// exist before you run this script.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
    API_URL,
    MODEL,
    buildPrompt,
    clampText,
    imageDataUrl,
} from "../fit.js";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const EXAMPLE_DIR = join(ROOT, "example");

async function readKey() {
    if (process.env.POLLINATIONS_API_KEY) return process.env.POLLINATIONS_API_KEY.trim();
    const file = join(homedir(), ".pollinations", "credentials.json");
    const data = JSON.parse(await readFile(file, "utf8"));
    const key = String(data.apiKey || "").trim();
    if (!key) throw new Error("No Pollinations key found.");
    return key;
}

const ITEM = "Olive green oversized knit sweater";
const KIND = "top";
const NOTE = "";
const SETTING = "keep";

const key = await readKey();
const prompt = buildPrompt({ item: ITEM, kind: KIND, note: NOTE, setting: SETTING });

const form = new FormData();
form.append("model", MODEL);
form.append("prompt", prompt);
form.append("response_format", "b64_json");
form.append("seed", "20261227");
for (const file of ["example/person.jpg", "example/garment.jpg"]) {
    const bytes = await readFile(join(ROOT, file));
    form.append("image", new Blob([bytes], { type: "image/jpeg" }), file.split("/").pop());
}

console.log(`calling ${MODEL} with 2 reference images…`);
const response = await fetch(API_URL, {
    method: "POST",
    headers: { authorization: `Bearer ${key}` },
    body: form,
});
const text = await response.text();
let json = null;
try {
    json = JSON.parse(text);
} catch {
    // handled below
}
if (!response.ok) {
    throw new Error(`HTTP ${response.status}: ${text.slice(0, 400)}`);
}
const first = json?.data?.[0];
if (!first?.b64_json) throw new Error("The response had no b64_json image.");
const dataUrl = imageDataUrl(first.b64_json, first.media_type);
const [meta, b64] = dataUrl.split(",");
const ext = meta.includes("jpeg") ? "jpg" : meta.includes("webp") ? "webp" : "png";
const resultFile = `result.${ext}`;
const bytes = Buffer.from(b64, "base64");
await mkdir(EXAMPLE_DIR, { recursive: true });
await writeFile(join(EXAMPLE_DIR, resultFile), bytes);
console.log(`wrote example/${resultFile} (${Math.round(bytes.length / 1024)} KB)`);

const body = `// Example recorded from the live ${MODEL} model by scripts/record-example.mjs.
// The two input pictures are synthetic sample photos; the result is a real
// model reply for the prompt below. The app shows it clearly as an example.
export const EXAMPLE = ${JSON.stringify(
    {
        model: MODEL,
        item: ITEM,
        kind: KIND,
        note: clampText(NOTE, 120),
        setting: SETTING,
        prompt,
        person: "example/person.jpg",
        garment: "example/garment.jpg",
        result: `example/${resultFile}`,
        recorded: new Date().toISOString().slice(0, 10),
    },
    null,
    4,
)};
`;
await writeFile(join(ROOT, "example.js"), body);
console.log("wrote example.js");
