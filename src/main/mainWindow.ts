/*
 * Vesktop, a desktop app aiming to give you a snappier Discord Experience
 * Copyright (c) 2023 Vendicated and Vencord contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import {
    app,
    BrowserWindow,
    BrowserWindowConstructorOptions,
    ipcMain,
    Menu,
    MenuItemConstructorOptions,
    nativeImage,
    nativeTheme,
    Rectangle,
    screen,
    session,
    shell
} from "electron";
import { existsSync } from "fs";
import { join } from "path";
import { IpcCommands, IpcEvents } from "shared/IpcEvents";
import { STATIC_DIR } from "shared/paths";
import { isTruthy } from "shared/utils/guards";
import { once } from "shared/utils/once";
import type { SettingsStore } from "shared/utils/SettingsStore";

import { createAboutWindow } from "./about";
import { initArRPC } from "./arrpc";
import { CommandLine } from "./cli";
import { BrowserUserAgent, DEFAULT_HEIGHT, DEFAULT_WIDTH, MIN_HEIGHT, MIN_WIDTH } from "./constants";
import { isVoiceActive } from "./discordmaxxerPerf";
import { AppEvents } from "./events";
import { darwinURL } from "./index";
import { sendRendererCommand } from "./ipcCommands";
import { Settings, State, VencordSettings } from "./settings";
import {
    closeStartupRecovery,
    coverStartupWindow,
    createSplashWindow,
    registerStartupRecoveryHandlers,
    showStartupRecovery,
    updateSplashMessage
} from "./splash";
import { describeStartupError, getStartupLogPath, recordStartupEvent } from "./startupDiagnostics";
import { destroyTray, initTray } from "./tray";
import { clearData } from "./utils/clearData";
import { makeLinksOpenExternally } from "./utils/makeLinksOpenExternally";
import { applyDeckKeyboardFix, askToApplySteamLayout, isDeckGameMode } from "./utils/steamOS";
import { downloadVencordFiles, ensureVencordFiles, vencordSupportsSandboxing } from "./utils/vencordLoader";
import { VENCORD_FILES_DIR } from "./vencordFilesDir";

let isQuitting = false;

applyDeckKeyboardFix();

app.on("before-quit", () => {
    isQuitting = true;
    if (postStartupRendererRecoveryTimer !== null) {
        clearTimeout(postStartupRendererRecoveryTimer);
        postStartupRendererRecoveryTimer = null;
    }
    clearRuntimeLivenessWatch();
});

export let mainWin: BrowserWindow;

const STARTUP_PREPARATION_TIMEOUT_MS = 20_000;
// Keep recovery bounded while the branded startup cover hides Discord's
// intermediate "Opening Discord App" shell. Readiness is based on a usable
// Discord surface below, not merely an allocated React mount.
const STARTUP_RENDERER_TIMEOUT_MS = 18_000;
const STARTUP_PROBE_INTERVAL_MS = 250;
const STARTUP_HEALTHY_PROBES_REQUIRED = 2;
const SURFACE_HEALTHY_PROBES_REQUIRED = 2;
const SURFACE_BLANK_PROBES_REQUIRED = 2;
const RUNTIME_SURFACE_PROBE_INTERVAL_MS = 5_000;
const MAX_STARTUP_NAVIGATION_RETRIES = 3;
const MAX_STARTUP_TIMEOUT_RECOVERIES = 3;
const STARTUP_TIMEOUT_RECOVERY_BASE_DELAY_MS = 1_000;
const STARTUP_TIMEOUT_RECOVERY_MAX_DELAY_MS = 5_000;
const MAX_POST_STARTUP_RENDERER_RECOVERIES = 2;
const POST_STARTUP_RENDERER_RECOVERY_WINDOW_MS = 60_000;
const POST_STARTUP_RENDERER_RECOVERY_DELAY_MS = 250;
const RUNTIME_LIVENESS_INTERVAL_MS = 1_000;
const RUNTIME_LIVENESS_GRACE_MS = 5_000;
const RUNTIME_LIVENESS_FAILURE_THRESHOLD = 3;
const retryDelay = 1000;
const GPU_FALLBACK_ARGUMENT = "--dm-gpu-fallback";

let retryTimer: ReturnType<typeof setTimeout> | null = null;
let startupWatchdogTimer: ReturnType<typeof setTimeout> | null = null;
let startupProbeTimer: ReturnType<typeof setInterval> | null = null;
let unresponsiveTimer: ReturnType<typeof setTimeout> | null = null;
let startupAttempt = 0;
let startupTargetUrl = "";
let startupReady = false;
let startupRecoveryShown = false;
let navigationRetryCount = 0;
let recoveryHandlersRegistered = false;
let startupFailureIpcRegistered = false;
let createWindowsPromise: Promise<void> | null = null;
let startupTimeoutRecoveryAttempts = 0;
let startupTimeoutRecoveryTimer: ReturnType<typeof setTimeout> | null = null;
let postStartupRendererRecoveryAttempts = 0;
let postStartupRendererRecoveryWindowStartedAt = 0;
let postStartupRendererRecoveryTimer: ReturnType<typeof setTimeout> | null = null;
let runtimeLivenessTimer: ReturnType<typeof setInterval> | null = null;
let runtimeSurfaceTimer: ReturnType<typeof setInterval> | null = null;
let startupRendererSchedulingLogged = false;
let automaticGpuFallbackTriggered = false;
let automaticGpuFallbackConfirmed = false;

function makeSettingsListenerHelpers<O extends object>(o: SettingsStore<O>) {
    const listeners = new Map<(data: any) => void, PropertyKey>();

    const addListener: typeof o.addChangeListener = (path, cb) => {
        listeners.set(cb, path);
        o.addChangeListener(path, cb);
    };
    const removeAllListeners = () => {
        for (const [listener, path] of listeners) {
            o.removeChangeListener(path as any, listener);
        }

        listeners.clear();
    };

    return [addListener, removeAllListeners] as const;
}

const [addSettingsListener, removeSettingsListeners] = makeSettingsListenerHelpers(Settings);
const [addVencordSettingsListener, removeVencordSettingsListeners] = makeSettingsListenerHelpers(VencordSettings);

type MenuItemList = Array<MenuItemConstructorOptions | false>;

function initMenuBar(win: BrowserWindow) {
    const isWindows = process.platform === "win32";
    const isDarwin = process.platform === "darwin";
    const wantCtrlQ = !isWindows || VencordSettings.store.winCtrlQ;

    const subMenu = [
        {
            label: "About Discordmaxxer",
            click: createAboutWindow
        },
        {
            label: "Force Update Plugin Engine",
            async click() {
                await downloadVencordFiles();
                app.relaunch();
                app.quit();
            },
            toolTip: "Discordmaxxer will automatically restart after this operation"
        },
        {
            label: "Reset Discordmaxxer",
            async click() {
                await clearData(win);
            },
            toolTip: "Discordmaxxer will automatically restart after this operation"
        },
        {
            label: "Relaunch",
            accelerator: "CmdOrCtrl+Shift+R",
            click() {
                app.relaunch();
                app.quit();
            }
        },
        ...(!isDarwin
            ? []
            : ([
                  {
                      type: "separator"
                  },
                  {
                      label: "Settings",
                      accelerator: "CmdOrCtrl+,",
                      async click() {
                          sendRendererCommand(IpcCommands.NAVIGATE_SETTINGS);
                      }
                  },
                  {
                      type: "separator"
                  },
                  {
                      role: "hide"
                  },
                  {
                      role: "hideOthers"
                  },
                  {
                      role: "unhide"
                  },
                  {
                      type: "separator"
                  }
              ] satisfies MenuItemList)),
        {
            label: "Quit",
            accelerator: wantCtrlQ ? "CmdOrCtrl+Q" : void 0,
            visible: !isWindows,
            role: "quit",
            click() {
                app.quit();
            }
        },
        isWindows && {
            label: "Quit",
            accelerator: "Alt+F4",
            role: "quit",
            click() {
                app.quit();
            }
        },
        // See https://github.com/electron/electron/issues/14742 and https://github.com/electron/electron/issues/5256
        {
            label: "Zoom in (hidden, hack for Qwertz and others)",
            accelerator: "CmdOrCtrl+=",
            role: "zoomIn",
            visible: false
        }
    ] satisfies MenuItemList;

    const menuItems = [
        {
            label: "Discordmaxxer",
            role: "appMenu",
            submenu: subMenu.filter(isTruthy)
        },
        { role: "fileMenu" },
        { role: "editMenu" },
        { role: "viewMenu" },
        isDarwin && { role: "windowMenu" }
    ] satisfies MenuItemList;

    const menu = Menu.buildFromTemplate(menuItems.filter(isTruthy));

    Menu.setApplicationMenu(menu);
}

function initWindowBoundsListeners(win: BrowserWindow) {
    const saveState = () => {
        State.store.maximized = win.isMaximized();
        State.store.minimized = win.isMinimized();
    };

    const onMinimizeOrHide = () => {
        saveState();
        // Never throttle background audio clocks — preserves crystal-clear WebRTC voice fidelity.
        // Flush in-memory V8 code caches on minimize to free working set cleanly.
        try {
            win.webContents.session.clearCodeCaches({});
        } catch {
            // best effort
        }
    };

    const onRestoreOrShow = () => {
        saveState();
    };

    win.on("maximize", saveState);
    win.on("minimize", onMinimizeOrHide);
    win.on("hide", onMinimizeOrHide);
    win.on("unmaximize", saveState);
    win.on("restore", onRestoreOrShow);
    win.on("show", onRestoreOrShow);
    win.on("focus", onRestoreOrShow);

    const saveBounds = () => {
        if (win.isMaximized()) return;

        State.store.windowBounds = win.getBounds();
    };

    win.on("resize", saveBounds);
    win.on("move", saveBounds);
}

function initSettingsListeners(win: BrowserWindow) {
    addSettingsListener("tray", enable => {
        if (enable) initTray(win, q => (isQuitting = q));
        else destroyTray();
    });

    addSettingsListener("disableMinSize", disable => {
        if (disable) {
            // 0 no work
            win.setMinimumSize(1, 1);
        } else {
            win.setMinimumSize(MIN_WIDTH, MIN_HEIGHT);

            const { width, height } = win.getBounds();
            win.setBounds({
                width: Math.max(width, MIN_WIDTH),
                height: Math.max(height, MIN_HEIGHT)
            });
        }
    });

    addVencordSettingsListener("macosTranslucency", enabled => {
        if (enabled) {
            win.setVibrancy("sidebar");
            win.setBackgroundColor("#ffffff00");
        } else {
            win.setVibrancy(null);
            win.setBackgroundColor("#ffffff");
        }
    });

    addSettingsListener("enableMenu", enabled => {
        win.setAutoHideMenuBar(enabled ?? false);
    });

    addSettingsListener("spellCheckLanguages", languages => initSpellCheckLanguages(win, languages));
}

async function initSpellCheckLanguages(win: BrowserWindow, languages?: string[]) {
    languages ??= await sendRendererCommand(IpcCommands.GET_LANGUAGES);
    if (!languages) return;

    const ses = session.defaultSession;

    const available = ses.availableSpellCheckerLanguages;
    const applicable = languages.filter(l => available.includes(l)).slice(0, 5);
    if (applicable.length) ses.setSpellCheckerLanguages(applicable);
}

function initSpellCheck(win: BrowserWindow) {
    win.webContents.on("context-menu", (_, data) => {
        win.webContents.send(IpcEvents.SPELLCHECK_RESULT, data.misspelledWord, data.dictionarySuggestions);
    });

    initSpellCheckLanguages(win, Settings.store.spellCheckLanguages);
}

function initDevtoolsListeners(win: BrowserWindow) {
    win.webContents.on("devtools-opened", () => {
        win.webContents.send(IpcEvents.DEVTOOLS_OPENED);
    });
    win.webContents.on("devtools-closed", () => {
        win.webContents.send(IpcEvents.DEVTOOLS_CLOSED);
    });
}

function initStaticTitle(win: BrowserWindow) {
    const listener = (e: { preventDefault: Function }) => e.preventDefault();

    if (Settings.store.staticTitle) win.on("page-title-updated", listener);

    addSettingsListener("staticTitle", enabled => {
        if (enabled) {
            win.setTitle("Discordmaxxer");
            win.on("page-title-updated", listener);
        } else {
            win.off("page-title-updated", listener);
        }
    });
}

function getWindowBoundsOptions(): BrowserWindowConstructorOptions {
    // We want the default window behaviour to apply in game mode since it expects everything to be fullscreen and maximized.
    if (isDeckGameMode) return {};

    const { x, y, width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT } = State.store.windowBounds ?? {};

    const options = { width, height } as BrowserWindowConstructorOptions;

    if (x != null && y != null) {
        function isInBounds(rect: Rectangle, display: Rectangle) {
            return !(
                rect.x + rect.width < display.x ||
                rect.x > display.x + display.width ||
                rect.y + rect.height < display.y ||
                rect.y > display.y + display.height
            );
        }

        const inBounds = screen.getAllDisplays().some(d => isInBounds({ x, y, width, height }, d.bounds));
        if (inBounds) {
            options.x = x;
            options.y = y;
        }
    }

    if (!Settings.store.disableMinSize) {
        options.minWidth = MIN_WIDTH;
        options.minHeight = MIN_HEIGHT;
    }

    return options;
}

/**
 * Resolve the icon before BrowserWindow is constructed. Windows associates an
 * active window with its AppUserModelId during construction; setting the icon
 * afterwards changes the thumbnail but can leave the taskbar button using
 * Electron's default atom icon. Keep the packaged .ico first so the shell can
 * use the full multi-size icon, with the PNG as a development fallback.
 */
