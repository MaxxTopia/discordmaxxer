/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2023 Vendicated and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

if (process.platform === "linux") import("./venmic");

import { execFile } from "child_process";
import {
    app,
    BrowserWindow,
    clipboard,
    ClipboardItem,
    dialog,
    IpcMainInvokeEvent,
    nativeImage,
    RelaunchOptions,
    session,
    shell
} from "electron";
import { type FSWatcher, readFileSync, watch } from "fs";
import { readFile, stat } from "fs/promises";
import { enableHardwareAcceleration } from "main";
import { release } from "os";
import { join } from "path";

import { IpcEvents } from "../shared/IpcEvents";
import { setBadgeCount } from "./appBadge";
import { autoStart } from "./autoStart";
import { getChromeWindowOcclusionStatus, setChromeWindowOcclusionEnabled } from "./chromeWindowOcclusion";
import { mainWin } from "./mainWindow";
import { Settings, State } from "./settings";
import { handle, handleSync } from "./utils/ipcWrappers";
import { PopoutWindows } from "./utils/popout";
import { isDeckGameMode, showGamePage } from "./utils/steamOS";
import { isValidVencordInstall } from "./utils/vencordLoader";
import { VENCORD_FILES_DIR } from "./vencordFilesDir";

handleSync(IpcEvents.DEPRECATED_GET_VENCORD_PRELOAD_SCRIPT_PATH, () =>
    join(VENCORD_FILES_DIR, "vencordDesktopPreload.js")
);
handleSync(IpcEvents.GET_VENCORD_PRELOAD_SCRIPT, () =>
    readFileSync(join(VENCORD_FILES_DIR, "vencordDesktopPreload.js"), "utf-8")
);
handleSync(IpcEvents.GET_VENCORD_RENDERER_SCRIPT, () =>
    readFileSync(join(VENCORD_FILES_DIR, "vencordDesktopRenderer.js"), "utf-8")
);

const VESKTOP_RENDERER_JS_PATH = join(__dirname, "renderer.js");
const VESKTOP_RENDERER_CSS_PATH = join(__dirname, "renderer.css");
handleSync(IpcEvents.GET_VESKTOP_RENDERER_SCRIPT, () => readFileSync(VESKTOP_RENDERER_JS_PATH, "utf-8"));
handle(IpcEvents.GET_VESKTOP_RENDERER_CSS, () => readFile(VESKTOP_RENDERER_CSS_PATH, "utf-8"));

function watchRendererCssSafely() {
    let cssWatcher: FSWatcher;

    try {
        cssWatcher = watch(VESKTOP_RENDERER_CSS_PATH, { persistent: false }, () => {
            void readFile(VESKTOP_RENDERER_CSS_PATH, "utf-8")
                .then(css => {
                    if (!mainWin || mainWin.isDestroyed()) return;
                    mainWin.webContents.postMessage(IpcEvents.VESKTOP_RENDERER_CSS_UPDATE, css);
                })
                .catch(error => {
                    console.warn("[Discordmaxxer] Dev CSS hot reload skipped:", error);
                });
        });
    } catch (error) {
        console.warn("[Discordmaxxer] Dev CSS watcher could not start:", error);
        return;
    }

    // Windows can emit EPERM/ENOENT when a rebuild replaces the watched file.
    // Without this listener Node treats the watcher error as an uncaught main
    // process exception and Discordmaxxer crashes.
    cssWatcher.on("error", error => {
        console.warn("[Discordmaxxer] Dev CSS watcher disabled after an OS error:", error);
        try {
            cssWatcher.close();
        } catch {
            // The watcher may already have closed itself.
        }
    });
}

if (IS_DEV) {
    watchRendererCssSafely();
}

handleSync(IpcEvents.GET_SETTINGS, () => Settings.plain);
handleSync(IpcEvents.GET_VERSION, () => app.getVersion());
handleSync(IpcEvents.GET_ENABLE_HARDWARE_ACCELERATION, () => enableHardwareAcceleration);

handleSync(
    IpcEvents.SUPPORTS_WINDOWS_TRANSPARENCY,
    () => process.platform === "win32" && Number(release().split(".").pop()) >= 22621
);

handleSync(IpcEvents.AUTOSTART_ENABLED, () => autoStart.isEnabled());
handle(IpcEvents.ENABLE_AUTOSTART, autoStart.enable);
handle(IpcEvents.DISABLE_AUTOSTART, autoStart.disable);

handle(IpcEvents.SET_SETTINGS, (_, settings: typeof Settings.store, path?: string) => {
    Settings.setData(settings, path);
});

handle(IpcEvents.DM_CHROME_WINDOW_OCCLUSION_GET, getChromeWindowOcclusionStatus);
handle(IpcEvents.DM_CHROME_WINDOW_OCCLUSION_SET, (_, enabled: boolean) => setChromeWindowOcclusionEnabled(enabled));

handle(IpcEvents.RELAUNCH, async () => {
    const options: RelaunchOptions = {
        args: process.argv.slice(1).concat(["--relaunch"])
    };
    if (isDeckGameMode) {
        // We can't properly relaunch when running under gamescope, but we can at least navigate to our page in Steam.
        await showGamePage();
    } else if (app.isPackaged && process.env.APPIMAGE) {
        execFile(process.env.APPIMAGE, options.args);
    } else {
        app.relaunch(options);
    }
    app.exit();
});

handleSync(IpcEvents.IS_USING_CUSTOM_VENCORD_DIR, () => !!State.store.vencordDir);
handle(IpcEvents.SHOW_CUSTOM_VENCORD_DIR, async () => {
    const { vencordDir } = State.store;
    if (!vencordDir) return;

    const stats = await stat(vencordDir);
    if (!stats.isDirectory()) return;

    shell.openPath(vencordDir);
});

