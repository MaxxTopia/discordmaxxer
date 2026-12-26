/*
 * Discordmaxxer - safe attachment image context menu
 * Copyright (c) 2026 Diggy
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Discord's desktop image context-menu route has regressed more than once in
 * the overlay. Keep this handler narrow and always available: it only claims
 * a real Discord attachment image, and leaves ordinary message menus alone.
 */

import { copyToClipboard } from "@utils/clipboard";
import { Devs } from "@utils/constants";
import { createAndAppendStyle } from "@utils/css";
import definePlugin from "@utils/types";
import { saveFile } from "@utils/web";
import { ContextMenuApi, Menu, React } from "@webpack/common";

import { Toasts } from "../_dm-shared/compat";

const DISCORD_CDN_HOSTS = new Set([
    "cdn.discordapp.com",
    "media.discordapp.net",
    "images-ext-1.discordapp.net"
]);

type ImageMenuActions = {
    copyImage(url: string): Promise<void>;
    saveImage(url: string): Promise<void>;
};

let imageContextMenuHandler: ((event: MouseEvent) => void) | null = null;
let mediaViewerObserver: MutationObserver | null = null;
let mediaViewerRefreshTimer: number | null = null;
let mediaViewerStyle: HTMLStyleElement | null = null;
let mediaViewerRefreshScheduled = false;

const MEDIA_VIEWER_SELECTOR = [
    '[role="dialog"]',
    '[class*="mediaViewer" i]',
    '[class*="imageModal" i]'
].join(",");
const MEDIA_VIEWER_OVERLAY_CLASS = "dm-image-viewer-load-state";

const MEDIA_VIEWER_CSS = `
    .${MEDIA_VIEWER_OVERLAY_CLASS} {
        position: fixed;
        inset: 0;
        z-index: 10;
        display: grid;
        place-items: center;
        gap: 10px;
        pointer-events: none;
        color: #f7f4ff;
        background: radial-gradient(circle at center, rgba(16, 10, 30, 0.16), rgba(4, 5, 10, 0.18));
        opacity: 1;
        transition: opacity 120ms ease, visibility 120ms ease;
    }
    .${MEDIA_VIEWER_OVERLAY_CLASS}[data-state="ready"] {
        opacity: 0;
        visibility: hidden;
    }
    .${MEDIA_VIEWER_OVERLAY_CLASS}[data-state="error"] {
        background: radial-gradient(circle at center, rgba(40, 12, 50, 0.3), rgba(4, 5, 10, 0.34));
    }
    .${MEDIA_VIEWER_OVERLAY_CLASS} .dm-image-viewer-load-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 9px;
        min-width: 150px;
        padding: 16px 20px;
        border: 1px solid rgba(226, 91, 255, 0.34);
        border-radius: 14px;
        background: rgba(17, 10, 32, 0.86);
        box-shadow: 0 14px 40px rgba(0, 0, 0, 0.38), 0 0 28px rgba(226, 91, 255, 0.12);
        font: 600 13px/1.25 -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        text-align: center;
    }
    .${MEDIA_VIEWER_OVERLAY_CLASS} .dm-image-viewer-spinner {
        width: 28px;
        height: 28px;
        border: 3px solid rgba(255, 255, 255, 0.2);
        border-top-color: #e25bff;
        border-right-color: #6d7cff;
        border-radius: 50%;
        animation: dm-image-viewer-spin 700ms linear infinite;
    }
    .${MEDIA_VIEWER_OVERLAY_CLASS}[data-state="error"] .dm-image-viewer-spinner {
        display: none;
    }
    @keyframes dm-image-viewer-spin {
        to { transform: rotate(360deg); }
    }
`;

// Discord can dispatch events from a different DOM realm, especially from
// the fullscreen media viewer. Cross-realm instanceof checks are unreliable.
function domElementFromTarget(target: EventTarget | null): Element | null {
    if (!target || typeof target !== "object") return null;
    return (target as { nodeType?: unknown }).nodeType === 1 ? target as Element : null;
}

function isImageElement(value: Element | null): value is HTMLImageElement {
    return value?.tagName?.toLowerCase() === "img";
}

function mediaElementIsReady(element: HTMLImageElement | HTMLVideoElement) {
    const rect = element.getBoundingClientRect();
    if (rect.width <= 1 || rect.height <= 1) return false;

    if (element instanceof HTMLImageElement) {
        return element.complete && element.naturalWidth > 0;
    }

    return element.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA;
}

function mediaElementFailed(element: HTMLImageElement | HTMLVideoElement) {
    if (element instanceof HTMLImageElement) {
        return element.complete && element.naturalWidth === 0 && Boolean(element.currentSrc || element.src);
    }

    return Boolean(element.error);
}