function getWindowsIconPath(): string | undefined {
    if (process.platform !== "win32") return undefined;

    const candidates = app.isPackaged
        ? [join(process.resourcesPath, "shortcut-icon.ico"), join(STATIC_DIR, "taskbar", "taskbar.png")]
        : [
              join(app.getAppPath(), "build", "shortcut-icon.ico"),
              join(app.getAppPath(), "build", "icon.ico"),
              join(STATIC_DIR, "taskbar", "taskbar.png")
          ];
    return candidates.find(candidate => existsSync(candidate));
}

function keepStartupRendererResponsive() {
    if (startupReady || !mainWin || mainWin.isDestroyed()) return;

    try {
        mainWin.webContents.setBackgroundThrottling(false);
        if (!startupRendererSchedulingLogged) {
            startupRendererSchedulingLogged = true;
            recordStartupEvent("startup-renderer-throttling-disabled");
        }
    } catch (error) {
        recordStartupEvent("startup-renderer-throttling-error", describeStartupError(error));
    }
}

function restoreStartupRendererScheduling() {
    if (!mainWin || mainWin.isDestroyed()) return;

    try {
        // Match the steady-state policy used by discordmaxxerPerf.ts: idle
        // windows may throttle, while an active call/stream stays responsive.
        const allowThrottling = !isVoiceActive();
        mainWin.webContents.setBackgroundThrottling(allowThrottling);
        if (startupRendererSchedulingLogged) {
            startupRendererSchedulingLogged = false;
            recordStartupEvent("startup-renderer-throttling-restored", { allowThrottling });
        }
    } catch (error) {
        recordStartupEvent("startup-renderer-throttling-restore-error", describeStartupError(error));
    }
}

