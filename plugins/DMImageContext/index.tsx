/*
 * Discordmaxxer - safe attachment image context menu
 * Copyright (c) 2026 Diggy
 * SPDX-License-Identifier: GPL-3.0-or-later
 *
 * Discord's desktop image context-menu route has regressed more than once in
 * the overlay. Keep this handler narrow and always available: it only claims
 * a real Discord attachment image, and leaves ordinary message menus alone.
 */

import { findGroupChildrenByChildId, NavContextMenuPatchCallback } from "@api/ContextMenu";
import { copyToClipboard } from "@utils/clipboard";
import { saveFile } from "@utils/web";
import definePlugin from "@utils/types";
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
let imageMenuActions: ImageMenuActions | null = null;

const MESSAGE_SURFACE_SELECTOR = [
    "[data-list-item-id^='chat-messages-']",
    "[id^='chat-messages-']",
    "[data-message-id]"
].join(",");

// Discord can dispatch events from a different DOM realm, especially from
// the fullscreen media viewer. Cross-realm instanceof checks are unreliable.
function domElementFromTarget(target: EventTarget | null): Element | null {
    if (!target || typeof target !== "object") return null;
    return (target as { nodeType?: unknown }).nodeType === 1 ? target as Element : null;
}

function imageFromTarget(target: EventTarget | null): HTMLImageElement | null {
    const element = domElementFromTarget(target);
    if (!element) return null;
    if (element.tagName.toLowerCase() === "img") return element as HTMLImageElement;

    const ancestorImage = element.closest("img");
    if (ancestorImage) return ancestorImage as HTMLImageElement;

    // Attachment previews can put an invisible original-link anchor over the
    // placeholder image. Resolve the image from the same Discord wrapper.
    const wrapper = element.closest<HTMLElement>("[class*='imageWrapper' i]");
    const wrapperImage = wrapper?.querySelector("img");
    if (wrapperImage) return wrapperImage as HTMLImageElement;

    // The fullscreen viewer may deliver the event to a media container.
    const descendants = element.querySelectorAll("img");
    return descendants.length === 1 ? descendants[0] as HTMLImageElement : null;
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

function isMessageSurfaceTarget(target: EventTarget | null): boolean {
    const element = domElementFromTarget(target);
    return !!element?.closest(MESSAGE_SURFACE_SELECTOR);
}

function attachmentUrlFromContextProps(props: any): string | null {
    const image = imageFromTarget(props?.target);
    const candidates = [
        props?.itemHref,
        props?.itemSrc,
        props?.src,
        image?.currentSrc,
        image?.src,
        ...(props?.message?.attachments?.length === 1
            ? [props.message.attachments[0].url, props.message.attachments[0].proxy_url]
            : [])
    ];

    for (const candidate of candidates) {
        if (typeof candidate !== "string") continue;
        const url = isDiscordAttachmentUrl(candidate);
        if (url) return url;
    }

    return null;
}

function imageMenuItems(url: string, actions: ImageMenuActions) {
    const MenuItem = (Menu as any)?.MenuItem;
    if (!MenuItem) return [];

    return [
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
    ];
}

function imageMenu(url: string, actions: ImageMenuActions) {
    const MenuComponent = (Menu as any)?.Menu;
    if (!MenuComponent || !(Menu as any)?.MenuItem) throw new Error("Discord image menu components are unavailable");

    return React.createElement(
        MenuComponent,
        {
            navId: "dm-image-context-safe",
            onClose: ContextMenuApi.closeContextMenu,
            "aria-label": "Image actions"
        },
        ...imageMenuItems(url, actions)
    );
}

async function normalizeImageToPng(imageData: Blob): Promise<Blob> {
    // Discord's CDN can return WebP/AVIF or a browser-decodable image with an
    // inaccurate MIME header. Chromium decodes it first, then we hand the
    // native bridge a deterministic image/png payload.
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
        // If renderer fetch fails, let the native bridge fetch the validated
        // attachment URL in the main process as a compatibility fallback.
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

    // Prefer the Electron bridge so the result is a real OS bitmap, not a URL
    // or a renderer-only clipboard flavor.
    for (const nativeClipboard of nativeClipboards) {
        if (typeof nativeClipboard?.copyImage !== "function") continue;
        try {
            await nativeClipboard.copyImage(new Uint8Array(await imageData.arrayBuffer()), url);
            return;
        } catch (error) {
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

const messageContextMenuPatch: NavContextMenuPatchCallback = (children, props) => {
    const actions = imageMenuActions;
    const url = attachmentUrlFromContextProps(props);
    if (!actions || !url) return;

    const group = findGroupChildrenByChildId(["copy-link", "copy-text"], children) ?? children;
    if (group.some(child => child?.props?.id === "dm-copy-image")) return;

    group.push(<Menu.MenuSeparator key="dm-image-context-separator" />, ...imageMenuItems(url, actions));
};

export default definePlugin({
    name: "DMImageContext",
    description: "Restores a safe native-style Copy Image menu for Discord attachments without replacing message menus.",
    authors: [{ name: "Diggy", id: 0n }],
    tags: ["Utility"],
    hidden: true,
    required: true,

    contextMenus: {
        // Keep Discord's full message menu authoritative for inline attachments
        // and add image actions into that menu instead of replacing it.
        message: messageContextMenuPatch
    },

    start() {
        if (imageContextMenuHandler) {
            window.removeEventListener("contextmenu", imageContextMenuHandler, true);
        }

        imageMenuActions = {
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
            // A message attachment must reach Discord's message route so its
            // normal actions (Reply, Edit, Delete, etc.) remain available.
            // The image-only route is reserved for the standalone/lightbox
            // viewer, which has no message context menu of its own.
            if (isMessageSurfaceTarget(event.target)) return;

            const url = attachmentUrlFromTarget(event.target);
            if (!url) return;

            // Capture before Discord's own window handler. This event is only
            // claimed for attachment images; message replies and reactions
            // continue through Discord's normal route unchanged.
            event.preventDefault();
            event.stopImmediatePropagation();
            try {
                ContextMenuApi.openContextMenu(event as any, () => imageMenu(url, imageMenuActions!));
            } catch (error) {
                console.error("[Discordmaxxer] safe image menu failed to open", error);
            }
        };

        window.addEventListener("contextmenu", imageContextMenuHandler, true);
    },

    stop() {
        if (imageContextMenuHandler) {
            window.removeEventListener("contextmenu", imageContextMenuHandler, true);
        }
        imageContextMenuHandler = null;
        imageMenuActions = null;
    }
});
