/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2023 Vendicated and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { BrowserWindow, ipcMain, screen } from "electron";
import { join } from "path";
import { SplashProps } from "shared/browserWinProperties";

import { Settings } from "./settings";
import { loadView } from "./vesktopStatic";

let splash: BrowserWindow | undefined;
let recoveryWindow: BrowserWindow | undefined;

type StartupRecoveryHandlers = {
    retry: () => void;
    restart: () => void;
    openLog: () => void;
};

let recoveryHandlers: StartupRecoveryHandlers | undefined;
let recoveryIpcRegistered = false;

export function registerStartupRecoveryHandlers(handlers: StartupRecoveryHandlers) {
    recoveryHandlers = handlers;

    if (recoveryIpcRegistered) return;
    recoveryIpcRegistered = true;

    ipcMain.on("startup-recovery-retry", () => recoveryHandlers?.retry());
    ipcMain.on("startup-recovery-restart", () => recoveryHandlers?.restart());
    ipcMain.on("startup-recovery-open-log", () => recoveryHandlers?.openLog());
}

export function createSplashWindow(startMinimized = false) {
    splash = new BrowserWindow({
        ...SplashProps,
        // The splash is resized to the full work area below. Keep the native
        // surface opaque from its first frame so Windows cannot reveal the
        // desktop or a previous Discord frame while splash.html is painting.
        // The branded HTML still owns the visible gradient and centered card.
        transparent: false,
        backgroundColor: "#101018",
        show: !startMinimized,
        webPreferences: {
            preload: join(__dirname, "splashPreload.js")
        }
    });

    loadView(splash, "splash.html");

    // Keep Discord's renderer and the desktop out of sight from the first
    // frame. The old 300x350 window was enough for the original hidden-main
    // startup path, but once the renderer is intentionally revealed for
    // responsiveness it lets Discord's own loading shell bleed around it.
    // The splash view keeps its compact branded card centered inside this
    // opaque startup cover.
    if (!startMinimized) {
        const bounds = screen.getPrimaryDisplay().workArea;
        splash.setBounds(bounds, false);
        splash.setAlwaysOnTop(true, "floating");
        splash.showInactive();
        splash.moveTop();
    }

    const { splashBackground, splashColor, splashTheming, splashPixelated } = Settings.store;

    if (splashTheming !== false) {
        if (splashColor) {
            const semiTransparentSplashColor = splashColor.replace("rgb(", "rgba(").replace(")", ", 0.2)");

            splash.webContents.insertCSS(`body { --fg: ${splashColor} !important }`);
            splash.webContents.insertCSS(`body { --fg-semi-trans: ${semiTransparentSplashColor} !important }`);
        }

        if (splashBackground) {
            splash.webContents.insertCSS(`body { --bg: ${splashBackground} !important }`);
        }
    }

    if (splashPixelated) {
        splash.webContents.insertCSS(`img { image-rendering: pixelated; }`);
    }

    return splash;
}

/**
 * Keep the renderer visible for Chromium's startup scheduling without
 * exposing its intermediate Discord loading document to the user.
 */
export function coverStartupWindow(mainWindow?: BrowserWindow) {
    if (!splash || splash.isDestroyed()) return false;

    const display =
        mainWindow && !mainWindow.isDestroyed()
            ? screen.getDisplayMatching(mainWindow.getBounds())
            : screen.getPrimaryDisplay();

    try {
        if (mainWindow && !mainWindow.isDestroyed()) {
            // Parent the cover to the renderer window so a Windows z-order
            // change cannot put Discord above the branded startup surface.
            splash.setParentWindow(mainWindow);
        }

        splash.setBounds(display.workArea, false);
        splash.setAlwaysOnTop(true, "floating");
        splash.showInactive();
        splash.moveTop();
        return true;
    } catch (error) {
        console.warn("[splash] failed to keep startup cover above Discord:", error);
        return false;
    }
}

export function updateSplashMessage(message: string) {
    if (splash && !splash.isDestroyed()) splash.webContents.send("update-splash-message", message);
}

function createRecoveryWindow() {
    return new BrowserWindow({
        ...SplashProps,
        width: 760,
        height: 520,
        minWidth: 620,
        minHeight: 420,
        show: false,
        resizable: true,
        webPreferences: {
            preload: join(__dirname, "splashPreload.js")
        }
    });
}

export function showStartupRecovery(reason: string, diagnosticId: string, version: string) {
    const window = splash && !splash.isDestroyed() ? splash : (recoveryWindow ??= createRecoveryWindow());
    const params = new URLSearchParams({
        reason: reason.slice(0, 600),
        diagnostic: diagnosticId.slice(0, 120),
        version: version.slice(0, 40)
    });

    window.setSize(760, 520);
    window.center();
    window.show();
    window.focus();
    void loadView(window, "startup-recovery.html", params).catch(error => {
        console.error("[splash] failed to load startup recovery view:", error);
    });
}

export function closeStartupRecovery() {
    if (!recoveryWindow || recoveryWindow.isDestroyed()) {
        recoveryWindow = undefined;
        return;
    }

    recoveryWindow.destroy();
    recoveryWindow = undefined;
}