function revealMainWindowBehindSplash() {
    if (CommandLine.values["start-minimized"] || Settings.store.enableSplashScreen === false) return;
    if (!mainWin || mainWin.isDestroyed()) return;

    try {
        const wasVisible = mainWin.isVisible();
        // Showing the Discord window inactive changes the renderer from a
        // background document to a visible document while Discord finishes
        // mounting its surface. The branded cover is reasserted both on the
        // first reveal and on every navigation transition.
        if (!wasVisible) mainWin.showInactive();
        if (coverStartupWindow(mainWin) && !wasVisible) recordStartupEvent("startup-renderer-window-revealed");
    } catch (error) {
        recordStartupEvent("startup-renderer-window-reveal-error", describeStartupError(error));
    }
}

function buildBrowserWindowOptions(): BrowserWindowConstructorOptions {
    const { staticTitle, transparencyOption, enableMenu, customTitleBar, splashTheming, splashBackground } =
        Settings.store;

    const { frameless, transparent, macosVibrancyStyle } = VencordSettings.store;

    const noFrame = frameless === true || customTitleBar === true;
    const backgroundColor =
        splashTheming !== false ? splashBackground : nativeTheme.shouldUseDarkColors ? "#313338" : "#ffffff";

    const options: BrowserWindowConstructorOptions = {
        show: Settings.store.enableSplashScreen === false && !CommandLine.values["start-minimized"],
        backgroundColor,
        icon: getWindowsIconPath(),
        webPreferences: {
            nodeIntegration: false,
            sandbox: vencordSupportsSandboxing(),
            contextIsolation: true,
            devTools: true,
            preload: join(__dirname, "preload.js"),
            spellcheck: true,
            // Use Chromium's normal idle/occlusion scheduling. The perf bridge
            // disables this only while a voice call or stream is active so
            // WebRTC audio stays live without keeping idle Discord fully hot.
            backgroundThrottling: true
        },
        frame: !noFrame,
        autoHideMenuBar: enableMenu,
        ...getWindowBoundsOptions()
    };

    if (transparent) {
        options.transparent = true;
        options.backgroundColor = "#00000000";
    }

    if (transparencyOption && transparencyOption !== "none") {
        options.backgroundColor = "#00000000";
        options.backgroundMaterial = transparencyOption;

        if (customTitleBar) {
            options.transparent = true;
        }
    }

    if (staticTitle) {
        options.title = "Discordmaxxer";
    }

    if (process.platform === "darwin") {
        options.titleBarStyle = "hidden";
        options.trafficLightPosition = { x: 10, y: 10 };

        if (macosVibrancyStyle) {
            options.vibrancy = macosVibrancyStyle;
            options.backgroundColor = "#00000000";
        }
    }

    return options;
}

