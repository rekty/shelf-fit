[![Made with pollinations.ai](https://raw.githubusercontent.com/pollinations/pollinations/main/packages/ui/src/brand/badge-made-with.svg)](https://pollinations.ai/?ref=badge)

# Shelf Fit

Try it on before you buy. Shelf Fit is a browser extension plus a fitting room page. In any shop tab, right-click a product photo and choose **Try this on with Shelf Fit**. The fitting room opens with that product, you add one photo of yourself, and a Pollinations image model shows the item on you side by side with your photo.

Built for [Pollinations quest #23943](https://github.com/pollinations/pollinations/issues/23943).

## Live

- Fitting room: https://rekty.github.io/shelf-fit/
- Extension: load the `extension/` folder as an unpacked extension in Chrome, Edge or Brave.

## The extension

1. Open `chrome://extensions` and turn on **Developer mode**.
2. Press **Load unpacked** and choose the `extension/` folder of this repository.
3. On a shop page, right-click a product photo and choose **Try this on with Shelf Fit**. Or click the toolbar button to preview the product image the extension found on the page, and press **Open fitting room with this item**.

The extension uses three permissions: `contextMenus` for the right-click command, `activeTab` to read the page when you click the toolbar button, and `scripting` to run the product lookup in that tab. It reads a **Product** entry from JSON-LD first, then `og:image`, then the largest image on the page. It sends the image URL and the page title to the fitting room in the link.

If a shop blocks direct image access, the fitting room says so. Right-click the product photo, choose **Copy image**, then press **Ctrl+V** in the fitting room. Pasting an image URL also works.

## The fitting room

- **Two pictures:** your photo (Picture 1) and the garment (Picture 2). Add each by click, drag and drop, or paste. The extension fills the garment for you.
- **Optional details:** item name, garment type (guessed from the name), a fit note such as "tuck it in", and a setting: keep your background, a clean studio, or a city street.
- **Try it on:** sends both pictures and a prompt to `POST https://gen.pollinations.ai/v1/images/edits` with `microsoft/mai-image-2.7-flash`. The model is a quest-credit model (`paid_only: false`) and accepts up to five reference pictures. The prompt is built in code by `buildPrompt()` in `fit.js`, and the page shows the exact prompt under "What we sent to the model".
- **Before and after:** the result appears next to your photo. **Try again** asks for a variation with a new seed. **Save image** downloads the preview.
- **Images stay small and clean:** the browser resizes each picture to at most 1024 px and re-encodes it as a new JPEG. This cuts request size and removes hidden metadata such as GPS location.
- **Sign-in and payment:** visitors sign in with the [Pollinations Pay](https://github.com/pollinations/pollinations/blob/main/BRING_YOUR_OWN_POLLEN.md) drop-in (`@pollinations/ui` `connect.js`, `<polli-connect models="image">`) and spend their own Pollen balance. The app never asks for or stores an API key, and there is no App Key.
- **No storage:** pictures, the prompt and the result live in page memory only. Reload or **Start over** clears them. Nothing is sent anywhere except Pollinations.
- **Recorded example:** "See a recorded example" shows two sample pictures and a real preview recorded from the live model with `scripts/record-example.mjs`. It is labelled as an example and costs nothing.
- **Errors:** a 400, 401, 402, 403, 413, 429 or 5xx reply becomes a short message that says what to do next.

## Tests

```bash
node --test
```

Covers `fit.js` (prompt building, garment type guess, request body, response parsing, handoff parsing, error messages) and `extension/studio-url.js` (the link the extension opens).

## Run locally

Static files. No build step. Serve the repository root:

```bash
python3 -m http.server 8080
```

Then open `http://localhost:8080` and connect with Pollinations. Add `?example` to the URL to open the recorded example.

## Files

```
index.html                 fitting room page
app.js                     page flow, image resize, Pollinations call
fit.js                     pure helpers: prompt, kind guess, request, errors
example.js                 recorded example from the live model
style.css                  responsive visual design
example/                   sample pictures and the recorded preview
scripts/record-example.mjs records example.js with the live model (dev only)
scripts/make-icons.py      draws the extension icons
test/                      node:test checks for fit.js and studio-url.js
extension/manifest.json    Manifest V3 extension
extension/background.js    right-click commands
extension/popup.html/.js   "open fitting room with this item" popup
extension/studio-url.js    studio link builder
extension/icons/           toolbar icons
```