function isMediaViewerRoot(element: Element) {
    if (!(element instanceof HTMLElement)) return false;
    if (element.matches('[class*="mediaViewer" i], [class*="imageModal" i]')) return true;

    // Keep generic dialogs untouched. Profile popouts and settings dialogs can
    // also contain images, but Discord's native viewer is explicitly labeled.
    const label = `${element.getAttribute("aria-label") ?? ""} ${element.textContent?.slice(0, 160) ?? ""}`;
    if (/media viewer|image viewer/i.test(label) && Boolean(element.querySelector("img, video"))) return true;

    // Some Discord builds expose only a generic dialog role while the viewer
    // is entering. A close control plus a real media node is specific enough
    // to distinguish it from profile popouts and settings surfaces.
    const hasMedia = Boolean(element.querySelector("img, video"));
    const hasCloseControl = Array.from(element.querySelectorAll("button, [role='button']"))
        .some(control => /close/i.test(`${control.getAttribute("aria-label") ?? ""} ${control.textContent ?? ""}`));
    return hasMedia && hasCloseControl;
}

function ensureMediaViewerOverlay(root: HTMLElement) {
    let overlay = root.querySelector<HTMLElement>(`.${MEDIA_VIEWER_OVERLAY_CLASS}`);
    if (overlay) return overlay;

    overlay = document.createElement("div");
    overlay.className = MEDIA_VIEWER_OVERLAY_CLASS;
    overlay.setAttribute("role", "status");
    overlay.setAttribute("aria-live", "polite");
    overlay.innerHTML = `
        <div class="dm-image-viewer-load-card">
            <span class="dm-image-viewer-spinner" aria-hidden="true"></span>
            <span class="dm-image-viewer-load-label">Loading image...</span>
        </div>
    `;
    root.appendChild(overlay);
    return overlay;
}

function refreshMediaViewerState() {
    mediaViewerRefreshScheduled = false;
    const roots = Array.from(document.querySelectorAll<HTMLElement>(MEDIA_VIEWER_SELECTOR)).filter(isMediaViewerRoot);

    for (const root of roots) {
        const media = Array.from(root.querySelectorAll<HTMLImageElement | HTMLVideoElement>("img, video"));
        if (media.length === 0) continue;

        const ready = media.some(mediaElementIsReady);
        const failed = !ready && media.every(mediaElementFailed);
        const state = failed ? "error" : ready ? "ready" : "loading";
        const overlay = ensureMediaViewerOverlay(root);
        overlay.dataset.state = state;

        const label = overlay.querySelector<HTMLElement>(".dm-image-viewer-load-label");
        if (label) label.textContent = failed ? "Image could not be loaded" : "Loading image...";
    }
}

function scheduleMediaViewerRefresh() {
    if (mediaViewerRefreshScheduled) return;
    mediaViewerRefreshScheduled = true;
    requestAnimationFrame(refreshMediaViewerState);
}

function startMediaViewerLoadingState() {
    mediaViewerStyle?.remove();
    mediaViewerStyle = createAndAppendStyle(MEDIA_VIEWER_CSS);
    mediaViewerObserver?.disconnect();
    mediaViewerObserver = new MutationObserver(scheduleMediaViewerRefresh);
    mediaViewerObserver.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["src", "poster", "aria-label"]
    });
    mediaViewerRefreshTimer = window.setInterval(scheduleMediaViewerRefresh, 250);
    scheduleMediaViewerRefresh();
}

function stopMediaViewerLoadingState() {
    mediaViewerObserver?.disconnect();
    mediaViewerObserver = null;
    if (mediaViewerRefreshTimer !== null) window.clearInterval(mediaViewerRefreshTimer);
    mediaViewerRefreshTimer = null;
    mediaViewerRefreshScheduled = false;
    document.querySelectorAll(`.${MEDIA_VIEWER_OVERLAY_CLASS}`).forEach(node => node.remove());
    mediaViewerStyle?.remove();
    mediaViewerStyle = null;
}

function imageFromTarget(target: EventTarget | null): HTMLImageElement | null {
    const element = domElementFromTarget(target);
    if (!element) return null;
    if (isImageElement(element)) return element;

    const ancestorImage = element.closest("img");
    if (isImageElement(ancestorImage)) return ancestorImage;

    // Attachment previews can put an invisible original-link anchor over the
    // placeholder image. Resolve the image from the same Discord wrapper.
    const wrapper = element.closest<HTMLElement>("[class*='imageWrapper' i]");
    const wrapperImage = wrapper?.querySelector("img");
    if (isImageElement(wrapperImage)) return wrapperImage;

    // The fullscreen viewer may deliver the event to a media container.
    const descendants = element.querySelectorAll("img");
    return descendants.length === 1 && isImageElement(descendants[0])
        ? descendants[0] as HTMLImageElement
        : null;
}