function createMainWindow() {
    // Clear up previous settings listeners
    removeSettingsListeners();
    removeVencordSettingsListeners();

    const win = (mainWin = new BrowserWindow(buildBrowserWindowOptions()));

    // Keep the renderer responsive for this bounded startup phase. Chromium
    // treats a hidden window as background work, so showing it behind the
    // always-on-top splash lets Discord mount its React surface without
    // exposing unfinished UI. markStartupReady restores normal idle policy.
    keepStartupRendererResponsive();
    revealMainWindowBehindSplash();

    // Tell Windows which icon belongs to this taskbar identity. BrowserWindow's
    // `icon` option and setIcon() update the window icon, but Windows can keep a
    // stale Electron icon for an existing AppUserModelId unless the taskbar
    // button details include the app icon explicitly.
    if (process.platform === "win32") {
        try {
            const iconPath = getWindowsIconPath();
            if (iconPath) {
                win.setAppDetails({
                    appId: "com.maxxtopia.discordmaxxer",
                    appIconPath: iconPath,
                    appIconIndex: 0,
                    relaunchCommand: process.execPath,
                    relaunchDisplayName: "Discordmaxxer"
                });
            }

            // Use the Discordmaxxer mascot icon for the window titlebar and taskbar.
            const runtimeIconPath = getWindowsIconPath() ?? join(STATIC_DIR, "taskbar", "taskbar.png");
            const taskbarIcon = nativeImage.createFromPath(runtimeIconPath);
            if (!taskbarIcon.isEmpty()) {
                win.setIcon(taskbarIcon);
                win.webContents.on("page-favicon-updated", () => {
                    win.setIcon(taskbarIcon);
                });
            }
        } catch (e) {
            console.warn("[mainWindow] failed to set runtime taskbar icon:", e);
        }
    }

    win.setMenuBarVisibility(false);
    if (process.platform === "darwin" && Settings.store.customTitleBar) win.setWindowButtonVisibility(false);

    win.on("close", e => {
        const useTray = !isDeckGameMode && Settings.store.minimizeToTray !== false && Settings.store.tray !== false;
        if (isQuitting || (process.platform !== "darwin" && !useTray)) return;

        e.preventDefault();

        if (process.platform === "darwin") app.hide();
        else win.hide();

        return false;
    });

    win.on("focus", () => {
        win.flashFrame(false);
    });

    initWindowBoundsListeners(win);
    if (!isDeckGameMode && (Settings.store.tray ?? true) && process.platform !== "darwin")
        initTray(win, q => (isQuitting = q));

    initMenuBar(win);
    makeLinksOpenExternally(win);
    initSettingsListeners(win);
    initSpellCheck(win);
    initDevtoolsListeners(win);
    initStaticTitle(win);

    win.webContents.setUserAgent(BrowserUserAgent);

    return win;
}

const runVencordMain = once(() => require(join(VENCORD_FILES_DIR, "vencordDesktopMain.js")));

function clearRuntimeLivenessWatch() {
    if (runtimeLivenessTimer !== null) {
        clearInterval(runtimeLivenessTimer);
        runtimeLivenessTimer = null;
    }
}

function clearRuntimeSurfaceWatch() {
    if (runtimeSurfaceTimer !== null) {
        clearInterval(runtimeSurfaceTimer);
        runtimeSurfaceTimer = null;
    }
}

function clearStartupWatch() {
    if (startupWatchdogTimer !== null) {
        clearTimeout(startupWatchdogTimer);
        startupWatchdogTimer = null;
    }
    if (startupProbeTimer !== null) {
        clearInterval(startupProbeTimer);
        startupProbeTimer = null;
    }
    if (unresponsiveTimer !== null) {
        clearTimeout(unresponsiveTimer);
        unresponsiveTimer = null;
    }
    if (startupTimeoutRecoveryTimer !== null) {
        clearTimeout(startupTimeoutRecoveryTimer);
        startupTimeoutRecoveryTimer = null;
    }
    clearRuntimeLivenessWatch();
    clearRuntimeSurfaceWatch();
}

function startupDiagnosticId() {
    return `${app.getVersion()}-${process.pid}-${Date.now().toString(36)}`;
}

function failStartup(reason: string, error?: unknown) {
    if (startupRecoveryShown) return;

    startupRecoveryShown = true;
    restoreStartupRendererScheduling();
    clearStartupWatch();
    if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
    }

    const detail = error === undefined ? reason : `${reason} ${describeStartupError(error)}`;
    const diagnosticId = startupDiagnosticId();
    recordStartupEvent("startup-recovery", {
        diagnosticId,
        reason,
        detail,
        targetUrl: startupTargetUrl
    });
    showStartupRecovery(detail, diagnosticId, app.getVersion());
}

function markStartupReady(attempt: number) {
    if (attempt !== startupAttempt || startupReady) return;

    if (startupTimeoutRecoveryAttempts > 0) {
        recordStartupEvent("startup-timeout-recovery-succeeded", {
            attempt,
            recoveries: startupTimeoutRecoveryAttempts
        });
        startupTimeoutRecoveryAttempts = 0;
    }

    startupReady = true;
    if (process.argv.includes(GPU_FALLBACK_ARGUMENT) && Settings.store.hardwareAcceleration !== false) {
        if (!State.store.automaticHardwareAccelerationFallback) {
            State.store.automaticHardwareAccelerationFallback = true;
            recordStartupEvent("gpu-fallback-confirmed", { attempt });
        }
        automaticGpuFallbackConfirmed = true;
    }
    restoreStartupRendererScheduling();
    startupRecoveryShown = false;
    if (
        postStartupRendererRecoveryWindowStartedAt > 0 &&
        Date.now() - postStartupRendererRecoveryWindowStartedAt >= POST_STARTUP_RENDERER_RECOVERY_WINDOW_MS
    ) {
        postStartupRendererRecoveryAttempts = 0;
        postStartupRendererRecoveryWindowStartedAt = 0;
        recordStartupEvent("renderer-recovery-budget-reset", { attempt });
    }
    clearStartupWatch();
    recordStartupEvent("renderer-ready", { attempt, targetUrl: startupTargetUrl });
    closeStartupRecovery();
    startRuntimeLivenessWatch();
    startRuntimeSurfaceWatch();
    AppEvents.emit("appLoaded");
}