function getWindow(e: IpcMainInvokeEvent, key?: string) {
    return key ? PopoutWindows.get(key)! : (BrowserWindow.fromWebContents(e.sender) ?? mainWin);
}

handle(IpcEvents.FOCUS, () => {
    mainWin.show();
    mainWin.setSkipTaskbar(false);
});

handle(IpcEvents.CLOSE, (e, key?: string) => {
    getWindow(e, key).close();
});

handle(IpcEvents.MINIMIZE, (e, key?: string) => {
    getWindow(e, key).minimize();
});

handle(IpcEvents.MAXIMIZE, (e, key?: string) => {
    const win = getWindow(e, key);
    if (win.isMaximized()) {
        win.unmaximize();
    } else {
        win.maximize();
    }
});

handleSync(IpcEvents.SPELLCHECK_GET_AVAILABLE_LANGUAGES, e => {
    e.returnValue = session.defaultSession.availableSpellCheckerLanguages;
});

handle(IpcEvents.SPELLCHECK_REPLACE_MISSPELLING, (e, word: string) => {
    e.sender.replaceMisspelling(word);
});

handle(IpcEvents.SPELLCHECK_ADD_TO_DICTIONARY, (e, word: string) => {
    e.sender.session.addWordToSpellCheckerDictionary(word);
});

handle(IpcEvents.SELECT_VENCORD_DIR, async (_e, value?: null) => {
    if (value === null) {
        delete State.store.vencordDir;
        return "ok";
    }

    const res = await dialog.showOpenDialog(mainWin!, {
        properties: ["openDirectory"]
    });
    if (!res.filePaths.length) return "cancelled";

    const dir = res.filePaths[0];
    if (!isValidVencordInstall(dir)) return "invalid";

    State.store.vencordDir = dir;

    return "ok";
});

handle(IpcEvents.SET_BADGE_COUNT, (_, count: number) => setBadgeCount(count));

handle(IpcEvents.FLASH_FRAME, (_, flag: boolean) => {
    if (!mainWin || mainWin.isDestroyed() || (flag && mainWin.isFocused())) return;
    mainWin.flashFrame(flag);
});

const DISCORD_IMAGE_CDN_HOSTS = new Set(["cdn.discordapp.com", "media.discordapp.net", "images-ext-1.discordapp.net"]);

function validateDiscordAttachmentUrl(value: string): string {
    let url: URL;
    try {
        url = new URL(value);
    } catch {
        throw new Error("Clipboard image URL was invalid");
    }

    const host = url.hostname.toLowerCase();
    const path = url.pathname.toLowerCase();
    const allowedHost =
        DISCORD_IMAGE_CDN_HOSTS.has(host) || host.endsWith(".discordapp.com") || host.endsWith(".discordapp.net");
    const attachmentPath = path.includes("/attachments/") || path.includes("/ephemeral-attachments/");
    if (url.protocol !== "https:" || !allowedHost || !attachmentPath) {
        throw new Error("Clipboard image URL was not a Discord attachment");
    }

    return url.toString();
}

async function readClipboardImageBytes(payload: string | ArrayBuffer | Uint8Array): Promise<Uint8Array> {
    if (typeof payload === "string") {
        const source = validateDiscordAttachmentUrl(payload);
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 15_000);
        try {
            const response = await fetch(source, {
                cache: "no-store",
                redirect: "error",
                signal: controller.signal
            });
            if (!response.ok) throw new Error(`Image request failed (${response.status})`);
            return new Uint8Array(await response.arrayBuffer());
        } finally {
            clearTimeout(timer);
        }
    }

    return payload instanceof ArrayBuffer
        ? new Uint8Array(payload)
        : ArrayBuffer.isView(payload)
          ? new Uint8Array(payload.buffer, payload.byteOffset, payload.byteLength)
          : payload;
}

handle(IpcEvents.CLIPBOARD_COPY_IMAGE, async (_, payload: string | ArrayBuffer | Uint8Array) => {
    const bytes = await readClipboardImageBytes(payload);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength === 0) {
        throw new Error("Clipboard image data was empty");
    }

    const image = nativeImage.createFromBuffer(Buffer.from(bytes));
    if (image.isEmpty()) {
        throw new Error("Clipboard image data could not be decoded");
    }

    // Copy Image must be an image-only OS clipboard entry. Including the CDN
    // URL as text/HTML makes paste targets such as ChatGPT and Discord prefer
    // the text flavor and appear to copy nothing. "Copy Image Link" remains
    // the separate action for URL copying.
    // Electron 44+ removed the legacy writeImage helper. Write one explicit
    // image/png ClipboardItem so the OS clipboard contains the bitmap only,
    // with no CDN URL or text flavor for paste targets to prefer.
    const png = image.toPNG();
    const pngBuffer = new ArrayBuffer(png.byteLength);
    new Uint8Array(pngBuffer).set(png);
    await clipboard.write([
        new ClipboardItem({
            "image/png": new Blob([pngBuffer], { type: "image/png" })
        })
    ]);
});

function openDebugPage(page: string) {
    const win = new BrowserWindow({
        autoHideMenuBar: true
    });

    win.loadURL(page);
}

handle(IpcEvents.DEBUG_LAUNCH_GPU, () => openDebugPage("chrome://gpu"));
handle(IpcEvents.DEBUG_LAUNCH_WEBRTC_INTERNALS, () => openDebugPage("chrome://webrtc-internals"));