function isDiscordAttachmentUrl(value: string): string | null {
    try {
        const url = new URL(value, location.href);
        const host = url.hostname.toLowerCase();
        const path = url.pathname.toLowerCase();
        const allowedHost = DISCORD_CDN_HOSTS.has(host)
            || host.endsWith(".discordapp.com")
            || host.endsWith(".discordapp.net");
        const attachmentPath = path.includes("/attachments/") || path.includes("/ephemeral-attachments/");
        return allowedHost && attachmentPath ? url.toString() : null;
    } catch {
        return null;
    }
}

function attachmentUrlFromTarget(target: EventTarget | null): string | null {
    const element = domElementFromTarget(target);
    const image = imageFromTarget(target);
    if (!element && !image) return null;

    // Lazy previews use a data URL while the sibling original-link anchor
    // already has the real CDN URL. Prefer that link over the placeholder.
    const wrapper = image?.closest<HTMLElement>("[class*='imageWrapper' i]")
        ?? element?.closest<HTMLElement>("[class*='imageWrapper' i]");
    const originalLink = wrapper?.querySelector<HTMLAnchorElement>("a[data-role='img'][href]")
        ?? image?.closest<HTMLAnchorElement>("a[data-role='img'][href]")
        ?? element?.closest<HTMLAnchorElement>("a[data-role='img'][href]");

    const candidates = [
        image?.currentSrc,
        image?.src,
        image?.getAttribute("data-src"),
        image?.getAttribute("data-original"),
        image?.getAttribute("data-original-src"),
        image?.getAttribute("data-media-src"),
        originalLink?.href
    ];

    for (const candidate of candidates) {
        if (!candidate) continue;
        const url = isDiscordAttachmentUrl(candidate);
        if (url) return url;
    }

    return null;
}

function imageFromContextPoint(event: MouseEvent): HTMLImageElement | null {
    if (!Number.isFinite(event.clientX) || !Number.isFinite(event.clientY)) return null;

    // The Vencord image zoom surface intentionally uses pointer-events:none on
    // its full-screen <img>. Discord can also leave an opacity:0 carousel layer
    // above it. In that state event.target is the overlay, even though the
    // visible image is still the attachment the user right-clicked.
    const candidates = Array.from(document.querySelectorAll<HTMLImageElement>("img"))
        .filter(image => {
            const rect = image.getBoundingClientRect();
            const style = getComputedStyle(image);
            if (rect.width <= 1 || rect.height <= 1) return false;
            if (style.display === "none" || style.visibility === "hidden" || style.opacity === "0") return false;
            if (event.clientX < rect.left || event.clientX > rect.right) return false;
            if (event.clientY < rect.top || event.clientY > rect.bottom) return false;

            return [image.currentSrc, image.src, image.getAttribute("data-src")]
                .some(candidate => Boolean(candidate && isDiscordAttachmentUrl(candidate)));
        });

    return candidates.find(image => /vc-imgzoom-image/i.test(image.className)) ?? candidates[0] ?? null;
}

function attachmentUrlFromContextEvent(event: MouseEvent): string | null {
    const directUrl = attachmentUrlFromTarget(event.target);
    if (directUrl) return directUrl;

    const pointImage = imageFromContextPoint(event);
    return pointImage ? attachmentUrlFromTarget(pointImage) : null;
}

function imageMenu(url: string, actions: ImageMenuActions) {
    const MenuComponent = (Menu as any)?.Menu;
    const MenuItem = (Menu as any)?.MenuItem;
    if (!MenuComponent || !MenuItem) throw new Error("Discord image menu components are unavailable");

    return React.createElement(
        MenuComponent,
        {
            navId: "dm-image-context-safe",
            onClose: ContextMenuApi.closeContextMenu,
            "aria-label": "Image actions"
        },
        React.createElement(MenuItem, {
            id: "dm-copy-image",
            label: "Copy Image",
            action: () => void actions.copyImage(url)
        }),
        React.createElement(MenuItem, {
            id: "dm-copy-image-link",
            label: "Copy Image Link",
            action: () => void copyToClipboard(url)
        }),
        React.createElement(MenuItem, {
            id: "dm-save-image",
            label: "Save Image As...",
            action: () => void actions.saveImage(url)
        })
    );
}

async function normalizeImageToPng(imageData: Blob): Promise<Blob> {
    // Discord's CDN can return a browser-decodable image with an inaccurate or
    // non-PNG MIME header. Electron's nativeImage decoder is stricter. Decode
    // through Chromium first, then hand the main process a deterministic PNG.
    const bitmap = await createImageBitmap(imageData);
    try {
        const canvas = document.createElement("canvas");
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Canvas context unavailable");
        context.drawImage(bitmap, 0, 0);
        return await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob(data => data ? resolve(data) : reject(new Error("PNG conversion failed")), "image/png");
        });
    } finally {
        bitmap.close();
    }
}