function recoverStartupAfterTimeout(attempt: number) {
    if (attempt !== startupAttempt || startupReady || startupRecoveryShown || isQuitting) return;

    clearStartupWatch();
    recordStartupEvent("startup-timeout", {
        attempt,
        recoveryAttempts: startupTimeoutRecoveryAttempts,
        maxRecoveries: MAX_STARTUP_TIMEOUT_RECOVERIES,
        targetUrl: startupTargetUrl
    });

    if (startupTimeoutRecoveryAttempts >= MAX_STARTUP_TIMEOUT_RECOVERIES) {
        failStartup("Discord did not finish loading after automatic recovery attempts.");
        return;
    }

    startupTimeoutRecoveryAttempts += 1;
    const delay = Math.min(
        STARTUP_TIMEOUT_RECOVERY_BASE_DELAY_MS * 2 ** (startupTimeoutRecoveryAttempts - 1),
        STARTUP_TIMEOUT_RECOVERY_MAX_DELAY_MS
    );

    updateSplashMessage(
        `Discord is taking longer than usual. Retrying automatically (${startupTimeoutRecoveryAttempts}/${MAX_STARTUP_TIMEOUT_RECOVERIES})...`
    );
    recordStartupEvent("startup-timeout-recovery-scheduled", {
        attempt,
        recoveryAttempt: startupTimeoutRecoveryAttempts,
        delay,
        targetUrl: startupTargetUrl
    });

    startupTimeoutRecoveryTimer = setTimeout(() => {
        startupTimeoutRecoveryTimer = null;
        if (isQuitting || startupReady || startupRecoveryShown) return;

        recordStartupEvent("startup-timeout-recovery-started", {
            recoveryAttempt: startupTimeoutRecoveryAttempts,
            targetUrl: startupTargetUrl
        });
        loadUrl(undefined, true);
    }, delay);
}

const RENDERER_HEALTH_PROBE = `(() => {
    const mount = document.querySelector('#app-mount');
    if (!mount) return { healthy: false, mounted: false, reason: 'mount-missing' };

    const mountStyle = getComputedStyle(mount);
    const mountRect = mount.getBoundingClientRect();
    const mountVisible = mount.childElementCount > 0 &&
        mountRect.width > 4 &&
        mountRect.height > 4 &&
        mountStyle.display !== 'none' &&
        mountStyle.visibility !== 'hidden' &&
        Number.parseFloat(mountStyle.opacity || '1') > 0;
    const surfaces = Array.from(mount.querySelectorAll(
        '[role="main"], [role="navigation"], nav, form, [data-list-id="chat-messages"], [class*="authBox_"], [class*="sidebar_"], [class*="guilds_"], [class*="content_"]'
    ));
    const hasVisibleSurface = surfaces.some(element => {
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return rect.width > 4 &&
            rect.height > 4 &&
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            Number.parseFloat(style.opacity || '1') > 0;
    });

    const hasVisibleOpeningShell = Array.from(document.querySelectorAll('body *')).some(element => {
        const text = (element.textContent || '').trim();
        if (!/^Opening Discord App\\.?$/i.test(text)) return false;
        const style = getComputedStyle(element);
        const rect = element.getBoundingClientRect();
        return rect.width > 4 &&
            rect.height > 4 &&
            style.display !== 'none' &&
            style.visibility !== 'hidden' &&
            Number.parseFloat(style.opacity || '1') > 0;
    });

    return {
        healthy: mountVisible && hasVisibleSurface && !hasVisibleOpeningShell,
        mounted: mountVisible,
        reason: !mountVisible
            ? 'mount-hidden'
            : hasVisibleOpeningShell
              ? 'discord-opening-shell'
              : hasVisibleSurface
                ? 'ok'
                : 'surface-hidden',
        childCount: mount.childElementCount,
        openingShell: hasVisibleOpeningShell
    };
})()`;

type RendererSurfaceHealth = {
    painted: boolean;
    width: number;
    height: number;
    samples: number;
    luminanceRange: number;
    dominantRatio: number;
    edgeRatio: number;
};

/**
 * Inspect a small sample of Electron's actual native surface. DOM/layout
 * health is not enough on Windows: a failed GPU compositor can leave a fully
 * populated Discord tree while presenting one flat white/black frame.
 */
async function probeRendererSurface(): Promise<RendererSurfaceHealth> {
    if (!mainWin || mainWin.isDestroyed()) {
        return {
            painted: false,
            width: 0,
            height: 0,
            samples: 0,
            luminanceRange: 0,
            dominantRatio: 1,
            edgeRatio: 0
        };
    }

    const image = await mainWin.webContents.capturePage();
    const { width, height } = image.getSize();
    const bitmap = image.toBitmap();
    const totalPixels = width * height;
    if (width < 8 || height < 8 || totalPixels < 64 || bitmap.length < totalPixels * 4) {
        return {
            painted: false,
            width,
            height,
            samples: 0,
            luminanceRange: 0,
            dominantRatio: 1,
            edgeRatio: 0
        };
    }

    const sampleStride = Math.max(1, Math.ceil(Math.sqrt(totalPixels / 4096)));
    const buckets = new Map<number, number>();
    let samples = 0;
    let edgeComparisons = 0;
    let edgeChanges = 0;
    let minLuminance = 255;
    let maxLuminance = 0;
    let previousBucket: number | undefined;

    for (let y = 0; y < height; y += sampleStride) {
        for (let x = 0; x < width; x += sampleStride) {
            const offset = (y * width + x) * 4;
            // NativeImage.toBitmap() is BGRA on Windows. A luminance range and
            // coarse color buckets are enough here; exact channel order is not.
            const blue = bitmap[offset] ?? 0;
            const green = bitmap[offset + 1] ?? 0;
            const red = bitmap[offset + 2] ?? 0;
            const alpha = bitmap[offset + 3] ?? 255;
            const luminance = Math.round((red * 3 + green * 6 + blue) / 10);
            const bucket =
                (Math.min(15, Math.floor(red / 16)) << 12) |
                (Math.min(15, Math.floor(green / 16)) << 8) |
                (Math.min(15, Math.floor(blue / 16)) << 4) |
                Math.min(15, Math.floor(alpha / 16));

            samples += 1;
            minLuminance = Math.min(minLuminance, luminance);
            maxLuminance = Math.max(maxLuminance, luminance);
            buckets.set(bucket, (buckets.get(bucket) ?? 0) + 1);
            if (previousBucket !== undefined) {
                edgeComparisons += 1;
                if (previousBucket !== bucket) edgeChanges += 1;
            }
            previousBucket = bucket;
        }
    }

    const dominantCount = Math.max(...buckets.values());
    const dominantRatio = samples > 0 ? dominantCount / samples : 1;
    const edgeRatio = edgeComparisons > 0 ? edgeChanges / edgeComparisons : 0;
    const luminanceRange = maxLuminance - minLuminance;
    const nearUniform = luminanceRange <= 4 && dominantRatio >= 0.995 && edgeRatio <= 0.002;

    return {
        painted: samples >= 64 && !nearUniform,
        width,
        height,
        samples,
        luminanceRange,
        dominantRatio,
        edgeRatio
    };
}

