// Adds the right-click commands. A click opens the Shelf Fit studio link
// with the image or page title in the query string.
import { STUDIO_URL, studioUrl } from "./studio-url.js";

const MENU_IMAGE = "shelf-fit-image";
const MENU_PAGE = "shelf-fit-page";

chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.removeAll(() => {
        chrome.contextMenus.create({
            id: MENU_IMAGE,
            title: "Try this on with Shelf Fit",
            contexts: ["image"],
        });
        chrome.contextMenus.create({
            id: MENU_PAGE,
            title: "Open Shelf Fit fitting room",
            contexts: ["page"],
        });
    });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
    const target =
        info.menuItemId === MENU_IMAGE && info.srcUrl
            ? studioUrl(STUDIO_URL, { garment: info.srcUrl, title: tab?.title || "" })
            : STUDIO_URL;
    chrome.tabs.create({ url: target });
});