async function copyImage(url: string) {
    // Fetch and normalize in the renderer first. This keeps the path reliable
    // when the user tabs away immediately after clicking Copy Image and avoids
    // asking Electron's stricter native decoder to interpret WebP/AVIF or a
    // mislabeled CDN response.
    const nativeClipboards = [
        (globalThis as any).VesktopNative?.clipboard,
        (globalThis as any).DiscordNative?.clipboard
    ];
    let nativeClipboardError: unknown;
    let imageData: Blob;
    try {
        const response = await fetch(url, { cache: "no-store" });
        if (!response.ok) throw new Error(`Image request failed (${response.status})`);
        const downloadedImage = await response.blob();
        if (!downloadedImage || downloadedImage.size === 0) throw new Error("Image response was empty");
        imageData = await normalizeImageToPng(downloadedImage);
    } catch (rendererError) {
        // Keep a compatibility fallback for environments where the renderer
        // cannot fetch a CDN attachment because of a transient/CORS failure.
        // It is deliberately last: the normalized PNG path is the reliable
        // path for Discord's modern image formats.
        for (const nativeClipboard of nativeClipboards) {
            if (typeof nativeClipboard?.copyImage !== "function") continue;
            try {
                await nativeClipboard.copyImage(url);
                return;
            } catch (error) {
                nativeClipboardError = error;
                console.warn("[Discordmaxxer] Native URL image clipboard bridge failed", error);
            }
        }
        throw rendererError instanceof Error
            ? rendererError
            : nativeClipboardError instanceof Error
              ? nativeClipboardError
              : new Error("Image normalization failed");
    }

    // Prefer Discord/Vesktop's native bridge so the result is a real image
    // on the OS clipboard, not merely a copied URL.
    for (const nativeClipboard of nativeClipboards) {
        if (typeof nativeClipboard?.copyImage !== "function") continue;
        try {
            await nativeClipboard.copyImage(new Uint8Array(await imageData.arrayBuffer()), url);
            return;
        } catch (error) {
            // A stale preload bridge should not make Copy Image silently turn
            // into Copy Image Link. Try the browser image clipboard next.
            nativeClipboardError = error;
            console.warn("[Discordmaxxer] Native image clipboard bridge failed", error);
        }
    }

    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
        await navigator.clipboard.write([new ClipboardItem({ "image/png": imageData })]);
        return;
    }

    throw nativeClipboardError instanceof Error
        ? nativeClipboardError
        : new Error("No image clipboard bridge is available");
}

async function saveImage(url: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Image request failed (${response.status})`);
    const data = await response.blob();
    const name = new URL(url).pathname.split("/").pop() || "discord-image";
    saveFile(new File([data], name, { type: data.type }));
}

export default definePlugin({
    name: "DMImageContext",
    description: "Restores a safe native-style Copy Image menu for Discord attachments without replacing message menus.",
    tags: ["Utility"],
    authors: [Devs.Ven],
    hidden: true,
    required: true,

    start() {
        if (imageContextMenuHandler) {
            window.removeEventListener("contextmenu", imageContextMenuHandler, true);
        }

        const actions: ImageMenuActions = {
            copyImage: async url => {
                try {
                    await copyImage(url);
                } catch (error) {
                    console.error("[Discordmaxxer] Copy Image failed; no image was copied", error);
                    Toasts.show({
                        message: "Could not copy the image to the clipboard",
                        id: Toasts.genId(),
                        type: Toasts.Type.FAILURE
                    });
                }
            },
            saveImage: async url => {
                try {
                    await saveImage(url);
                } catch (error) {
                    console.error("[Discordmaxxer] Save Image failed", error);
                }
            }
        };

        imageContextMenuHandler = event => {
            const url = attachmentUrlFromContextEvent(event);
            if (!url) return;

            // Capture before Discord's own window handler. This event is only
            // claimed for attachment images; message replies and reactions
            // continue through Discord's native route unchanged.
            event.preventDefault();
            event.stopImmediatePropagation();
            try {
                ContextMenuApi.openContextMenu(event as any, () => imageMenu(url, actions));
            } catch (error) {
                console.error("[Discordmaxxer] safe image menu failed to open", error);
            }
        };

        window.addEventListener("contextmenu", imageContextMenuHandler, true);
        startMediaViewerLoadingState();
    },

    stop() {
        if (imageContextMenuHandler) {
            window.removeEventListener("contextmenu", imageContextMenuHandler, true);
        }
        imageContextMenuHandler = null;
        stopMediaViewerLoadingState();
    }
});