function canAttemptAutomaticGpuFallback() {
    return (
        Settings.store.hardwareAcceleration !== false &&
        !process.argv.includes("--disable-gpu") &&
        !process.argv.includes(GPU_FALLBACK_ARGUMENT) &&
        !automaticGpuFallbackTriggered
    );
}

function relaunchWithSoftwareRenderer(reason: string, surface: RendererSurfaceHealth) {
    if (!canAttemptAutomaticGpuFallback() || isQuitting) return false;

    automaticGpuFallbackTriggered = true;
    clearStartupWatch();
    recordStartupEvent("gpu-fallback-triggered", {
        reason,
        surface: {
            width: surface.width,
            height: surface.height,
            samples: surface.samples,
            luminanceRange: surface.luminanceRange,
            dominantRatio: Number(surface.dominantRatio.toFixed(4)),
            edgeRatio: Number(surface.edgeRatio.toFixed(4))
        }
    });

    const args = process.argv
        .slice(1)
        .filter(argument => argument !== "--disable-gpu" && argument !== GPU_FALLBACK_ARGUMENT);
    args.push("--disable-gpu", GPU_FALLBACK_ARGUMENT);
    app.relaunch({ args });
    app.exit(0);
    return true;
}

function startRuntimeSurfaceWatch() {
    clearRuntimeSurfaceWatch();
    if (!mainWin || mainWin.isDestroyed()) return;
    if (Settings.store.hardwareAcceleration === false || process.argv.includes("--disable-gpu")) return;

    let probeInFlight = false;
    let blankProbeCount = 0;
    runtimeSurfaceTimer = setInterval(() => {
        if (
            isQuitting ||
            !startupReady ||
            startupRecoveryShown ||
            !mainWin ||
            mainWin.isDestroyed() ||
            !mainWin.isVisible() ||
            mainWin.isMinimized() ||
            probeInFlight
        ) {
            return;
        }

        probeInFlight = true;
        void probeRendererSurface()
            .then(surface => {
                if (surface.painted) {
                    blankProbeCount = 0;
                    return;
                }

                blankProbeCount += 1;
                recordStartupEvent("renderer-surface-failure", {
                    phase: "runtime",
                    consecutiveFailures: blankProbeCount,
                    width: surface.width,
                    height: surface.height,
                    luminanceRange: surface.luminanceRange,
                    dominantRatio: Number(surface.dominantRatio.toFixed(4)),
                    edgeRatio: Number(surface.edgeRatio.toFixed(4))
                });
                if (blankProbeCount >= SURFACE_BLANK_PROBES_REQUIRED) {
                    clearRuntimeSurfaceWatch();
                    relaunchWithSoftwareRenderer("runtime-surface-blank", surface);
                }
            })
            .catch(error => recordStartupEvent("renderer-surface-probe-error", describeStartupError(error)))
            .finally(() => {
                probeInFlight = false;
            });
    }, RUNTIME_SURFACE_PROBE_INTERVAL_MS);
}

function startRuntimeLivenessWatch() {
    clearRuntimeLivenessWatch();
    if (!mainWin || mainWin.isDestroyed()) return;

    const startedAt = Date.now();
    let consecutiveFailures = 0;
    let probeInFlight = false;
    const probe = RENDERER_HEALTH_PROBE;

    runtimeLivenessTimer = setInterval(() => {
        if (
            isQuitting ||
            !startupReady ||
            startupRecoveryShown ||
            !mainWin ||
            mainWin.isDestroyed() ||
            Date.now() - startedAt < RUNTIME_LIVENESS_GRACE_MS ||
            probeInFlight
        ) {
            return;
        }

        probeInFlight = true;
        try {
            void mainWin.webContents
                .executeJavaScript(probe, true)
                .then(result => {
                    if (!startupReady || startupRecoveryShown) return;

                    const health = result as { mounted?: boolean; reason?: string; childCount?: number } | undefined;
                    // Liveness is about the renderer being mounted and
                    // responsive, not whether Discord has finished changing
                    // routes. A loading shell should not trigger a reload.
                    if (health?.mounted === true) {
                        consecutiveFailures = 0;
                        return;
                    }

                    consecutiveFailures += 1;
                    recordStartupEvent("renderer-liveness-failure", {
                        consecutiveFailures,
                        reason: health?.reason ?? "unknown",
                        childCount: health?.childCount ?? null
                    });
                    if (consecutiveFailures < RUNTIME_LIVENESS_FAILURE_THRESHOLD) return;

                    clearRuntimeLivenessWatch();
                    recoverRendererAfterCrash({ reason: "renderer-liveness", health });
                })
                .catch(error => recordStartupEvent("renderer-liveness-probe-error", describeStartupError(error)))
                .finally(() => {
                    probeInFlight = false;
                });
        } catch (error) {
            recordStartupEvent("renderer-liveness-probe-error", describeStartupError(error));
            probeInFlight = false;
        }
    }, RUNTIME_LIVENESS_INTERVAL_MS);
}

function recoverRendererAfterCrash(details: unknown) {
    if (isQuitting || !mainWin || mainWin.isDestroyed()) return;

    const now = Date.now();
    if (
        postStartupRendererRecoveryWindowStartedAt === 0 ||
        now - postStartupRendererRecoveryWindowStartedAt >= POST_STARTUP_RENDERER_RECOVERY_WINDOW_MS
    ) {
        postStartupRendererRecoveryWindowStartedAt = now;
        postStartupRendererRecoveryAttempts = 0;
    }

    if (postStartupRendererRecoveryAttempts >= MAX_POST_STARTUP_RENDERER_RECOVERIES) {
        startupReady = false;
        failStartup("The Discord renderer crashed repeatedly after startup.", details);
        return;
    }

    postStartupRendererRecoveryAttempts += 1;
    startupReady = false;
    recordStartupEvent("renderer-recovery-scheduled", {
        attempt: postStartupRendererRecoveryAttempts,
        maxAttempts: MAX_POST_STARTUP_RENDERER_RECOVERIES,
        details
    });

    if (postStartupRendererRecoveryTimer !== null) clearTimeout(postStartupRendererRecoveryTimer);
    postStartupRendererRecoveryTimer = setTimeout(() => {
        postStartupRendererRecoveryTimer = null;
        if (isQuitting || !mainWin || mainWin.isDestroyed()) return;

        recordStartupEvent("renderer-recovery-started", {
            attempt: postStartupRendererRecoveryAttempts,
            targetUrl: startupTargetUrl
        });
        // A renderer process can die after Discord has already become usable.
        // Re-enter the existing bounded startup watch so the crash page is
        // replaced automatically and a recovery window appears only when the
        // reload itself cannot become ready.
        loadUrl(undefined, true);
    }, POST_STARTUP_RENDERER_RECOVERY_DELAY_MS);
}

function beginStartupWatch(targetUrl: string) {
    startupAttempt += 1;
    startupReady = false;
    startupRecoveryShown = false;
    startupTargetUrl = targetUrl;
    clearStartupWatch();

    const attempt = startupAttempt;
    startupWatchdogTimer = setTimeout(() => {
        recoverStartupAfterTimeout(attempt);
    }, STARTUP_RENDERER_TIMEOUT_MS);

    recordStartupEvent("navigation-start", { attempt, targetUrl });
    return attempt;
}

function startRendererProbe(attempt: number) {
    // did-navigate starts this before loadURL resolves. Waiting for the full
    // page load can leave users on Discord's "Opening Discord App" shell while
    // the actual app surface is already usable.
    if (startupProbeTimer !== null) return;

    let probeInFlight = false;
    let healthyProbeCount = 0;

    const probe = () => {
        if (attempt !== startupAttempt || startupReady || startupRecoveryShown) return;
        if (!mainWin || mainWin.isDestroyed()) return;
        if (probeInFlight) return;

        // A perf-mode or voice-state update can re-apply the steady-state
        // throttling policy while startup is still in progress. Reassert the
        // temporary startup policy on each probe tick so the renderer cannot
        // be starved before readiness is observed.
        keepStartupRendererResponsive();
        probeInFlight = true;

        try {
            void mainWin.webContents
                .executeJavaScript(RENDERER_HEALTH_PROBE, true)
                .then(result => {
                    const health = result as { healthy?: boolean } | undefined;
                    // Require two consecutive healthy observations. This
                    // avoids dismissing the cover during a one-frame mount or
                    // while Discord is still showing its generic opening shell.
                    if (health?.healthy === true) {
                        healthyProbeCount += 1;
                        if (healthyProbeCount >= STARTUP_HEALTHY_PROBES_REQUIRED) markStartupReady(attempt);
                    } else {
                        healthyProbeCount = 0;
                    }
                })
                .catch(error => recordStartupEvent("renderer-probe-error", describeStartupError(error)))
                .finally(() => {
                    probeInFlight = false;
                });
        } catch (error) {
            recordStartupEvent("renderer-probe-error", describeStartupError(error));
            probeInFlight = false;
        }
    };

    recordStartupEvent("renderer-probe-started", { attempt, trigger: "navigation-commit" });
    startupProbeTimer = setInterval(probe, STARTUP_PROBE_INTERVAL_MS);
    probe();
}

function retryStartup() {
    recordStartupEvent("startup-retry-requested");
    startupRecoveryShown = false;
    startupTimeoutRecoveryAttempts = 0;
    navigationRetryCount = 0;
    updateSplashMessage("");
    closeStartupRecovery();

    if (!mainWin || mainWin.isDestroyed()) {
        app.relaunch();
        app.quit();
        return;
    }

    loadUrl(undefined, true);
}

function restartStartup() {
    recordStartupEvent("startup-restart-requested");
    app.relaunch();
    app.quit();
}

function registerStartupRecovery() {
    if (!recoveryHandlersRegistered) {
        recoveryHandlersRegistered = true;
        registerStartupRecoveryHandlers({
            retry: retryStartup,
            restart: restartStartup,
            openLog: () => void shell.openPath(getStartupLogPath())
        });
    }

    if (startupFailureIpcRegistered) return;
    startupFailureIpcRegistered = true;
    ipcMain.on(IpcEvents.DM_STARTUP_ERROR, (event, stage: string, detail: string) => {
        if (!mainWin || event.sender !== mainWin.webContents) return;

        recordStartupEvent("renderer-startup-error", { stage, detail });
        if (!startupReady) failStartup(`Discord's startup script failed at ${stage || "an unknown stage"}.`, detail);
    });
}

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(label)), timeoutMs);
    });

    return Promise.race([promise, timeout]).finally(() => {
        if (timer !== undefined) clearTimeout(timer);
    });
}

export function loadUrl(uri: string | undefined, resetRetries = true) {
    if (retryTimer !== null) {
        clearTimeout(retryTimer);
        retryTimer = null;
    }
    if (resetRetries) navigationRetryCount = 0;

    const branch = Settings.store.discordBranch;
    const subdomain = branch === "canary" || branch === "ptb" ? `${branch}.` : "";
    let targetUrl: string;
    try {
        targetUrl = `https://${subdomain}discord.com/${uri ? new URL(uri).pathname.slice(1) || "app" : "app"}`;
    } catch (error) {
        failStartup("Discord's startup URL was invalid.", error);
        return;
    }

    const attempt = beginStartupWatch(targetUrl);
    recordStartupEvent("navigation-requested", { attempt, targetUrl });
    if (!mainWin || mainWin.isDestroyed()) {
        failStartup("Discord's main window was unavailable during startup.");
        return;
    }

    void mainWin
        .loadURL(targetUrl)
        .then(() => {
            if (attempt !== startupAttempt || startupRecoveryShown) return;
            recordStartupEvent("document-loaded", { attempt, targetUrl });
            revealMainWindowBehindSplash();
            startRendererProbe(attempt);
        })
        .catch(error => {
            if (attempt !== startupAttempt || startupRecoveryShown) return;
            const failure = error as { url?: string; code?: string };
            retryUrl(failure.url || targetUrl, failure.code || "ERR_UNKNOWN", error);
        });
}

function retryUrl(url: string, description: string, error: unknown) {
    // Electron reports ERR_ABORTED when a navigation is superseded by a
    // legitimate redirect (for example /app -> /login) or by another loadURL
    // call. Treat that as a normal navigation transition.
    if (description === "ERR_ABORTED") return;

    recordStartupEvent("navigation-failed", { url, description, error: describeStartupError(error) });
    updateSplashMessage(`Failed to load Discord: ${description}`);
    console.warn("[mainWindow] Discord navigation failed:", error);

    if (startupRecoveryShown || retryTimer !== null) return;
    if (navigationRetryCount >= MAX_STARTUP_NAVIGATION_RETRIES) {
        failStartup(
            `Discord navigation failed after ${MAX_STARTUP_NAVIGATION_RETRIES} attempts (${description}).`,
            error
        );
        return;
    }

    navigationRetryCount += 1;
    console.log(
        `[mainWindow] retrying Discord navigation in ${retryDelay}ms (${navigationRetryCount}/${MAX_STARTUP_NAVIGATION_RETRIES})`
    );
    retryTimer = setTimeout(() => {
        retryTimer = null;
        if (!mainWin || mainWin.isDestroyed()) return;
        loadUrl(url, false);
    }, retryDelay);
}

async function createWindowsInternal() {
    const startMinimized = CommandLine.values["start-minimized"];
    registerStartupRecovery();

    let splash: BrowserWindow | undefined;
    if (Settings.store.enableSplashScreen !== false) {
        splash = createSplashWindow(startMinimized);

        // SteamOS letterboxes and scales it terribly, so just full screen it
        if (isDeckGameMode) splash.setFullScreen(true);
    }

    try {
        recordStartupEvent("vencord-preparation-start", { directory: VENCORD_FILES_DIR });
        await withTimeout(
            ensureVencordFiles(),
            STARTUP_PREPARATION_TIMEOUT_MS,
            "The plugin engine did not become ready within the startup timeout."
        );
        recordStartupEvent("vencord-preparation-ready");
        runVencordMain();
        recordStartupEvent("vencord-main-ready");
    } catch (error) {
        failStartup("The Discordmaxxer plugin engine could not start.", error);
        return;
    }

    AppEvents.on("appLoaded", () => {
        startupReady = true;
        startupRecoveryShown = false;
        clearStartupWatch();
        closeStartupRecovery();

        try {
            splash?.destroy();
        } catch {}

        if (!startMinimized && mainWin && !mainWin.isDestroyed()) {
            mainWin.show();
            mainWin.focus();
            if (State.store.maximized && !isDeckGameMode) mainWin.maximize();
        }

        if (isDeckGameMode) {
            // always use entire display
            mainWin!.setFullScreen(true);

            askToApplySteamLayout(mainWin);
        }

        mainWin.once("show", () => {
            if (State.store.maximized && !mainWin!.isMaximized() && !isDeckGameMode) {
                mainWin!.maximize();
            }
        });
    });

    // Register before createMainWindow() starts loadURL(). A cached or very
    // fast packaged load can otherwise emit appLoaded before the splash
    // handler exists, leaving the splash window permanently on top of a fully
    // loaded Discord renderer.
    mainWin = createMainWindow();

    mainWin.webContents.on("did-fail-load", (_, errorCode, errorDescription, validatedURL, isMainFrame) => {
        if (!isMainFrame || errorCode === -3) return;

        retryUrl(validatedURL || startupTargetUrl, `${errorCode}: ${errorDescription}`, {
            errorCode,
            errorDescription,
            validatedURL
        });
    });

    mainWin.webContents.on("did-navigate", (_, url: string, responseCode: number) => {
        updateSplashMessage(""); // clear the splash message

        // Discord intentionally redirects /app to /login, /register, or other
        // first-party routes. Treating every non-/app response as broken
        // starts a second loadURL, aborts the first navigation, and leaves the
        // splash stuck on "ERR_ABORTED". Only recover if navigation escaped
        // Discord's own origin.
        let isDiscordOrigin = false;
        try {
            isDiscordOrigin = /^(([^.]+\.)*discord\.com)$/i.test(new URL(url).hostname);
        } catch {
            isDiscordOrigin = false;
        }
        if (responseCode >= 300 && !isDiscordOrigin) {
            retryUrl(url, `HTTP ${responseCode}`, new Error(`Discord navigation escaped to ${url}`));
            console.warn(`'did-navigate': Caught bad page response: ${responseCode}, retrying the main app`);
            return;
        }

        // Reassert the opaque startup cover at every navigation commit before
        // checking the usable app surface. The loadURL promise waits for
        // every page resource and can otherwise leave the intermediate shell
        // exposed for too long.
        revealMainWindowBehindSplash();
        if (!startupReady && !startupRecoveryShown) startRendererProbe(startupAttempt);
    });

    mainWin.webContents.on("render-process-gone", (_event, details) => {
        recordStartupEvent("render-process-gone", details);
        if (!startupReady) failStartup("The Discord renderer stopped during startup.", details);
        else recoverRendererAfterCrash(details);
    });

    mainWin.webContents.on("unresponsive", () => {
        recordStartupEvent("renderer-unresponsive");
        if (startupReady || unresponsiveTimer !== null) return;

        unresponsiveTimer = setTimeout(() => {
            unresponsiveTimer = null;
            if (!startupReady) failStartup("The Discord renderer stopped responding during startup.");
        }, 8_000);
    });

    mainWin.webContents.on("responsive", () => {
        recordStartupEvent("renderer-responsive");
        if (unresponsiveTimer !== null) {
            clearTimeout(unresponsiveTimer);
            unresponsiveTimer = null;
        }
    });

    initArRPC();
    loadUrl(darwinURL || process.argv.find(arg => arg.startsWith("discord://")));
}

/**
 * App activation, first-launch completion, and the normal bootstrap can all
 * ask for a window around the same time. Keep those paths on one startup
 * promise; two concurrent Vencord preparations can otherwise race over the
 * staged files and leave one of the windows blank.
 */
export function createWindows() {
    if (createWindowsPromise) return createWindowsPromise;

    const promise = createWindowsInternal();
    createWindowsPromise = promise.finally(() => {
        // If preparation failed before a main window existed, allow a later
        // activation/retry to start a fresh attempt. Once a real window exists,
        // keep the promise as the single owner for this process lifetime.
        if (!mainWin || mainWin.isDestroyed()) createWindowsPromise = null;
    });

    return createWindowsPromise;
}
